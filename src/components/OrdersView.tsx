import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  MapPin,
  Package,
  Phone,
  Printer,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  COPY,
  formatDateTime,
  formatTaka,
  getPending12hRemaining,
  ORDER_STATUS_META,
} from '../lib/i18n';
import { getContrastTextColor } from '../lib/colorUtils';
import { formatStoreSubdomain } from '../lib/storeUrl';
import { deleteStoreOrder, formatSupabaseError, updateOrderStatus } from '../lib/supabase';
import { Language, OrderRecord, OrderStatus, StoreRecord } from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';
import { CustomSelect } from './CustomSelect';

interface OrdersViewProps {
  storeId: string;
  store?: StoreRecord;
  lang: Language;
  orders: OrderRecord[];
  loading: boolean;
  onOrdersChange: (next: OrderRecord[]) => void;
}

type DateFilterKey = 'all' | 'today' | '7d' | '30d';

const ALL_STATUSES: OrderStatus[] = [
  'pending_12h',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

const STATUS_DOT_CLASS: Record<OrderStatus, string> = {
  pending_12h: 'bg-amber-500',
  confirmed: 'bg-blue-500',
  packed: 'bg-indigo-500',
  shipped: 'bg-purple-500',
  delivered: 'bg-emerald-500',
  cancelled: 'bg-rose-500',
  returned: 'bg-slate-500',
};

export function OrdersView({
  storeId,
  store,
  lang,
  orders,
  loading,
  onOrdersChange,
}: OrdersViewProps) {
  const t = COPY[lang];
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterKey>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<OrderRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  const hasCustomDateRange = Boolean(startDate || endDate);

  const statusSelectOptions = useMemo(
    () =>
      ALL_STATUSES.map((st) => ({
        value: st,
        label: lang === 'bn' ? ORDER_STATUS_META[st].bn : ORDER_STATUS_META[st].en,
        dotClass: STATUS_DOT_CLASS[st],
      })),
    [lang]
  );

  const dateCutoff = useMemo(() => {
    const now = new Date();
    if (dateFilter === 'today') {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    if (dateFilter === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    if (dateFilter === '30d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    return null;
  }, [dateFilter]);

  const dateFilteredOrders = useMemo(() => {
    if (hasCustomDateRange) {
      let sBound = startDate ? new Date(`${startDate}T00:00:00`) : null;
      let eBound = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
      if (sBound && eBound && sBound > eBound) {
        sBound = new Date(`${endDate}T00:00:00`);
        eBound = new Date(`${startDate}T23:59:59.999`);
      }
      return orders.filter((o) => {
        const dt = new Date(o.created_at);
        if (Number.isNaN(dt.getTime())) return false;
        if (sBound && dt < sBound) return false;
        if (eBound && dt > eBound) return false;
        return true;
      });
    }
    if (!dateCutoff) return orders;
    return orders.filter((o) => new Date(o.created_at) >= dateCutoff);
  }, [orders, hasCustomDateRange, startDate, endDate, dateCutoff]);

  const countsByStatus = useMemo(() => {
    const map: Record<string, number> = { all: dateFilteredOrders.length };
    for (const s of ALL_STATUSES) map[s] = 0;
    for (const o of dateFilteredOrders) {
      map[o.status] = (map[o.status] || 0) + 1;
    }
    return map;
  }, [dateFilteredOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateFilteredOrders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        order.customer_name,
        order.customer_phone,
        order.order_number,
        order.id,
        order.trx_id,
        order.sender_phone,
        order.division,
        order.district,
        order.upazila,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [dateFilteredOrders, statusFilter, search]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setErrorMsg(null);
    setUpdatingId(orderId);
    try {
      const updated = await updateOrderStatus(storeId, orderId, nextStatus);
      onOrdersChange(orders.map((o) => (o.id === orderId ? updated : o)));
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteStoreOrder(storeId, deleteTarget.id);
      onOrdersChange(orders.filter((o) => o.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyPackingSlip = async (order: OrderRecord) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const orderCode = order.order_number || order.order_code || order.id.slice(0, 8);
    const fullLocation = [order.address_detail, order.upazila, order.district, order.division]
      .filter(Boolean)
      .join(', ');
    const lines = [
      `${store?.name || 'Vexiso Store'} — ${lang === 'bn' ? 'অর্ডার ইনভয়েস' : 'Order Invoice'}`,
      `Order: #${orderCode}`,
      `Date: ${formatDateTime(order.created_at, lang)}`,
      `Customer: ${order.customer_name}${order.customer_phone ? ` (${order.customer_phone})` : ''}`,
      `Address: ${fullLocation || '—'}`,
      `---`,
      ...items.map(
        (it) =>
          `• ${it.title}${it.variant ? ` (${it.variant})` : ''} × ${it.quantity} = ${formatTaka(
            it.price * it.quantity,
            lang
          )}`
      ),
      `---`,
      `Payment: ${
        (order.payment_method || 'cod').toLowerCase() === 'cod'
          ? 'Cash on Delivery (COD)'
          : `${order.payment_method}${order.trx_id ? ` · TrxID: ${order.trx_id}` : ''}`
      }`,
      `Total: ${formatTaka(order.total_amount, lang)}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {t.orders.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.orders.subtitle}</p>
        </div>

        {/* Date Filter Segmented Control */}
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-xs self-start sm:self-auto">
          {(
            [
              { key: 'today', en: 'Today', bn: 'আজ' },
              { key: '7d', en: '7 Days', bn: '৭ দিন' },
              { key: '30d', en: '30 Days', bn: '৩০ দিন' },
              { key: 'all', en: 'All Time', bn: 'সব সময়' },
            ] as Array<{ key: DateFilterKey; en: string; bn: string }>
          ).map((d) => {
            const isSelected = !hasCustomDateRange && dateFilter === d.key;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setDateFilter(d.key);
                }}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {lang === 'bn' ? d.bn : d.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sleek Start Date & End Date Filter Bar */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="grid grid-cols-2 gap-2.5 flex-1">
          <label
            htmlFor="orders-start-date"
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/15 transition-all cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {lang === 'bn' ? 'শুরুর তারিখ' : 'Start Date'}
              </span>
              <input
                id="orders-start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setDateFilter('all');
                }}
                className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
              />
            </span>
          </label>

          <label
            htmlFor="orders-end-date"
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/15 transition-all cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {lang === 'bn' ? 'শেষ তারিখ' : 'End Date'}
              </span>
              <input
                id="orders-end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setDateFilter('all');
                }}
                className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
              />
            </span>
          </label>
        </div>

        {(hasCustomDateRange || dateFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              setDateFilter('all');
            }}
            className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 border border-slate-200/80 hover:border-rose-200 rounded-xl active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মুছুন' : 'Clear'}</span>
          </button>
        )}
      </div>

      {/* Status Filter Bar + Search */}
      <div className="space-y-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.orders.all} ({countsByStatus.all})
          </button>
          {ALL_STATUSES.map((status) => {
            const meta = ORDER_STATUS_META[status];
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'bn' ? meta.bn : meta.en} ({countsByStatus[status] || 0})
              </button>
            );
          })}
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.orders.searchPlaceholder}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Orders List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900">{t.orders.emptyTitle}</p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">{t.orders.emptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const statusMeta =
              ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending_12h;
            const pending12h =
              order.status === 'pending_12h'
                ? getPending12hRemaining(order.created_at, lang)
                : null;
            const isCod = (order.payment_method || 'cod').toLowerCase() === 'cod';
            const fullBdLocation = [order.upazila, order.district, order.division]
              .filter(Boolean)
              .join(', ');
            const items = Array.isArray(order.items) ? order.items : [];

            return (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
              >
                {/* Top Order Meta & Status Selector */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        #{order.order_number || order.id.slice(0, 8)}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {order.customer_name}
                      </span>
                      {order.customer_phone && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="inline-flex items-center gap-1 text-xs font-mono text-teal-700 hover:underline"
                          >
                            <Phone className="w-3 h-3" />
                            {order.customer_phone}
                          </a>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatDateTime(order.created_at, lang)}
                      </span>
                      {pending12h && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              pending12h.isUrgent ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {pending12h.label}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Status Control + 1-Click Invoice + Safe Delete */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-md border ${statusMeta.colorClass}`}
                    >
                      {lang === 'bn' ? statusMeta.bn : statusMeta.en}
                    </span>
                    <CustomSelect
                      ariaLabel={t.orders.updateStatus}
                      value={order.status}
                      disabled={updatingId === order.id}
                      options={statusSelectOptions}
                      onChange={(nextStatus) =>
                        handleStatusChange(order.id, nextStatus as OrderStatus)
                      }
                      align="right"
                      className="min-w-[148px]"
                      buttonClassName="min-h-[40px] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCopiedSlip(false);
                        setInvoiceOrder(order);
                      }}
                      title={lang === 'bn' ? 'ইনভয়েস / প্যাকিং স্লিপ' : 'Invoice / Packing Slip'}
                      aria-label={lang === 'bn' ? 'ইনভয়েস দেখুন' : 'View Invoice'}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg hover:shadow-xs active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {lang === 'bn' ? 'ইনভয়েস' : 'Invoice'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(order)}
                      aria-label={`Delete order ${order.id}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Middle Grid: Product Thumbnails + BD Address + Payment Info */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Product Items */}
                  <div className="lg:col-span-5 space-y-2.5">
                    {items.length > 0 ? (
                      items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                            {item.thumbnail_url ? (
                              <img
                                src={item.thumbnail_url}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {item.quantity} × {formatTaka(item.price, lang)}
                              {item.variant ? ` · ${item.variant}` : ''}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-500">
                        {lang === 'bn' ? 'অর্ডার আইটেম বিস্তারিত নেই' : 'No line-item details'}
                      </p>
                    )}
                  </div>

                  {/* BD Delivery Address */}
                  <div className="lg:col-span-4 space-y-1 text-sm">
                    <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {t.orders.deliveryAddress}
                    </p>
                    {fullBdLocation && (
                      <p className="font-medium text-slate-900">{fullBdLocation}</p>
                    )}
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {order.address_detail || '—'}
                    </p>
                  </div>

                  {/* Payment & Total */}
                  <div className="lg:col-span-3 space-y-1.5 text-sm lg:text-right">
                    <p className="text-xs font-medium text-slate-500 flex items-center lg:justify-end gap-1.5">
                      <CreditCard className="w-3.5 h-3.5" />
                      {t.orders.paymentInfo}
                    </p>
                    <p className="font-semibold text-slate-900">
                      {isCod ? t.orders.cod : `${t.orders.advance} (${order.payment_method})`}
                    </p>
                    {!isCod && (order.trx_id || order.sender_phone) && (
                      <div className="text-xs font-mono text-slate-600 space-y-0.5">
                        {order.trx_id && (
                          <p>
                            {t.orders.trxId}:{' '}
                            <span className="font-semibold text-slate-900">{order.trx_id}</span>
                          </p>
                        )}
                        {order.sender_phone && (
                          <p>
                            {t.orders.senderPhone}: {order.sender_phone}
                          </p>
                        )}
                      </div>
                    )}
                    <p className="pt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                      {t.orders.total}: {formatTaka(order.total_amount, lang)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={lang === 'bn' ? 'অর্ডার মুছে ফেলবেন?' : 'Delete Order?'}
        message={
          lang === 'bn'
            ? `আপনি কি নিশ্চিতভাবে অর্ডার #${deleteTarget?.order_number || deleteTarget?.id.slice(0, 8)} (${deleteTarget?.customer_name}) স্থায়ীভাবে Supabase থেকে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete order #${deleteTarget?.order_number || deleteTarget?.id.slice(0, 8)} (${deleteTarget?.customer_name}) from Supabase?`
        }
        confirmLabel={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Order'}
        cancelLabel={t.products.cancel}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* 1-Click Printable Order Invoice & Packing Slip Modal */}
      {invoiceOrder && (() => {
        const invItems = Array.isArray(invoiceOrder.items) ? invoiceOrder.items : [];
        const itemsSum = invItems.reduce((sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 1), 0);
        const subtotal = typeof invoiceOrder.subtotal === 'number' && invoiceOrder.subtotal > 0
          ? invoiceOrder.subtotal
          : itemsSum || invoiceOrder.total_amount;
        const deliveryCharge =
          typeof invoiceOrder.delivery_charge === 'number'
            ? invoiceOrder.delivery_charge
            : Math.max(0, invoiceOrder.total_amount - subtotal + Number(invoiceOrder.discount_amount || 0));
        const discountAmt = Number(invoiceOrder.discount_amount || 0);
        const invStatusMeta = ORDER_STATUS_META[invoiceOrder.status] ?? ORDER_STATUS_META.pending_12h;
        const invIsCod = (invoiceOrder.payment_method || 'cod').toLowerCase() === 'cod';
        const invCode = invoiceOrder.order_number || invoiceOrder.order_code || invoiceOrder.id.slice(0, 8);
        const invLocation = [invoiceOrder.upazila, invoiceOrder.district, invoiceOrder.division]
          .filter(Boolean)
          .join(', ');
        const brandColor = store?.primary_color || '#0F766E';
        const brandText = getContrastTextColor(brandColor);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto vexiso-invoice-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'bn' ? 'অর্ডার ইনভয়েস' : 'Order Invoice'}
            onClick={() => setInvoiceOrder(null)}
          >
            <div
              className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto vexiso-invoice-print"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header (Hidden on Print) */}
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50 print:hidden">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(null)}
                    aria-label={lang === 'bn' ? 'পিছনে যান' : 'Back'}
                    className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                      {lang === 'bn' ? 'ইনভয়েস ও প্যাকিং স্লিপ' : 'Invoice & Packing Slip'}
                    </h2>
                    <p className="text-[11px] font-mono text-slate-500 truncate">#{invCode}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  aria-label="Close invoice"
                  className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Printable Sheet Body */}
              <div className="p-5 sm:p-7 space-y-5 max-h-[72vh] overflow-y-auto print:max-h-none print:overflow-visible">
                {/* Store Brand Header */}
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div className="flex items-center gap-3 min-w-0">
                    {store?.logo_url ? (
                      <img
                        src={store.logo_url}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center font-display font-bold text-lg shrink-0"
                        style={{ backgroundColor: brandColor, color: brandText }}
                      >
                        {store?.name?.charAt(0)?.toUpperCase() || <Store className="w-5 h-5" />}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-display text-lg font-bold text-slate-900 truncate">
                        {store?.name || 'Vexiso Store'}
                      </p>
                      {store?.subdomain && (
                        <p className="text-xs font-mono text-slate-500">
                          {store.custom_domain || formatStoreSubdomain(store.subdomain, store.name)}
                        </p>
                      )}
                      {store?.whatsapp_number && (
                        <p className="text-xs font-mono text-slate-500">
                          WhatsApp: {store.whatsapp_number}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'bn' ? 'ইনভয়েস' : 'INVOICE'}
                    </p>
                    <p className="font-mono text-sm font-bold text-slate-900">#{invCode}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatDateTime(invoiceOrder.created_at, lang)}
                    </p>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded border ${invStatusMeta.colorClass}`}
                    >
                      {lang === 'bn' ? invStatusMeta.bn : invStatusMeta.en}
                    </span>
                  </div>
                </div>

                {/* Ship To & Payment Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200/80">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'bn' ? 'ক্রেতার তথ্য ও ডেলিভারি ঠিকানা' : 'Bill & Ship To'}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{invoiceOrder.customer_name}</p>
                    {invoiceOrder.customer_phone && (
                      <p className="text-xs font-mono text-slate-700">{invoiceOrder.customer_phone}</p>
                    )}
                    {invLocation && (
                      <p className="text-xs font-medium text-slate-700">{invLocation}</p>
                    )}
                    {invoiceOrder.address_detail && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {invoiceOrder.address_detail}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'bn' ? 'পেমেন্ট বিবরণ' : 'Payment Details'}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {invIsCod
                        ? t.orders.cod
                        : `${t.orders.advance} (${invoiceOrder.payment_method})`}
                    </p>
                    {!invIsCod && invoiceOrder.trx_id && (
                      <p className="text-xs font-mono text-slate-700">
                        TrxID: <span className="font-semibold">{invoiceOrder.trx_id}</span>
                      </p>
                    )}
                    {!invIsCod && invoiceOrder.sender_phone && (
                      <p className="text-xs font-mono text-slate-600">
                        {t.orders.senderPhone}: {invoiceOrder.sender_phone}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-teal-700 pt-1">
                      {invIsCod
                        ? lang === 'bn'
                          ? 'ডেলিভারির সময় সংগ্রহযোগ্য'
                          : 'Amount Due on Delivery'
                        : lang === 'bn'
                          ? 'অ্যাডভান্স পেমেন্ট প্রদত্ত'
                          : 'Paid in Advance'}
                    </p>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-3.5">{lang === 'bn' ? 'পণ্য' : 'Item'}</th>
                        <th className="py-2.5 px-2.5 text-center">{lang === 'bn' ? 'পরিমাণ' : 'Qty'}</th>
                        <th className="py-2.5 px-2.5 text-right">{lang === 'bn' ? 'দর' : 'Price'}</th>
                        <th className="py-2.5 px-3.5 text-right">{lang === 'bn' ? 'মোট' : 'Amount'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {invItems.length > 0 ? (
                        invItems.map((it, i) => (
                          <tr key={i}>
                            <td className="py-2.5 px-3.5">
                              <p className="font-semibold text-slate-900">{it.title}</p>
                              {it.variant && (
                                <p className="text-[11px] text-slate-500">{it.variant}</p>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-700">
                              {it.quantity}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                              {formatTaka(it.price, lang)}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {formatTaka(it.price * it.quantity, lang)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-4 px-3.5 text-center text-slate-500">
                            {lang === 'bn' ? 'কোনো পণ্যের বিস্তারিত নেই' : 'No line-item details'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="flex justify-end">
                  <div className="w-full sm:w-64 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                      <span className="font-mono tabular-nums">{formatTaka(subtotal, lang)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                      <span className="font-mono tabular-nums">
                        {deliveryCharge > 0
                          ? formatTaka(deliveryCharge, lang)
                          : lang === 'bn'
                            ? 'ফ্রি'
                            : 'Free'}
                      </span>
                    </div>
                    {discountAmt > 0 && (
                      <div className="flex items-center justify-between text-emerald-700">
                        <span>{lang === 'bn' ? 'ডিসকাউন্ট' : 'Discount'}</span>
                        <span className="font-mono tabular-nums">
                          -{formatTaka(discountAmt, lang)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                      <span>{lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}</span>
                      <span className="font-mono tabular-nums">
                        {formatTaka(invoiceOrder.total_amount, lang)}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-center text-slate-400 pt-2 border-t border-dashed border-slate-200">
                  {lang === 'bn'
                    ? `${store?.name || 'Vexiso Store'}-এর সাথে কেনাকাটার জন্য ধন্যবাদ!`
                    : `Thank you for shopping with ${store?.name || 'Vexiso Store'}!`}
                </p>
              </div>

              {/* Modal Footer Actions (Hidden on Print) */}
              <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50 print:hidden">
                <button
                  type="button"
                  onClick={() => handleCopyPackingSlip(invoiceOrder)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {copiedSlip ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">
                        {lang === 'bn' ? 'কপি হয়েছে!' : 'Copied!'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'টেক্সট কপি করুন' : 'Copy Slip'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট / PDF সেভ করুন' : 'Print / Save PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
