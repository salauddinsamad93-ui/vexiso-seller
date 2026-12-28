import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  FileText,
  Globe,
  Landmark,
  Lock,
  Mail,
  MapPin,
  Minus,
  Percent,
  Phone,
  Plus,
  Printer,
  Receipt,
  Search,
  Share2,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  Truck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { formatDateTime, formatTaka } from '../lib/i18n';
import { formatStoreSubdomain } from '../lib/storeUrl';
import {
  createStoreOrder,
  decrementStoreProductsStock,
  formatSupabaseError,
  upsertStoreCustomerFromOrder,
} from '../lib/supabase';
import {
  getPrimaryProductImage,
  getStorefrontSettings,
  Language,
  normalizeBankAccounts,
  normalizeMobileBankingAccounts,
  OrderChannel,
  OrderItem,
  OrderRecord,
  OrderStatus,
  PaymentCategoryType,
  PaymentStatusType,
  ProductRecord,
  StoreRecord,
} from '../types/vexiso';
import { ResilientProductImage } from './ResilientProductImage';
import { WhiteSelectSheet } from './WhiteSelectSheet';

interface CreateManualOrderScreenProps {
  open: boolean;
  storeId: string;
  store?: StoreRecord;
  lang: Language;
  products: ProductRecord[];
  existingOrders: OrderRecord[];
  onClose: () => void;
  onOrderSaved: (order: OrderRecord, updatedProducts: ProductRecord[]) => void;
  onOpenInvoicePreview: (order: OrderRecord) => void;
  onOpenPosReceiptPreview: (order: OrderRecord) => void;
}

const MFS_PROVIDER_LABELS: Record<string, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  upay: 'Upay',
};

function formatMfsProviderLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  return MFS_PROVIDER_LABELS[key] || raw.trim();
}

function formatMoney2(value: number, lang: Language): string {
  const num = Number.isFinite(value) ? value : 0;
  const formatted = num.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `৳${formatted}`;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function PosReceiptModal({
  order,
  store,
  lang,
  onClose,
}: {
  order: OrderRecord;
  store?: StoreRecord;
  lang: Language;
  onClose: () => void;
}) {
  const { stepBack } = useBackNav();
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const dynamicStoreName =
    (store?.name || formatStoreSubdomain(store?.subdomain, '') || 'Store').trim();
  const receiptCode = order.order_number || order.order_code || order.id.slice(0, 8);
  const items = Array.isArray(order.items) ? order.items : [];
  const subtotal = Number(
    order.subtotal ??
      items.reduce((sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 1), 0)
  );
  const discountAmt = Number(order.discount_amount || 0);
  const taxAmt = Number(order.tax_amount || 0);
  const deliveryCharge = Number(order.delivery_charge || 0);
  const grandTotal = Number(order.grand_total ?? order.total_amount ?? 0);
  const paidAmt =
    order.paid_amount != null
      ? Number(order.paid_amount)
      : (order.payment_method || '').toLowerCase() === 'cod' ||
          (order.payment_status || '').toLowerCase() === 'unpaid'
        ? 0
        : grandTotal;
  const dueAmt =
    order.due_amount != null ? Number(order.due_amount) : Math.max(0, grandTotal - paidAmt);

  const handleCopyPosText = async () => {
    const lines = [
      dynamicStoreName,
      store?.address || '',
      store?.whatsapp_number ? `Tel: ${store.whatsapp_number}` : '',
      '--------------------------------',
      `Receipt: #${receiptCode}`,
      `Date: ${formatDateTime(order.created_at, lang)}`,
      `Customer: ${order.customer_name}${order.customer_phone ? ` (${order.customer_phone})` : ''}`,
      '--------------------------------',
      ...items.map(
        (it) =>
          `${it.title} x${it.quantity}  ${formatMoney2(Number(it.price || 0) * Number(it.quantity || 1), lang)}`
      ),
      '--------------------------------',
      `Subtotal: ${formatMoney2(subtotal, lang)}`,
      ...(discountAmt > 0 ? [`Discount: -${formatMoney2(discountAmt, lang)}`] : []),
      ...(taxAmt > 0 ? [`VAT/Tax: +${formatMoney2(taxAmt, lang)}`] : []),
      ...(deliveryCharge > 0 ? [`Delivery: +${formatMoney2(deliveryCharge, lang)}`] : []),
      `TOTAL: ${formatMoney2(grandTotal, lang)}`,
      `Paid (${order.payment_method}): ${formatMoney2(paidAmt, lang)}`,
      ...(dueAmt > 0 ? [`Due: ${formatMoney2(dueAmt, lang)}`] : []),
      '--------------------------------',
      lang === 'bn' ? 'ধন্যবাদ! আবার আসবেন।' : 'Thank you for your purchase!',
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return createPortal(
    <div
      id="printable-pos-portal"
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? '৮০মিমি পস রসিদ' : '80mm POS Receipt'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto print:border-0 print:shadow-none print:rounded-none print:max-w-[80mm] dark:bg-slate-900 dark:border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar (Hidden on Print) */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 print:hidden dark:border-slate-700 dark:bg-slate-950">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!stepBack()) onClose();
              }}
              aria-label={lang === 'bn' ? 'পিছনে যান' : 'Back'}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'পস থার্মাল রসিদ (৮০মিমি)' : 'POS Receipt (80mm)'}
              </h2>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">#{receiptCode}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer dark:text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Authentic 80mm Thermal Receipt Sheet */}
        <div className="p-4 bg-slate-100/70 print:bg-white print:p-0">
          <div
            id="printable-pos-receipt"
            className="w-full max-w-[302px] mx-auto bg-white border border-dashed border-slate-300 rounded-xl p-4 font-mono text-[11px] text-slate-900 space-y-2.5 shadow-xs print:border-0 print:rounded-none print:shadow-none dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
          >
            <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-slate-300 dark:border-slate-600">
              <p className="text-sm font-extrabold tracking-tight uppercase">{dynamicStoreName}</p>
              {store?.address && <p className="text-[10px] text-slate-600 dark:text-slate-400">{store.address}</p>}
              {store?.whatsapp_number && (
                <p className="text-[10px] text-slate-600 dark:text-slate-400">Tel: {store.whatsapp_number}</p>
              )}
              {store?.subdomain && (
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {store.custom_domain || formatStoreSubdomain(store.subdomain, store.name)}
                </p>
              )}
            </div>

            <div className="space-y-0.5 text-[10px] pb-2 border-b border-dashed border-slate-300 dark:border-slate-600">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'রসিদ নং:' : 'Receipt:'}</span>
                <span className="font-bold">#{receiptCode}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'তারিখ:' : 'Date:'}</span>
                <span className="tabular-nums">{formatDateTime(order.created_at, lang)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'ক্রেতা:' : 'Customer:'}</span>
                <span className="font-semibold truncate max-w-[165px]">{order.customer_name}</span>
              </div>
              {order.customer_phone && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'ফোন:' : 'Phone:'}</span>
                  <span>{order.customer_phone}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5 pb-2 border-b border-dashed border-slate-300 dark:border-slate-600">
              <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase dark:text-slate-400">
                <span>{lang === 'bn' ? 'পণ্য ও পরিমাণ' : 'Item'}</span>
                <span>{lang === 'bn' ? 'টাকা' : 'Amt'}</span>
              </div>
              {items.map((it, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between gap-2 items-start">
                    <span className="font-semibold leading-tight flex-1">{it.title}</span>
                    <span className="font-bold tabular-nums shrink-0">
                      {formatMoney2(Number(it.price || 0) * Number(it.quantity || 1), lang)}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                    {it.quantity} × {formatMoney2(Number(it.price || 0), lang)}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-[11px] pb-2 border-b border-dashed border-slate-300 dark:border-slate-600">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'মোট মূল্য' : 'Subtotal'}</span>
                <span className="tabular-nums">{formatMoney2(subtotal, lang)}</span>
              </div>
              {discountAmt > 0 && (
                <div className="flex justify-between">
                  <span>{lang === 'bn' ? 'ছাড়' : 'Discount'}</span>
                  <span className="tabular-nums">-{formatMoney2(discountAmt, lang)}</span>
                </div>
              )}
              {taxAmt > 0 && (
                <div className="flex justify-between">
                  <span>{lang === 'bn' ? 'ভ্যাট / ট্যাক্স' : 'VAT / Tax'}</span>
                  <span className="tabular-nums">+{formatMoney2(taxAmt, lang)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'ডেলিভারি' : 'Delivery'}</span>
                <span className="tabular-nums">
                  {deliveryCharge > 0 ? formatMoney2(deliveryCharge, lang) : lang === 'bn' ? 'ফ্রি' : 'Free'}
                </span>
              </div>
              <div className="flex justify-between text-xs font-extrabold pt-1 border-t border-slate-300 dark:border-slate-600">
                <span>{lang === 'bn' ? 'সর্বমোট' : 'GRAND TOTAL'}</span>
                <span className="tabular-nums">{formatMoney2(grandTotal, lang)}</span>
              </div>
              <div className="flex justify-between text-[10px] pt-0.5">
                <span>
                  {lang === 'bn' ? 'পরিশোধ' : 'Paid'} ({order.payment_method})
                </span>
                <span className="font-bold tabular-nums">{formatMoney2(paidAmt, lang)}</span>
              </div>
              {dueAmt > 0 && (
                <div className="flex justify-between text-[10px] font-bold">
                  <span>{lang === 'bn' ? 'বাকি' : 'Due'}</span>
                  <span className="tabular-nums">{formatMoney2(dueAmt, lang)}</span>
                </div>
              )}
            </div>

            {order.notes && (
              <p className="text-[10px] text-slate-600 text-center italic dark:text-slate-400">
                {order.notes}
              </p>
            )}

            <p className="text-[10px] text-center text-slate-600 pt-0.5 dark:text-slate-400">
              {lang === 'bn'
                ? `${dynamicStoreName}-এ কেনাকাটার জন্য ধন্যবাদ!`
                : `Thank you for shopping at ${dynamicStoreName}!`}
            </p>
          </div>
        </div>

        {/* Actions (Hidden on Print) */}
        <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2 print:hidden dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={handleCopyPosText}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            {copiedReceipt ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedReceipt ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied!') : (lang === 'bn' ? 'কপি' : 'Copy')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? '৮০মিমি প্রিন্ট' : 'Print 80mm'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function CreateManualOrderScreen({
  open,
  storeId,
  store,
  lang,
  products,
  existingOrders,
  onClose,
  onOrderSaved,
  onOpenInvoicePreview,
  onOpenPosReceiptPreview,
}: CreateManualOrderScreenProps) {
  const { stepBack } = useBackNav();

  // Order Type / Channel
  const [orderType, setOrderType] = useState<OrderChannel>('in_shop');

  // Products & Picker modal
  const [cartQty, setCartQty] = useState<Record<string, number>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  // Collapsible sections
  const [discountOpen, setDiscountOpen] = useState(false);
  const [taxOpen, setTaxOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(true);
  const [notesOpen, setNotesOpen] = useState(false);

  // Two-way synced Discount (% <-> ৳)
  const [discountPctInput, setDiscountPctInput] = useState('0');
  const [discountAmtInput, setDiscountAmtInput] = useState('0');
  const [discountSyncSource, setDiscountSyncSource] = useState<'pct' | 'amt'>('amt');

  // VAT / Tax (% -> ৳)
  const [taxPctInput, setTaxPctInput] = useState('0');
  const [taxAmtInput, setTaxAmtInput] = useState('0');
  const [taxManualOverride, setTaxManualOverride] = useState(false);

  // Delivery Zone & Charge
  const [deliveryKey, setDeliveryKey] = useState('pickup');
  const [deliveryChargeInput, setDeliveryChargeInput] = useState('0');

  // Payment
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusType>('fully_paid');
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [dueAmountInput, setDueAmountInput] = useState('0');
  const [paymentEditSource, setPaymentEditSource] = useState<'paid' | 'due'>('paid');
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategoryType>('cash');
  const [paymentProvider, setPaymentProvider] = useState<string>('Cash');

  // Customer Info
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  // Notes & Order Status
  const [notes, setNotes] = useState('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('delivered');

  // Submission state
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useBackLayer(open, onClose);
  useBackLayer(open && pickerOpen, () => setPickerOpen(false));

  const storefrontDeliveryConfig = useMemo(
    () =>
      store
        ? getStorefrontSettings(store)
        : {
            delivery_inside_dhaka: 60,
            delivery_outside_dhaka: 120,
            custom_delivery_areas: [] as Array<{ area: string; charge: number }>,
          },
    [store]
  );

  const deliveryOptions = useMemo(() => {
    const insideFee = Math.max(0, Number(storefrontDeliveryConfig.delivery_inside_dhaka ?? 60));
    const outsideFee = Math.max(0, Number(storefrontDeliveryConfig.delivery_outside_dhaka ?? 120));
    const customAreas = Array.isArray(storefrontDeliveryConfig.custom_delivery_areas)
      ? storefrontDeliveryConfig.custom_delivery_areas
      : [];

    return [
      {
        key: 'pickup',
        label: lang === 'bn' ? 'দোকান থেকে পিকআপ (ফ্রি)' : 'In-Shop Pickup (Free)',
        areaName: 'In-Shop Pickup',
        charge: 0,
      },
      {
        key: 'inside_dhaka',
        label:
          lang === 'bn' ? `ঢাকার ভেতরে (৳${insideFee})` : `Inside Dhaka (৳${insideFee})`,
        areaName: 'Dhaka',
        charge: insideFee,
      },
      {
        key: 'outside_dhaka',
        label:
          lang === 'bn' ? `ঢাকার বাইরে (৳${outsideFee})` : `Outside Dhaka (৳${outsideFee})`,
        areaName: 'Outside Dhaka',
        charge: outsideFee,
      },
      ...customAreas.map((item, idx) => ({
        key: `custom:${idx}:${item.area}`,
        label: `${item.area} (৳${Math.max(0, Number(item.charge || 0))})`,
        areaName: item.area,
        charge: Math.max(0, Number(item.charge || 0)),
      })),
    ];
  }, [storefrontDeliveryConfig, lang]);

  // Reset form cleanly when opened
  useEffect(() => {
    if (!open) return;
    setOrderType('in_shop');
    setCartQty({});
    setPickerOpen(false);
    setProductSearch('');
    setDiscountOpen(false);
    setTaxOpen(false);
    setDeliveryOpen(true);
    setNotesOpen(false);
    setDiscountPctInput('0');
    setDiscountAmtInput('0');
    setDiscountSyncSource('amt');
    setTaxPctInput('0');
    setTaxAmtInput('0');
    setTaxManualOverride(false);
    setDeliveryKey('pickup');
    setDeliveryChargeInput('0');
    setPaymentStatus('fully_paid');
    setPaidAmountInput('0');
    setDueAmountInput('0');
    setPaymentEditSource('paid');
    setPaymentCategory('cash');
    setPaymentProvider('Cash');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerAddress('');
    setNotes('');
    setOrderStatus('delivered');
    setSaving(false);
    setErrorMsg(null);
  }, [open]);

  const selectedLines = useMemo(() => {
    const lines: Array<{
      product: ProductRecord;
      quantity: number;
      unitPrice: number;
      unitCost: number;
    }> = [];
    for (const p of products) {
      const qty = Math.max(0, Math.floor(cartQty[p.id] || 0));
      if (qty <= 0) continue;
      const unitPrice = Number(p.selling_price ?? p.price ?? 0);
      const unitCost = Number(
        p.cost_price ?? p.buying_price ?? p.purchase_price ?? p.cost ?? 0
      );
      lines.push({
        product: p,
        quantity: qty,
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
        unitCost: Number.isFinite(unitCost) ? unitCost : 0,
      });
    }
    return lines;
  }, [products, cartQty]);

  const subtotal = useMemo(
    () =>
      round2(selectedLines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)),
    [selectedLines]
  );

  const totalBuyingCost = useMemo(
    () =>
      round2(selectedLines.reduce((sum, line) => sum + line.unitCost * line.quantity, 0)),
    [selectedLines]
  );

  const totalUnits = useMemo(
    () => selectedLines.reduce((sum, line) => sum + line.quantity, 0),
    [selectedLines]
  );

  // Keep discount synced when subtotal changes
  useEffect(() => {
    if (discountSyncSource === 'pct') {
      const pct = Math.max(0, Math.min(100, Number(discountPctInput || 0) || 0));
      const calcAmt = round2((subtotal * pct) / 100);
      setDiscountAmtInput(calcAmt === 0 ? '0' : String(calcAmt));
    } else {
      const amt = Math.max(0, Number(discountAmtInput || 0) || 0);
      const calcPct = subtotal > 0 ? round2((amt / subtotal) * 100) : 0;
      setDiscountPctInput(calcPct === 0 ? '0' : String(calcPct));
    }
  }, [subtotal, discountSyncSource]); // eslint-disable-line react-hooks/exhaustive-deps

  const discountAmount = Math.max(0, round2(Number(discountAmtInput || 0) || 0));

  // Keep VAT/Tax auto-calculated when not manually overridden
  useEffect(() => {
    if (taxManualOverride) return;
    const pct = Math.max(0, Number(taxPctInput || 0) || 0);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const calcTax = round2((taxableBase * pct) / 100);
    setTaxAmtInput(calcTax === 0 ? '0' : String(calcTax));
  }, [subtotal, discountAmount, taxPctInput, taxManualOverride]);

  const taxAmount = Math.max(0, round2(Number(taxAmtInput || 0) || 0));
  const deliveryCharge = Math.max(0, round2(Number(deliveryChargeInput || 0) || 0));
  const grandTotal = Math.max(0, round2(subtotal - discountAmount + taxAmount + deliveryCharge));

  // Sync Paid/Due Amounts when Payment Status or Grand Total changes
  useEffect(() => {
    if (paymentStatus === 'fully_paid') {
      setPaidAmountInput(String(grandTotal));
      setDueAmountInput('0');
    } else if (paymentStatus === 'unpaid') {
      setPaidAmountInput('0');
      setDueAmountInput(String(grandTotal));
    } else if (paymentEditSource === 'due') {
      const dueNum = Math.max(0, Math.min(grandTotal, round2(Number(dueAmountInput || 0) || 0)));
      const nextPaid = Math.max(0, round2(grandTotal - dueNum));
      setPaidAmountInput(String(nextPaid));
    } else {
      const paidNum = Math.max(0, Math.min(grandTotal, round2(Number(paidAmountInput || 0) || 0)));
      const nextDue = Math.max(0, round2(grandTotal - paidNum));
      setDueAmountInput(String(nextDue));
    }
  }, [paymentStatus, grandTotal, paymentEditSource]); // eslint-disable-line react-hooks/exhaustive-deps

  const paidAmount = useMemo(() => {
    if (paymentStatus === 'fully_paid') return grandTotal;
    if (paymentStatus === 'unpaid') return 0;
    if (paymentEditSource === 'due') {
      const d = Math.max(0, Math.min(grandTotal, round2(Number(dueAmountInput || 0) || 0)));
      return Math.max(0, round2(grandTotal - d));
    }
    return Math.max(0, Math.min(grandTotal, round2(Number(paidAmountInput || 0) || 0)));
  }, [paymentStatus, grandTotal, paidAmountInput, dueAmountInput, paymentEditSource]);

  const dueAmount = useMemo(() => {
    if (paymentStatus === 'fully_paid') return 0;
    if (paymentStatus === 'unpaid') return grandTotal;
    if (paymentEditSource === 'due') {
      return Math.max(0, Math.min(grandTotal, round2(Number(dueAmountInput || 0) || 0)));
    }
    return Math.max(0, round2(grandTotal - paidAmount));
  }, [paymentStatus, grandTotal, dueAmountInput, paidAmount, paymentEditSource]);

  const netProfit = round2(subtotal - totalBuyingCost - discountAmount);

  const mobileBankingOptions = useMemo(() => {
    const base: Array<{ value: string; label: string; sub?: string }> = [
      { value: 'bKash', label: 'bKash' },
      { value: 'Nagad', label: 'Nagad' },
      { value: 'Rocket', label: 'Rocket' },
      { value: 'Upay', label: 'Upay' },
    ];
    const seen = new Set(base.map((b) => b.value.toLowerCase()));
    const sellerAccounts = normalizeMobileBankingAccounts(store?.mobile_banking_accounts);
    for (const acc of sellerAccounts) {
      const provLabel = formatMfsProviderLabel(String(acc.provider || ''));
      if (!provLabel) continue;
      const num = String(acc.number || '').trim();
      const val = num ? `${provLabel} (${num})` : provLabel;
      if (!seen.has(provLabel.toLowerCase())) {
        seen.add(provLabel.toLowerCase());
        base.push({ value: provLabel, label: provLabel, sub: num || undefined });
      } else if (num && !seen.has(val.toLowerCase())) {
        seen.add(val.toLowerCase());
        base.push({ value: val, label: `${provLabel}`, sub: num });
      }
    }
    return base;
  }, [store?.mobile_banking_accounts]);

  const cardBankOptions = useMemo(() => {
    const base: Array<{ value: string; label: string; sub?: string }> = [
      { value: 'Visa / Mastercard', label: 'Visa / Mastercard' },
      { value: 'Bank Transfer', label: 'Bank Transfer' },
    ];
    const seen = new Set(base.map((b) => b.value.toLowerCase()));
    const sellerBanks = normalizeBankAccounts(store?.bank_accounts);
    for (const bank of sellerBanks) {
      const bName = String(bank.bank_name || '').trim();
      const accNum = String(bank.account_number || '').trim();
      if (!bName) continue;
      const val = accNum ? `${bName} (${accNum})` : bName;
      if (!seen.has(val.toLowerCase())) {
        seen.add(val.toLowerCase());
        base.push({ value: val, label: bName, sub: accNum || bank.account_name || undefined });
      }
    }
    return base;
  }, [store?.bank_accounts]);

  const effectivePaymentMethod = useMemo(() => {
    if (paymentStatus === 'unpaid') return 'Unpaid / Due';
    if (paymentCategory === 'cash') return 'Cash';
    return paymentProvider || (paymentCategory === 'mobile_banking' ? 'bKash' : 'Card / Bank');
  }, [paymentStatus, paymentCategory, paymentProvider]);

  const discountPercentValue = Math.max(0, round2(Number(discountPctInput || 0) || 0));
  const vatPercentValue = Math.max(0, round2(Number(taxPctInput || 0) || 0));

  const filteredPickerProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const sorted = products.slice().sort((a, b) => {
      const aQty = cartQty[a.id] || 0;
      const bQty = cartQty[b.id] || 0;
      if (aQty > 0 && bQty === 0) return -1;
      if (bQty > 0 && aQty === 0) return 1;
      return a.title.localeCompare(b.title);
    });
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
    );
  }, [products, productSearch, cartQty]);

  const handleOrderTypeSwitch = (nextType: OrderChannel) => {
    setOrderType(nextType);
    setErrorMsg(null);
    if (nextType === 'in_shop') {
      setDeliveryKey('pickup');
      setDeliveryChargeInput('0');
      setOrderStatus('delivered');
    } else {
      const insideOpt = deliveryOptions.find((o) => o.key === 'inside_dhaka');
      setDeliveryKey('inside_dhaka');
      setDeliveryChargeInput(String(insideOpt?.charge ?? 60));
      setOrderStatus('confirmed');
    }
  };

  const handleDiscountPctChange = (raw: string) => {
    setDiscountSyncSource('pct');
    setDiscountPctInput(raw);
    const pct = Math.max(0, Math.min(100, Number(raw || 0) || 0));
    const amt = round2((subtotal * pct) / 100);
    setDiscountAmtInput(raw.trim() === '' ? '0' : String(amt));
  };

  const handleDiscountAmtChange = (raw: string) => {
    setDiscountSyncSource('amt');
    setDiscountAmtInput(raw);
    const amt = Math.max(0, Number(raw || 0) || 0);
    const pct = subtotal > 0 ? round2((amt / subtotal) * 100) : 0;
    setDiscountPctInput(raw.trim() === '' ? '0' : String(pct));
  };

  const handleTaxPctChange = (raw: string) => {
    setTaxManualOverride(false);
    setTaxPctInput(raw);
    const pct = Math.max(0, Number(raw || 0) || 0);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const calc = round2((taxableBase * pct) / 100);
    setTaxAmtInput(raw.trim() === '' ? '0' : String(calc));
  };

  const handleTaxAmtChange = (raw: string) => {
    setTaxManualOverride(true);
    setTaxAmtInput(raw);
    const amt = Math.max(0, Number(raw || 0) || 0);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const pct = taxableBase > 0 ? round2((amt / taxableBase) * 100) : 0;
    setTaxPctInput(raw.trim() === '' ? '0' : String(pct));
  };

  const handleDeliveryZoneChange = (key: string) => {
    setDeliveryKey(key);
    setErrorMsg(null);
    const opt = deliveryOptions.find((o) => o.key === key);
    if (opt) setDeliveryChargeInput(String(opt.charge));
  };

  const handlePaymentStatusChange = (next: PaymentStatusType) => {
    setPaymentStatus(next);
    setPaymentEditSource('paid');
    if (next === 'fully_paid') {
      setPaidAmountInput(String(grandTotal));
      setDueAmountInput('0');
    } else if (next === 'unpaid') {
      setPaidAmountInput('0');
      setDueAmountInput(String(grandTotal));
    } else {
      const half = round2(grandTotal / 2);
      setPaidAmountInput(String(half));
      setDueAmountInput(String(round2(grandTotal - half)));
    }
  };

  const handlePaidAmountChange = (raw: string) => {
    setPaymentEditSource('paid');
    setPaidAmountInput(raw);
    const num = Math.max(0, Math.min(grandTotal, round2(Number(raw || 0) || 0)));
    setDueAmountInput(raw.trim() === '' ? String(grandTotal) : String(Math.max(0, round2(grandTotal - num))));
  };

  const handleDueAmountChange = (raw: string) => {
    setPaymentEditSource('due');
    setDueAmountInput(raw);
    const num = Math.max(0, Math.min(grandTotal, round2(Number(raw || 0) || 0)));
    setPaidAmountInput(raw.trim() === '' ? String(grandTotal) : String(Math.max(0, round2(grandTotal - num))));
  };

  const handlePaymentCategoryChange = (cat: PaymentCategoryType) => {
    setPaymentCategory(cat);
    if (cat === 'cash') {
      setPaymentProvider('Cash');
    } else if (cat === 'mobile_banking') {
      setPaymentProvider((prev) =>
        mobileBankingOptions.some((o) => o.value === prev) ? prev : mobileBankingOptions[0]?.value || 'bKash'
      );
    } else {
      setPaymentProvider((prev) =>
        cardBankOptions.some((o) => o.value === prev)
          ? prev
          : cardBankOptions[0]?.value || 'Visa / Mastercard'
      );
    }
  };

  const adjustQty = (product: ProductRecord, delta: number) => {
    const maxStock = Math.max(0, Math.floor(Number(product.stock ?? 0)));
    setCartQty((prev) => {
      const current = prev[product.id] || 0;
      const next = Math.max(0, Math.min(maxStock, current + delta));
      if (next === 0) {
        if (!(product.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      }
      return { ...prev, [product.id]: next };
    });
    setErrorMsg(null);
  };

  const removeProduct = (productId: string) => {
    setCartQty((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
  };

  const generateOrderCode = (channel: OrderChannel): string => {
    const prefix = channel === 'in_shop' ? 'POS' : 'ORD';
    const existingCodes = new Set(
      existingOrders.map((o) => String(o.order_number || o.order_code || '').toUpperCase())
    );
    for (let i = 0; i < 20; i++) {
      const num = 1000 + Math.floor(Math.random() * 9000);
      const candidate = `${prefix}-${num}`;
      if (!existingCodes.has(candidate)) return candidate;
    }
    return `${prefix}-${Date.now().toString().slice(-5)}`;
  };

  const buildOrderPayloadObject = (code: string) => {
    const isPickup = deliveryKey === 'pickup';
    const selectedArea = deliveryOptions.find((o) => o.key === deliveryKey);
    const cleanName =
      customerName.trim() ||
      (lang === 'bn' ? 'দোকানের ক্রেতা' : 'Walk-in Customer');
    const cleanPhone = customerPhone.trim();
    const cleanEmail = customerEmail.trim() || null;
    const cleanAddress =
      customerAddress.trim() ||
      (isPickup
        ? lang === 'bn'
          ? 'দোকান থেকে সরাসরি ক্রয় (In Shop)'
          : 'In-Shop Walk-in Pickup'
        : '');

    const orderItems: OrderItem[] = selectedLines.map(({ product, quantity, unitPrice }) => {
      const thumb = getPrimaryProductImage(product) || null;
      return {
        product_id: product.id,
        title: product.title,
        thumbnail_url: thumb,
        image: thumb,
        image_url: thumb,
        quantity,
        price: unitPrice,
      };
    });

    const divisionLabel = isPickup
      ? 'In-Shop Pickup'
      : selectedArea?.key === 'inside_dhaka'
        ? 'Dhaka'
        : selectedArea?.areaName || 'Bangladesh';
    const districtLabel = isPickup ? '' : selectedArea?.areaName || '';
    const zoneLabel = selectedArea?.label || selectedArea?.areaName || divisionLabel;

    return {
      isPickup,
      cleanName,
      cleanPhone,
      cleanEmail,
      cleanAddress,
      divisionLabel,
      districtLabel,
      zoneLabel,
      orderItems,
      code,
    };
  };

  const buildPreviewOrderRecord = (): OrderRecord | null => {
    if (selectedLines.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে প্রথমে অন্তত ১টি প্রোডাক্ট যোগ করুন।'
          : 'Please add at least one product first.'
      );
      return null;
    }
    const code = generateOrderCode(orderType);
    const built = buildOrderPayloadObject(code);
    return {
      id: `preview-${Date.now()}`,
      store_id: storeId,
      order_code: code,
      order_number: code,
      order_source: orderType,
      customer_name: built.cleanName,
      customer_phone: built.cleanPhone || null,
      customer_email: built.cleanEmail,
      division: built.divisionLabel,
      district: built.districtLabel || null,
      upazila: null,
      delivery_division: built.divisionLabel,
      delivery_district: built.districtLabel || null,
      delivery_upazila: null,
      delivery_zone_label: built.zoneLabel,
      address_detail: built.cleanAddress,
      delivery_address: [built.cleanAddress, built.districtLabel].filter(Boolean).join(', '),
      items: built.orderItems,
      subtotal,
      delivery_charge: deliveryCharge,
      discount_amount: discountAmount,
      discount_percent: discountPercentValue > 0 ? discountPercentValue : null,
      tax_amount: taxAmount,
      vat_percent: vatPercentValue > 0 ? vatPercentValue : null,
      vat_amount: taxAmount,
      paid_amount: paidAmount,
      due_amount: dueAmount,
      payment_status: paymentStatus,
      payment_category: paymentStatus === 'unpaid' ? null : paymentCategory,
      payment_provider: paymentStatus === 'unpaid' ? null : effectivePaymentMethod,
      grand_total: grandTotal,
      total_amount: grandTotal,
      payment_method: effectivePaymentMethod,
      notes: notes.trim() || null,
      seller_notes: notes.trim() || null,
      status: orderStatus,
      created_at: new Date().toISOString(),
    };
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (selectedLines.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'অর্ডার তৈরি করতে অন্তত ১টি প্রোডাক্ট যোগ করুন।'
          : 'Please add at least one product to create the order.'
      );
      return;
    }

    const isPickup = deliveryKey === 'pickup';
    const cleanPhone = customerPhone.trim();
    if (!isPickup && !cleanPhone) {
      setErrorMsg(
        lang === 'bn'
          ? 'ডেলিভারি অর্ডারের জন্য কাস্টমারের মোবাইল নম্বর দিন।'
          : 'Customer phone number is required for delivery orders.'
      );
      return;
    }

    const code = generateOrderCode(orderType);
    const built = buildOrderPayloadObject(code);

    setSaving(true);
    setErrorMsg(null);

    try {
      const createdOrder = await createStoreOrder(storeId, {
        order_code: code,
        order_number: code,
        order_source: orderType,
        customer_name: built.cleanName,
        customer_phone: built.cleanPhone,
        customer_email: built.cleanEmail,
        division: built.divisionLabel,
        district: built.districtLabel,
        upazila: '',
        delivery_division: built.divisionLabel,
        delivery_district: built.districtLabel || null,
        delivery_upazila: null,
        delivery_zone_label: built.zoneLabel,
        address_detail: built.cleanAddress,
        delivery_address:
          [built.cleanAddress, built.districtLabel].filter(Boolean).join(', ') ||
          built.cleanAddress,
        items: built.orderItems,
        subtotal,
        delivery_charge: deliveryCharge,
        discount_amount: discountAmount,
        discount_percent: discountPercentValue,
        tax_amount: taxAmount,
        vat_percent: vatPercentValue,
        vat_amount: taxAmount,
        paid_amount: paidAmount,
        due_amount: dueAmount,
        payment_status: paymentStatus,
        payment_category: paymentStatus === 'unpaid' ? null : paymentCategory,
        payment_provider: paymentStatus === 'unpaid' ? null : effectivePaymentMethod,
        grand_total: grandTotal,
        total_amount: grandTotal,
        payment_method: effectivePaymentMethod,
        notes: notes.trim() || null,
        seller_notes: notes.trim() || null,
        status: orderStatus,
      });

      const updatedProducts = await decrementStoreProductsStock(
        storeId,
        selectedLines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        products
      );

      if (built.cleanPhone) {
        void upsertStoreCustomerFromOrder(storeId, {
          full_name: built.cleanName,
          phone: built.cleanPhone,
          email: built.cleanEmail,
          address: built.cleanAddress || null,
          district: built.districtLabel || null,
        });
      }

      onOrderSaved(createdOrder, updatedProducts);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const brandColor = store?.primary_color || '#F85606';
  const brandText = getContrastTextColor(brandColor);
  const brandBorderStyle = { borderColor: hexToRgba(brandColor, 0.36) };
  const brandTintBg = hexToRgba(brandColor, 0.08);

  const paymentStatusMeta: Record<
    PaymentStatusType,
    { labelEn: string; labelBn: string; pillClass: string }
  > = {
    fully_paid: {
      labelEn: 'Fully Paid',
      labelBn: 'সম্পূর্ণ পরিশোধিত',
      pillClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
    partially_paid: {
      labelEn: 'Partially Paid',
      labelBn: 'আংশিক পরিশোধিত',
      pillClass: 'bg-amber-100 text-amber-800 border-amber-200',
    },
    unpaid: {
      labelEn: 'Unpaid',
      labelBn: 'বাকি (Unpaid)',
      pillClass: 'bg-rose-100 text-rose-800 border-rose-200',
    },
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-50 flex flex-col dark:bg-slate-950"
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'bn' ? 'নতুন অর্ডার তৈরি করুন' : 'Create Order'}
      >
        {/* Top Navigation Bar */}
        <header className="px-4 sm:px-6 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 dark:bg-slate-900 dark:border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (saving) return;
                if (!stepBack()) onClose();
              }}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
              className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate dark:text-slate-100">
                {lang === 'bn' ? 'নতুন অর্ডার তৈরি করুন' : 'Create Order'}
              </h1>
              <p className="text-xs text-slate-500 truncate dark:text-slate-400">
                {lang === 'bn'
                  ? 'দোকানে বিক্রি বা অনলাইন ম্যানুয়াল অর্ডার এন্ট্রি'
                  : 'Fast manual & POS order builder'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer dark:hover:text-slate-200 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Card Builder Body */}
        <form onSubmit={handleSaveOrder} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4">
            <div className="max-w-3xl mx-auto space-y-3.5 pb-4">
              {errorMsg && (
                <div className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-medium flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* 1. Order Information Card */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl p-4 space-y-3 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    style={{ backgroundColor: brandTintBg, color: brandColor }}
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  >
                    {orderType === 'in_shop' ? (
                      <Store className="w-4.5 h-4.5" />
                    ) : (
                      <Globe className="w-4.5 h-4.5" />
                    )}
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? 'অর্ডারের তথ্য' : 'Order Information'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'অর্ডারটি কি দোকানে বিক্রি নাকি অনলাইন?'
                        : 'Choose whether this sale is In Shop or Online'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleOrderTypeSwitch('in_shop')}
                    style={
                      orderType === 'in_shop'
                        ? {
                            backgroundColor: brandTintBg,
                            borderColor: brandColor,
                            color: brandColor,
                          }
                        : undefined
                    }
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      orderType === 'in_shop'
                        ? 'shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Store className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'দোকানে (In Shop)' : 'In Shop'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOrderTypeSwitch('online')}
                    style={
                      orderType === 'online'
                        ? {
                            backgroundColor: brandTintBg,
                            borderColor: brandColor,
                            color: brandColor,
                          }
                        : undefined
                    }
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      orderType === 'online'
                        ? 'shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'অনলাইন (Online)' : 'Online'}</span>
                  </button>
                </div>
              </section>

              {/* 2. Products Card */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl p-4 space-y-3 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      style={{ backgroundColor: brandTintBg, color: brandColor }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    >
                      <ShoppingBag className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'প্রোডাক্ট' : 'Products'}
                      </h2>
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {lang === 'bn'
                          ? `${totalUnits} টি আইটেম`
                          : `${totalUnits} ${totalUnits === 1 ? 'item' : 'items'}`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    style={{ backgroundColor: brandColor, color: brandText }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs hover:brightness-105 active:scale-[0.97] transition-all cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'প্রোডাক্ট যোগ করুন' : 'Add Product'}</span>
                  </button>
                </div>

                {selectedLines.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="w-full py-6 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 text-center space-y-1 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-800/40"
                  >
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {lang === 'bn'
                        ? 'এখনো কোনো প্রোডাক্ট যোগ করা হয়নি'
                        : 'No products added yet'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'স্টোরের তালিকা থেকে বাছাই করতে এখানে ট্যাপ করুন'
                        : 'Tap "+ Add Product" to select items from your store inventory'}
                    </p>
                  </button>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden dark:divide-slate-800 dark:border-slate-800">
                    {selectedLines.map(({ product, quantity, unitPrice }) => {
                      const maxStock = Math.max(0, Math.floor(Number(product.stock ?? 0)));
                      return (
                        <div
                          key={product.id}
                          className="p-2.5 sm:p-3 bg-white flex items-center justify-between gap-2.5 dark:bg-slate-900"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ResilientProductImage
                              src={getPrimaryProductImage(product)}
                              alt={product.title}
                              className="w-11 h-11 rounded-xl border border-slate-200 shrink-0 dark:border-slate-700"
                              iconClassName="w-4 h-4 text-slate-300"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate dark:text-slate-100">
                                {product.title}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 tabular-nums dark:text-slate-400">
                                {formatMoney2(unitPrice, lang)} × {quantity} ={' '}
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {formatMoney2(unitPrice * quantity, lang)}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="inline-flex items-center border border-slate-200 rounded-xl bg-slate-50 overflow-hidden dark:border-slate-700 dark:bg-slate-950">
                              <button
                                type="button"
                                onClick={() => adjustQty(product, -1)}
                                aria-label={lang === 'bn' ? 'কমান' : 'Decrease'}
                                className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-200/70 cursor-pointer dark:text-slate-300"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustQty(product, 1)}
                                disabled={quantity >= maxStock}
                                aria-label={lang === 'bn' ? 'বাড়ান' : 'Increase'}
                                className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-200/70 disabled:opacity-40 cursor-pointer dark:text-slate-300"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeProduct(product.id)}
                              aria-label={lang === 'bn' ? 'সরান' : 'Remove'}
                              className="w-8 h-8 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Soft-tinted Total highlight bar */}
                <div
                  style={{
                    backgroundColor: brandTintBg,
                    borderColor: hexToRgba(brandColor, 0.3),
                  }}
                  className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between"
                >
                  <span style={{ color: brandColor }} className="text-xs font-bold">
                    {lang === 'bn' ? 'মোট পণ্যের দাম' : 'Total'}
                  </span>
                  <span
                    style={{ color: brandColor }}
                    className="font-mono text-sm sm:text-base font-extrabold tabular-nums"
                  >
                    {formatMoney2(subtotal, lang)}
                  </span>
                </div>
              </section>

              {/* 3. Discount Card (Collapsible) */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl overflow-hidden dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => setDiscountOpen((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-amber-50/30 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 dark:bg-amber-950/40">
                      <Percent className="w-4.5 h-4.5" />
                    </span>
                    <div className="text-left min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'ডিসকাউন্ট / ছাড়' : 'Discount'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'শতাংশ (%) অথবা টাকা (৳)' : 'Sync % percentage and ৳ amount'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {discountAmount > 0 && (
                      <span className="font-mono text-xs font-bold text-amber-700 tabular-nums">
                        -{formatMoney2(discountAmount, lang)}
                      </span>
                    )}
                    {discountOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {discountOpen && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-100 grid grid-cols-2 gap-3 dark:border-slate-800">
                    <div className="space-y-1">
                      <label htmlFor="pos-discount-pct" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'শতাংশ (%)' : 'Percentage (%)'}
                      </label>
                      <input
                        id="pos-discount-pct"
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        inputMode="decimal"
                        value={discountPctInput}
                        onChange={(e) => handleDiscountPctChange(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-amber-50/40 border border-amber-200/80 rounded-xl focus:outline-none focus:bg-white focus:border-amber-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="pos-discount-amt" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'টাকা (৳)' : 'Amount (৳)'}
                      </label>
                      <input
                        id="pos-discount-amt"
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        value={discountAmtInput}
                        onChange={(e) => handleDiscountAmtChange(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-amber-50/40 border border-amber-200/80 rounded-xl focus:outline-none focus:bg-white focus:border-amber-400"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* 4. VAT / Tax Card (Collapsible) */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl overflow-hidden dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => setTaxOpen((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-sky-50/30 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 dark:bg-sky-950/40">
                      <Receipt className="w-4.5 h-4.5" />
                    </span>
                    <div className="text-left min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'ভ্যাট / ট্যাক্স' : 'VAT / Tax'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'ঐচ্ছিক কর হিসাব যোগ করুন' : 'Optional percentage tax'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {taxAmount > 0 && (
                      <span className="font-mono text-xs font-bold text-sky-700 tabular-nums">
                        +{formatMoney2(taxAmount, lang)}
                      </span>
                    )}
                    {taxOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {taxOpen && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-100 grid grid-cols-2 gap-3 dark:border-slate-800">
                    <div className="space-y-1">
                      <label htmlFor="pos-tax-pct" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'শতাংশ (%)' : 'Percentage (%)'}
                      </label>
                      <input
                        id="pos-tax-pct"
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        inputMode="decimal"
                        value={taxPctInput}
                        onChange={(e) => handleTaxPctChange(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-sky-50/40 border border-sky-200/80 rounded-xl focus:outline-none focus:bg-white focus:border-sky-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="pos-tax-amt" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'ভ্যাট টাকা (৳)' : 'Amount (৳)'}
                      </label>
                      <input
                        id="pos-tax-amt"
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        value={taxAmtInput}
                        onChange={(e) => handleTaxAmtChange(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-sky-50/40 border border-sky-200/80 rounded-xl focus:outline-none focus:bg-white focus:border-sky-400"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* 5. Delivery Card (Collapsible) */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl overflow-hidden dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => setDeliveryOpen((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-teal-50/30 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 dark:bg-teal-950/40">
                      <Truck className="w-4.5 h-4.5" />
                    </span>
                    <div className="text-left min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'ডেলিভারি' : 'Delivery'}
                      </h2>
                      <p className="text-xs text-slate-500 truncate dark:text-slate-400">
                        {deliveryOptions.find((o) => o.key === deliveryKey)?.areaName || 'Pickup'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs font-bold text-teal-700 tabular-nums dark:text-teal-400">
                      {deliveryCharge > 0
                        ? formatMoney2(deliveryCharge, lang)
                        : lang === 'bn'
                          ? 'ফ্রি'
                          : 'Free'}
                    </span>
                    {deliveryOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {deliveryOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 dark:border-slate-800">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'ডেলিভারি জোন' : 'Delivery Zone'}
                      </label>
                      <WhiteSelectSheet
                        lang={lang}
                        title={lang === 'bn' ? 'ডেলিভারি জোন বাছাই করুন' : 'Select Delivery Zone'}
                        ariaLabel={lang === 'bn' ? 'ডেলিভারি জোন' : 'Delivery Zone'}
                        value={deliveryKey}
                        options={deliveryOptions.map((opt) => ({
                          value: opt.key,
                          label: opt.label,
                        }))}
                        onChange={handleDeliveryZoneChange}
                        buttonClassName="min-h-[42px] bg-teal-50/30 border-teal-200/80"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="pos-delivery-charge" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'ডেলিভারি চার্জ (৳)' : 'Delivery Charge (৳)'}
                      </label>
                      <input
                        id="pos-delivery-charge"
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        value={deliveryChargeInput}
                        onChange={(e) => setDeliveryChargeInput(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-teal-50/30 border border-teal-200/80 rounded-xl focus:outline-none focus:bg-white focus:border-teal-500"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* 6. Payment Card */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl p-4 space-y-3.5 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span
                      style={{ backgroundColor: brandTintBg, color: brandColor }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    >
                      <Wallet className="w-4.5 h-4.5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'পেমেন্ট' : 'Payment'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'পেমেন্ট অবস্থা ও মাধ্যম' : 'Payment status & method'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${paymentStatusMeta[paymentStatus].pillClass}`}
                  >
                    {lang === 'bn'
                      ? paymentStatusMeta[paymentStatus].labelBn
                      : paymentStatusMeta[paymentStatus].labelEn}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'bn' ? 'পেমেন্ট স্ট্যাটাস' : 'Status'}
                    </label>
                    <WhiteSelectSheet
                      lang={lang}
                      title={lang === 'bn' ? 'পেমেন্ট স্ট্যাটাস বাছাই করুন' : 'Select Payment Status'}
                      ariaLabel={lang === 'bn' ? 'পেমেন্ট স্ট্যাটাস' : 'Payment Status'}
                      value={paymentStatus}
                      options={[
                        {
                          value: 'fully_paid',
                          label: lang === 'bn' ? 'সম্পূর্ণ পরিশোধিত (Fully Paid)' : 'Fully Paid',
                          dotClass: 'bg-emerald-500',
                        },
                        {
                          value: 'partially_paid',
                          label: lang === 'bn' ? 'আংশিক পরিশোধিত (Partially Paid)' : 'Partially Paid',
                          dotClass: 'bg-amber-500',
                        },
                        {
                          value: 'unpaid',
                          label: lang === 'bn' ? 'বাকি (Unpaid / Due)' : 'Unpaid / Due',
                          dotClass: 'bg-rose-500',
                        },
                      ]}
                      onChange={(val) => handlePaymentStatusChange(val as PaymentStatusType)}
                      buttonClassName="min-h-[42px] bg-emerald-50/25 border-emerald-200/80 dark:bg-slate-800/50 dark:border-slate-700"
                    />
                  </div>

                  {paymentStatus === 'partially_paid' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="pos-paid-amount" className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {lang === 'bn' ? 'পরিশোধিত টাকা (৳)' : 'Paid Amount (৳)'}
                        </label>
                        <input
                          id="pos-paid-amount"
                          type="number"
                          min={0}
                          max={grandTotal}
                          step="any"
                          inputMode="decimal"
                          value={paidAmountInput}
                          onChange={(e) => handlePaidAmountChange(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-bold rounded-xl border bg-white border-emerald-300 text-slate-900 focus:outline-none focus:border-emerald-500 dark:bg-slate-950 dark:border-emerald-700 dark:text-slate-100"
                        />
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="pos-due-amount" className="block text-xs font-semibold text-rose-700 dark:text-rose-400">
                          {lang === 'bn' ? 'বাকি টাকা (৳)' : 'Due Amount (৳)'}
                        </label>
                        <input
                          id="pos-due-amount"
                          type="number"
                          min={0}
                          max={grandTotal}
                          step="any"
                          inputMode="decimal"
                          value={dueAmountInput}
                          onChange={(e) => handleDueAmountChange(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-bold rounded-xl border bg-white border-rose-300 text-slate-900 focus:outline-none focus:border-rose-500 dark:bg-slate-950 dark:border-rose-700 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label htmlFor="pos-paid-amount" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'পরিশোধিত টাকা (৳)' : 'Paid Amount (৳)'}
                      </label>
                      <input
                        id="pos-paid-amount"
                        type="number"
                        readOnly
                        value={paymentStatus === 'fully_paid' ? String(grandTotal) : '0'}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-bold rounded-xl border bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-300"
                      />
                    </div>
                  )}
                </div>

                {/* 3-category Payment Method Selector (Hidden when Unpaid) */}
                {paymentStatus !== 'unpaid' && (
                  <div className="space-y-2.5 pt-1">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'cash', en: 'Cash', bn: 'ক্যাশ', Icon: Wallet },
                          { id: 'mobile_banking', en: 'Mobile Banking', bn: 'মোবাইল ব্যাংকিং', Icon: Smartphone },
                          { id: 'card_bank', en: 'Card / Bank', bn: 'কার্ড / ব্যাংক', Icon: CreditCard },
                        ] as const
                      ).map(({ id, en, bn, Icon }) => {
                        const active = paymentCategory === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handlePaymentCategoryChange(id)}
                            style={
                              active
                                ? {
                                    backgroundColor: brandColor,
                                    borderColor: brandColor,
                                    color: brandText,
                                  }
                                : undefined
                            }
                            className={`min-h-[44px] px-2 py-2 rounded-xl border text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer leading-tight text-center ${
                              active
                                ? 'shadow-xs'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{lang === 'bn' ? bn : en}</span>
                          </button>
                        );
                      })}
                    </div>

                    {paymentCategory === 'mobile_banking' && (
                      <div
                        style={{
                          backgroundColor: brandTintBg,
                          borderColor: hexToRgba(brandColor, 0.25),
                        }}
                        className="rounded-xl border p-2.5 space-y-2"
                      >
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {lang === 'bn' ? 'প্রোভাইডার বাছাই করুন' : 'Select Mobile Banking Provider'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {mobileBankingOptions.map((opt) => {
                            const isSel = paymentProvider === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setPaymentProvider(opt.value)}
                                style={
                                  isSel
                                    ? {
                                        backgroundColor: brandColor,
                                        borderColor: brandColor,
                                        color: brandText,
                                      }
                                    : undefined
                                }
                                className={`min-h-[34px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                                  isSel
                                    ? 'shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {opt.sub && (
                                  <span className={`ml-1 font-mono text-[10px] ${isSel ? 'opacity-90' : 'text-slate-400'}`}>
                                    {opt.sub}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {paymentCategory === 'card_bank' && (
                      <div
                        style={{
                          backgroundColor: brandTintBg,
                          borderColor: hexToRgba(brandColor, 0.25),
                        }}
                        className="rounded-xl border p-2.5 space-y-2"
                      >
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <Landmark className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'কার্ড বা ব্যাংক বাছাই করুন' : 'Select Card or Bank Account'}</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {cardBankOptions.map((opt) => {
                            const isSel = paymentProvider === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setPaymentProvider(opt.value)}
                                style={
                                  isSel
                                    ? {
                                        backgroundColor: brandColor,
                                        borderColor: brandColor,
                                        color: brandText,
                                      }
                                    : undefined
                                }
                                className={`min-h-[34px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                                  isSel
                                    ? 'shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {opt.sub && (
                                  <span className={`ml-1 font-mono text-[10px] ${isSel ? 'opacity-90' : 'text-slate-400'}`}>
                                    {opt.sub}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* 7. Summary Details Card */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl p-4 space-y-2.5 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5 pb-1">
                  <span className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                    <Calculator className="w-4.5 h-4.5" />
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'বিলের সারসংক্ষেপ' : 'Summary Details'}
                  </h2>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>{lang === 'bn' ? 'পণ্যের মোট দাম' : 'Product Price'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatMoney2(subtotal, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-amber-700">
                    <span>{lang === 'bn' ? 'ডিসকাউন্ট বাদ' : 'Added Discount'}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      -{formatMoney2(discountAmount, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sky-700">
                    <span>{lang === 'bn' ? 'ভ্যাট / ট্যাক্স' : 'VAT / Tax'}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      +{formatMoney2(taxAmount, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      +{formatMoney2(deliveryCharge, lang)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between dark:border-slate-700">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? 'সর্বমোট বিল' : 'Grand Total'}
                    </span>
                    <span className="font-mono text-lg font-extrabold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatMoney2(grandTotal, lang)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>{lang === 'bn' ? 'পরিশোধিত টাকা' : 'Paid Amount'}</span>
                    <span className="font-mono tabular-nums">{formatMoney2(paidAmount, lang)}</span>
                  </div>

                  <div
                    className={`flex items-center justify-between font-semibold ${
                      dueAmount > 0 ? 'text-rose-600' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span>{lang === 'bn' ? 'বাকি টাকা' : 'Due Amount'}</span>
                    <span className="font-mono tabular-nums">{formatMoney2(dueAmount, lang)}</span>
                  </div>

                  <div
                    className={`mt-2 px-3 py-2 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                      netProfit >= 0
                        ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900/70 dark:text-emerald-200'
                        : 'bg-rose-50/80 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-900/70 dark:text-rose-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn' ? 'সম্ভাব্য নিট লাভ (আপনার হিসাব)' : 'Est. Net Profit'}
                      </span>
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {netProfit < 0 ? '-' : ''}
                      {formatMoney2(Math.abs(netProfit), lang)}
                    </span>
                  </div>
                </div>
              </section>

              {/* 8. Customer Information Card */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl p-4 space-y-3 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center shrink-0">
                    <User className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? 'কাস্টমারের তথ্য' : 'Customer Information'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'ফোন নম্বর দিলে ক্রেতা তালিকায় সেভ থাকবে'
                        : 'Phone syncs automatically to your customer directory'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="pos-cust-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'bn' ? 'নাম' : 'Name'}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pos-cust-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={
                          lang === 'bn' ? 'যেমন: দোকানের ক্রেতা' : 'Walk-in Customer'
                        }
                        className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="pos-cust-phone" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {deliveryKey === 'pickup'
                        ? lang === 'bn'
                          ? 'মোবাইল নম্বর (ঐচ্ছিক)'
                          : 'Phone (optional)'
                        : lang === 'bn'
                          ? 'মোবাইল নম্বর *'
                          : 'Phone *'}
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pos-cust-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => {
                          setCustomerPhone(e.target.value);
                          setErrorMsg(null);
                        }}
                        placeholder="01XXXXXXXXX"
                        className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="pos-cust-email" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'bn' ? 'ইমেইল (ঐচ্ছিক)' : 'Email (optional)'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pos-cust-email"
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="customer@example.com"
                        className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="pos-cust-address" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'bn' ? 'ঠিকানা (ঐচ্ছিক)' : 'Address (optional)'}
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pos-cust-address"
                        type="text"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder={
                          deliveryKey === 'pickup'
                            ? lang === 'bn'
                              ? 'দোকান থেকে পিকআপ'
                              : 'In-shop pickup'
                            : lang === 'bn'
                              ? 'বাসা, রোড, এলাকা...'
                              : 'House, road, area...'
                        }
                        className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* 9. Notes Card (Collapsible) */}
              <section
                style={brandBorderStyle}
                className="bg-white border rounded-2xl overflow-hidden dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => setNotesOpen((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer dark:hover:bg-slate-800"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 dark:bg-slate-800 dark:text-slate-400">
                      <FileText className="w-4.5 h-4.5" />
                    </span>
                    <div className="text-left min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Notes'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn'
                          ? 'বিশেষ নির্দেশনা বা ডেলিভারি নোট'
                          : 'Order instructions or seller remarks'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {notes.length}/512
                    </span>
                    {notesOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {notesOpen && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-1 dark:border-slate-800">
                    <textarea
                      rows={3}
                      maxLength={512}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'অর্ডার সংক্রান্ত কোনো বিশেষ নোট থাকলে লিখুন...'
                          : 'Add delivery instructions or internal notes...'
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-slate-400 resize-none dark:bg-slate-950 dark:border-slate-700"
                    />
                    <p className="text-right font-mono text-[11px] text-slate-400 tabular-nums">
                      {notes.length}/512
                    </p>
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="bg-white border-t border-slate-200 px-3.5 sm:px-6 py-2.5 shrink-0 pb-safe dark:bg-slate-900 dark:border-slate-700">
            <div className="max-w-3xl mx-auto space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <WhiteSelectSheet
                    lang={lang}
                    title={lang === 'bn' ? 'অর্ডার স্ট্যাটাস বাছাই করুন' : 'Select Order Status'}
                    ariaLabel={lang === 'bn' ? 'অর্ডার স্ট্যাটাস' : 'Order Status'}
                    value={orderStatus}
                    options={[
                      {
                        value: 'delivered',
                        label:
                          lang === 'bn'
                            ? 'ডেলিভার্ড / সম্পন্ন'
                            : 'Delivered / Order Completed',
                        dotClass: 'bg-emerald-500',
                      },
                      {
                        value: 'confirmed',
                        label: lang === 'bn' ? 'কনফার্মড' : 'Confirmed',
                        dotClass: 'bg-blue-500',
                      },
                      {
                        value: 'pending_12h',
                        label: lang === 'bn' ? 'পেন্ডিং (১২ ঘণ্টা)' : 'Pending (12h)',
                        dotClass: 'bg-amber-500',
                      },
                    ]}
                    onChange={(val) => setOrderStatus(val as OrderStatus)}
                    buttonClassName="min-h-[42px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || selectedLines.length === 0}
                  style={{
                    backgroundColor: brandColor,
                    color: brandText,
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 sm:px-7 rounded-xl text-xs sm:text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {saving
                      ? lang === 'bn'
                        ? 'সেভ হচ্ছে...'
                        : 'Saving...'
                      : lang === 'bn'
                        ? 'সেভ করুন'
                        : 'Save'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const preview = buildPreviewOrderRecord();
                    if (preview) onOpenInvoicePreview(preview);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-700 dark:text-slate-300"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'শেয়ার / প্রিন্ট' : 'Share/Print'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const preview = buildPreviewOrderRecord();
                    if (preview) onOpenPosReceiptPreview(preview);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-700 dark:text-slate-300"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট (POS)' : 'Print (POS)'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Bright White Product Picker Modal */}
      {pickerOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[55] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'bn' ? 'প্রোডাক্ট বাছাই করুন' : 'Select Products'}
            onClick={() => setPickerOpen(false)}
          >
            <div
              className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85dvh] dark:bg-slate-900 dark:border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'স্টোর থেকে প্রোডাক্ট বাছাই করুন' : 'Select Products'}
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {lang === 'bn'
                      ? `${products.length}টি পণ্যের মধ্যে ${totalUnits}টি নির্বাচিত`
                      : `${totalUnits} selected from ${products.length} products`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer dark:hover:text-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'প্রোডাক্টের নাম বা SKU দিয়ে খুঁজুন...'
                        : 'Search products by name or SKU...'
                    }
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-slate-400 dark:bg-slate-950 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {filteredPickerProducts.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {products.length === 0
                      ? lang === 'bn'
                        ? 'আপনার স্টোরে এখনো কোনো প্রোডাক্ট নেই।'
                        : 'No products in your store yet.'
                      : lang === 'bn'
                        ? 'কোনো প্রোডাক্ট পাওয়া যায়নি।'
                        : 'No matching products found.'}
                  </div>
                ) : (
                  filteredPickerProducts.map((product) => {
                    const qty = cartQty[product.id] || 0;
                    const stockNum = Math.max(0, Math.floor(Number(product.stock ?? 0)));
                    const outOfStock = stockNum <= 0;
                    const unitPrice = Number(product.selling_price ?? product.price ?? 0);

                    return (
                      <div
                        key={product.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          qty > 0 ? 'bg-indigo-50/45' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ResilientProductImage
                            src={getPrimaryProductImage(product)}
                            alt={product.title}
                            className="w-11 h-11 rounded-xl border border-slate-200 shrink-0 dark:border-slate-700"
                            iconClassName="w-4 h-4 text-slate-300"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate dark:text-slate-100">
                              {product.title}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                              <span className="font-mono font-bold text-slate-800 tabular-nums dark:text-slate-200">
                                {formatTaka(unitPrice, lang)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-medium tabular-nums ${
                                  outOfStock
                                    ? 'text-rose-600'
                                    : stockNum <= 5
                                      ? 'text-amber-700'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {outOfStock
                                  ? lang === 'bn'
                                    ? 'স্টক শেষ'
                                    : 'Out of stock'
                                  : lang === 'bn'
                                    ? `স্টক: ${stockNum}`
                                    : `Stock: ${stockNum}`}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {qty > 0 ? (
                            <div className="inline-flex items-center border border-indigo-200 bg-white rounded-xl overflow-hidden shadow-2xs dark:border-indigo-800/70 dark:bg-slate-900">
                              <button
                                type="button"
                                onClick={() => adjustQty(product, -1)}
                                aria-label={lang === 'bn' ? 'কমান' : 'Decrease'}
                                className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-700"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-bold text-indigo-700 tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustQty(product, 1)}
                                disabled={qty >= stockNum}
                                aria-label={lang === 'bn' ? 'বাড়ান' : 'Increase'}
                                className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-700"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => adjustQty(product, 1)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer inline-flex items-center gap-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'যোগ' : 'Add'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-3 border-t border-slate-100 bg-white flex items-center justify-between gap-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'সর্বমোট:' : 'Subtotal:'} </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatMoney2(subtotal, lang)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  style={{ backgroundColor: brandColor, color: brandText }}
                  className="min-h-[40px] px-5 rounded-xl hover:brightness-105 text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? `সম্পন্ন (${totalUnits})` : `Done (${totalUnits})`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>,
    document.body
  );
}
