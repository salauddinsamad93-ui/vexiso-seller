import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Globe,
  Megaphone,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { formatDateTime, formatTaka } from '../lib/i18n';
import { formatSupabaseError, updateSellerStore } from '../lib/supabase';
import {
  BlockedPhoneEntry,
  DEFAULT_MARKETING_CONFIG,
  Language,
  normalizePaymentConfig,
  OrderRecord,
  PromoCoupon,
  StoreMarketingConfig,
  StoreRecord,
} from '../types/vexiso';

function normalizePhoneDigits(raw?: string | null): string {
  return String(raw || '').replace(/[^\d+]/g, '').trim();
}

// ============================================================================
// 1. PROMO CODES / COUPONS VIEW
// ============================================================================

interface CouponsViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
}

export function CouponsView({ store, lang, onStoreUpdated }: CouponsViewProps) {
  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );
  const coupons = paymentConfig.coupons || [];

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [value, setValue] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const persistCoupons = async (nextCoupons: PromoCoupon[], successText: string) => {
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const updated = await updateSellerStore(store.id, {
        payment_config: {
          ...paymentConfig,
          coupons: nextCoupons,
        },
      });
      onStoreUpdated(updated);
      setSavedMsg(successText);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const numVal = Number(value);
    const numMin = minOrder.trim() ? Math.max(0, Number(minOrder)) : 0;

    if (!cleanCode || cleanCode.length < 3) {
      setErrorMsg(
        lang === 'bn' ? 'কমপক্ষে ৩ অক্ষরের কুপন কোড লিখুন (যেমন: EID100)।' : 'Enter a coupon code with at least 3 characters (e.g., EID100).'
      );
      return;
    }
    if (!Number.isFinite(numVal) || numVal <= 0) {
      setErrorMsg(lang === 'bn' ? 'সঠিক ডিসকাউন্ট পরিমাণ দিন।' : 'Enter a valid discount amount.');
      return;
    }
    if (discountType === 'percentage' && numVal > 90) {
      setErrorMsg(lang === 'bn' ? 'শতাংশ ডিসকাউন্ট সর্বোচ্চ ৯০% হতে পারে।' : 'Percentage discount cannot exceed 90%.');
      return;
    }
    if (coupons.some((c) => c.code.toUpperCase() === cleanCode)) {
      setErrorMsg(lang === 'bn' ? 'এই কোডটি আগেই তৈরি করা হয়েছে।' : 'This coupon code already exists.');
      return;
    }

    const nextEntry: PromoCoupon = {
      id: `cpn-${Date.now()}`,
      code: cleanCode,
      discount_type: discountType,
      discount_value: numVal,
      min_order: Number.isFinite(numMin) ? numMin : 0,
      active: true,
      created_at: new Date().toISOString(),
    };

    await persistCoupons(
      [nextEntry, ...coupons],
      lang === 'bn' ? `"${cleanCode}" কুপন চালু হয়েছে!` : `Coupon "${cleanCode}" is now live!`
    );
    setCode('');
    setValue('');
    setMinOrder('');
  };

  const handleToggleCoupon = async (id: string) => {
    const next = coupons.map((c) => (c.id === id ? { ...c, active: !c.active } : c));
    await persistCoupons(next, lang === 'bn' ? 'কুপন স্ট্যাটাস আপডেট হয়েছে।' : 'Coupon status updated.');
  };

  const handleDeleteCoupon = async (id: string) => {
    const next = coupons.filter((c) => c.id !== id);
    await persistCoupons(next, lang === 'bn' ? 'কুপন মুছে ফেলা হয়েছে।' : 'Coupon deleted.');
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Tag className="w-5 h-5" />
          </span>
          <span>{lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes & Coupons'}</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {lang === 'bn'
            ? 'কাস্টমাররা চেকআউটে এই কোডগুলো ব্যবহার করে সাথে সাথে ডিসকাউন্ট পাবে।'
            : 'Create instant discount codes customers can apply right inside your storefront checkout.'}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Create Coupon Card */}
      <form
        onSubmit={handleAddCoupon}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs"
      >
        <p className="text-sm font-bold text-slate-900">
          {lang === 'bn' ? 'নতুন কুপন তৈরি করুন' : 'Create New Coupon'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="coupon-code" className="block text-xs font-medium text-slate-700">
              {lang === 'bn' ? 'কুপন কোড *' : 'Coupon Code *'}
            </label>
            <input
              id="coupon-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="EID100"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold uppercase tracking-wider border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-700">
              {lang === 'bn' ? 'ডিসকাউন্ট ধরন' : 'Discount Type'}
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setDiscountType('fixed')}
                className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  discountType === 'fixed'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'bn' ? 'নির্দিষ্ট (৳)' : 'Fixed (৳)'}
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('percentage')}
                className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  discountType === 'percentage'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'bn' ? 'শতাংশ (%)' : 'Percent (%)'}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="coupon-val" className="block text-xs font-medium text-slate-700">
              {discountType === 'fixed'
                ? lang === 'bn'
                  ? 'ছাড়ের পরিমাণ (৳) *'
                  : 'Discount Amount (৳) *'
                : lang === 'bn'
                  ? 'ছাড়ের হার (%) *'
                  : 'Discount Percent (%) *'}
            </label>
            <input
              id="coupon-val"
              type="number"
              min={1}
              max={discountType === 'percentage' ? 90 : undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={discountType === 'fixed' ? '100' : '10'}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="coupon-min" className="block text-xs font-medium text-slate-700">
              {lang === 'bn' ? 'সর্বনিম্ন অর্ডার (৳) — ঐচ্ছিক' : 'Minimum Order (৳) — Optional'}
            </label>
            <input
              id="coupon-min"
              type="number"
              min={0}
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="500"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? (lang === 'bn' ? 'সেভ হচ্ছে...' : 'Saving...') : lang === 'bn' ? 'কুপন যোগ করুন' : 'Add Coupon'}</span>
          </button>
        </div>
      </form>

      {/* Active & Inactive Coupons List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            {lang === 'bn' ? 'আপনার কুপন তালিকা' : 'Your Promo Codes'} ({coupons.length})
          </h2>
        </div>

        {coupons.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto">
              <Tag className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {lang === 'bn' ? 'কোনো কুপন এখনো তৈরি করা হয়নি' : 'No promo codes yet'}
            </p>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'উপরে কোড লিখে আপনার প্রথম ডিসকাউন্ট কুপন তৈরি করুন।'
                : 'Create your first coupon above to reward shoppers at checkout.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {coupons.map((coupon) => (
              <div
                key={coupon.id}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg font-mono font-bold text-xs tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-200">
                      {coupon.code}
                    </span>
                    <span className="text-sm font-bold text-emerald-700 font-mono tabular-nums">
                      {coupon.discount_type === 'fixed'
                        ? `-${formatTaka(coupon.discount_value, lang)}`
                        : `-${coupon.discount_value}%`}
                    </span>
                    {!coupon.active && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">
                        {lang === 'bn' ? 'বন্ধ' : 'Paused'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {coupon.min_order && coupon.min_order > 0
                      ? lang === 'bn'
                        ? `সর্বনিম্ন অর্ডার: ${formatTaka(coupon.min_order, lang)}`
                        : `Min order: ${formatTaka(coupon.min_order, lang)}`
                      : lang === 'bn'
                        ? 'যেকোনো অর্ডারে প্রযোজ্য'
                        : 'Valid on any order total'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={coupon.active}
                    disabled={saving}
                    onClick={() => handleToggleCoupon(coupon.id)}
                    className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                      coupon.active ? 'bg-emerald-600' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        coupon.active ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleDeleteCoupon(coupon.id)}
                    aria-label={`Delete ${coupon.code}`}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. CUSTOMERS DIRECTORY VIEW (Auto-aggregated from Orders)
// ============================================================================

interface CustomersViewProps {
  store: StoreRecord;
  lang: Language;
  orders: OrderRecord[];
  onStoreUpdated: (updated: StoreRecord) => void;
}

interface CustomerSummary {
  key: string;
  name: string;
  phone: string;
  address: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

export function CustomersView({ store, lang, orders, onStoreUpdated }: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [blockingPhone, setBlockingPhone] = useState<string | null>(null);

  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );
  const blockedSet = useMemo(
    () => new Set((paymentConfig.blocked_phones || []).map((b) => normalizePhoneDigits(b.phone))),
    [paymentConfig.blocked_phones]
  );

  const customers = useMemo<CustomerSummary[]>(() => {
    const map = new Map<string, CustomerSummary>();
    for (const order of orders) {
      const digits = normalizePhoneDigits(order.customer_phone);
      const key = digits || order.customer_name.trim().toLowerCase() || order.id;
      const existing = map.get(key);
      const orderTotal =
        order.status !== 'cancelled' && order.status !== 'returned'
          ? Number(order.total_amount || 0)
          : 0;

      const orderAddress = [order.address_detail, order.upazila, order.district, order.division]
        .filter(Boolean)
        .join(', ');

      if (!existing) {
        map.set(key, {
          key,
          name: order.customer_name || 'Guest Customer',
          phone: order.customer_phone || '',
          address: orderAddress,
          orderCount: 1,
          totalSpent: orderTotal,
          lastOrderAt: order.created_at,
        });
      } else {
        existing.orderCount += 1;
        existing.totalSpent += orderTotal;
        if (new Date(order.created_at).getTime() > new Date(existing.lastOrderAt).getTime()) {
          existing.lastOrderAt = order.created_at;
          if (order.customer_name) existing.name = order.customer_name;
          if (orderAddress) existing.address = orderAddress;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const repeatCount = customers.filter((c) => c.orderCount > 1).length;
  const totalCustomerSpend = customers.reduce((sum, c) => sum + c.totalSpent, 0);

  const handleQuickBlock = async (customer: CustomerSummary) => {
    const digits = normalizePhoneDigits(customer.phone);
    if (!digits || blockedSet.has(digits) || blockingPhone) return;
    setBlockingPhone(digits);
    try {
      const nextBlocked: BlockedPhoneEntry[] = [
        {
          phone: customer.phone.trim(),
          reason:
            lang === 'bn'
              ? `${customer.name} — কাস্টমার তালিকা থেকে ব্লক`
              : `Blocked from Customers (${customer.name})`,
          blocked_at: new Date().toISOString(),
        },
        ...(paymentConfig.blocked_phones || []),
      ];
      const updated = await updateSellerStore(store.id, {
        payment_config: { ...paymentConfig, blocked_phones: nextBlocked },
      });
      onStoreUpdated(updated);
    } finally {
      setBlockingPhone(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </span>
          <span>{lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers Directory'}</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {lang === 'bn'
            ? 'আপনার সব অর্ডার থেকে স্বয়ংক্রিয়ভাবে তৈরি ইউনিক কাস্টমারের তালিকা।'
            : 'Automatically built from your store orders — track top buyers and repeat customers.'}
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="bg-cyan-50/70 border border-cyan-200 rounded-xl p-3 sm:p-4">
          <p className="text-[11px] font-semibold text-cyan-800">
            {lang === 'bn' ? 'মোট কাস্টমার' : 'Total Buyers'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
            {customers.length}
          </p>
        </div>
        <div className="bg-violet-50/70 border border-violet-200 rounded-xl p-3 sm:p-4">
          <p className="text-[11px] font-semibold text-violet-800">
            {lang === 'bn' ? 'রিপিট ক্রেতা' : 'Repeat Buyers'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
            {repeatCount}
          </p>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 sm:p-4">
          <p className="text-[11px] font-semibold text-emerald-800">
            {lang === 'bn' ? 'মোট ক্রয়' : 'Lifetime Spend'}
          </p>
          <p className="font-mono text-base sm:text-xl font-bold text-slate-900 mt-1 tabular-nums truncate">
            {formatTaka(totalCustomerSpend, lang)}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={lang === 'bn' ? 'নাম বা ফোন নম্বর দিয়ে খুঁজুন...' : 'Search by name, phone, or area...'}
          className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-600"
        />
      </div>

      {/* Customer List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {lang === 'bn' ? 'কোনো কাস্টমার পাওয়া যায়নি' : 'No customers found yet'}
            </p>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'কাস্টমাররা অর্ডার করলে তাদের তথ্য এখানে স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                : 'Customer profiles appear automatically as soon as orders arrive.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((c) => {
              const digits = normalizePhoneDigits(c.phone);
              const isBlocked = digits ? blockedSet.has(digits) : false;
              return (
                <div
                  key={c.key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm text-slate-900">{c.name}</p>
                      {c.orderCount > 1 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-violet-100 text-violet-700">
                          {lang === 'bn' ? 'রিপিট ক্রেতা' : 'Repeat'}
                        </span>
                      )}
                      {isBlocked && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-700">
                          {lang === 'bn' ? 'ব্লকড' : 'Blocked'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                      {c.phone && (
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex items-center gap-1 font-mono text-teal-700 hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{c.phone}</span>
                        </a>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <ShoppingBag className="w-3 h-3" />
                        <span>
                          {c.orderCount} {lang === 'bn' ? 'টি অর্ডার' : c.orderCount === 1 ? 'order' : 'orders'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Calendar className="w-3 h-3" />
                        <span>{formatDateTime(c.lastOrderAt, lang)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">
                        {lang === 'bn' ? 'মোট খরচ' : 'Total Spent'}
                      </p>
                      <p className="font-mono font-bold text-sm text-emerald-700 tabular-nums">
                        {formatTaka(c.totalSpent, lang)}
                      </p>
                    </div>
                    {c.phone && !isBlocked && (
                      <button
                        type="button"
                        disabled={blockingPhone === digits}
                        onClick={() => handleQuickBlock(c)}
                        title={lang === 'bn' ? 'এই নম্বরটি ব্লক করুন' : 'Block this number'}
                        className="min-h-[34px] px-2.5 text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'ব্লক' : 'Block'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. FAKE ORDER BLOCK LIST VIEW
// ============================================================================

interface BlockListViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
}

export function BlockListView({ store, lang, onStoreUpdated }: BlockListViewProps) {
  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );
  const blockedPhones = paymentConfig.blocked_phones || [];

  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const persistBlocked = async (next: BlockedPhoneEntry[], msg: string) => {
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const updated = await updateSellerStore(store.id, {
        payment_config: {
          ...paymentConfig,
          blocked_phones: next,
        },
      });
      onStoreUpdated(updated);
      setSavedMsg(msg);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizePhoneDigits(phone);
    if (digits.length < 10) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।'
          : 'Enter a valid phone number (e.g., 017XXXXXXXX).'
      );
      return;
    }
    if (blockedPhones.some((b) => normalizePhoneDigits(b.phone) === digits)) {
      setErrorMsg(lang === 'bn' ? 'এই নম্বরটি আগেই ব্লক করা আছে।' : 'This number is already in your block list.');
      return;
    }

    const entry: BlockedPhoneEntry = {
      phone: phone.trim(),
      reason: reason.trim() || undefined,
      blocked_at: new Date().toISOString(),
    };
    await persistBlocked(
      [entry, ...blockedPhones],
      lang === 'bn' ? 'নম্বরটি ব্লক লিস্টে যোগ করা হয়েছে।' : 'Phone number added to Block List.'
    );
    setPhone('');
    setReason('');
  };

  const handleUnblock = async (targetPhone: string) => {
    const targetDigits = normalizePhoneDigits(targetPhone);
    const next = blockedPhones.filter((b) => normalizePhoneDigits(b.phone) !== targetDigits);
    await persistBlocked(next, lang === 'bn' ? 'নম্বরটি আনব্লক করা হয়েছে।' : 'Phone number unblocked.');
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </span>
          <span>{lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fake Order Block List'}</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {lang === 'bn'
            ? 'ব্লক করা নম্বর থেকে কেউ আপনার দোকানে চেকআউট করতে চাইলে স্বয়ংক্রিয়ভাবে আটকে দেওয়া হবে।'
            : 'Stop prank or abusive buyers — blocked phone numbers are politely prevented from checking out.'}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Add Phone Form */}
      <form
        onSubmit={handleAddBlock}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="block-phone" className="block text-xs font-medium text-slate-700">
              {lang === 'bn' ? 'ফোন নম্বর *' : 'Phone Number *'}
            </label>
            <input
              id="block-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01712-345678"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="block-reason" className="block text-xs font-medium text-slate-700">
              {lang === 'bn' ? 'কারণ (ঐচ্ছিক)' : 'Reason Note (Optional)'}
            </label>
            <input
              id="block-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: ডেলিভারি রিসিভ করেনি' : 'e.g., Refused COD parcel twice'}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            <Ban className="w-4 h-4" />
            <span>{saving ? (lang === 'bn' ? 'ব্লক হচ্ছে...' : 'Blocking...') : lang === 'bn' ? 'নম্বর ব্লক করুন' : 'Block Number'}</span>
          </button>
        </div>
      </form>

      {/* Blocked Numbers List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">
            {lang === 'bn' ? 'ব্লক করা নম্বরসমূহ' : 'Blocked Phone Numbers'} ({blockedPhones.length})
          </h2>
        </div>
        {blockedPhones.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {lang === 'bn' ? 'কোনো নম্বর ব্লক করা নেই' : 'No blocked numbers yet'}
            </p>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'সন্দেহজনক বা ফেক অর্ডারকারীর নম্বর এখানে যোগ করুন।'
                : 'Add suspicious or prank buyer phone numbers above anytime.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {blockedPhones.map((entry, idx) => (
              <div
                key={`${entry.phone}-${idx}`}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono font-bold text-sm text-slate-900">{entry.phone}</p>
                  {entry.reason && <p className="text-xs text-slate-500">{entry.reason}</p>}
                  <p className="text-[11px] text-slate-400">
                    {formatDateTime(entry.blocked_at, lang)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleUnblock(entry.phone)}
                  className="min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  {lang === 'bn' ? 'আনব্লক' : 'Unblock'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 4. MARKETING & STORE POLICIES VIEW
// ============================================================================

interface MarketingPoliciesViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
}

export function MarketingPoliciesView({
  store,
  lang,
  onStoreUpdated,
}: MarketingPoliciesViewProps) {
  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );

  const [form, setForm] = useState<StoreMarketingConfig>(() => ({
    ...DEFAULT_MARKETING_CONFIG,
    ...(paymentConfig.marketing || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const updated = await updateSellerStore(store.id, {
        payment_config: {
          ...paymentConfig,
          marketing: {
            fb_pixel_id: form.fb_pixel_id.trim(),
            google_tag_id: form.google_tag_id.trim(),
            facebook_url: form.facebook_url.trim(),
            instagram_url: form.instagram_url.trim(),
            youtube_url: form.youtube_url.trim(),
            return_policy: form.return_policy.trim(),
          },
        },
      });
      onStoreUpdated(updated);
      setSavedMsg(
        lang === 'bn'
          ? 'মার্কেটিং ও পলিসি সেটিংস সেভ হয়েছে!'
          : 'Marketing & Store Policies saved!'
      );
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
            <Megaphone className="w-5 h-5" />
          </span>
          <span>{lang === 'bn' ? 'মার্কেটিং ও স্টোর পলিসি' : 'Marketing & Store Policies'}</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {lang === 'bn'
            ? 'ফেসবুক পিক্সেল, সোশ্যাল মিডিয়া লিংক এবং রিটার্ন/রিফান্ড পলিসি যোগ করুন।'
            : 'Connect ad tracking pixels, link your social pages, and publish a clear return policy on your storefront.'}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Tracking Pixels */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            {lang === 'bn' ? 'অ্যাড ট্র্যাকিং ও অ্যানালিটিক্স' : 'Ad Tracking & Analytics'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'Facebook Boost / Meta Ads ও Google Ads ট্র্যাক করার জন্য আইডি দিন।'
              : 'Add your Meta Pixel or Google Tag ID to measure ad conversions.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="mkt-fb-pixel" className="block text-xs font-medium text-slate-700">
              Facebook / Meta Pixel ID
            </label>
            <input
              id="mkt-fb-pixel"
              type="text"
              value={form.fb_pixel_id}
              onChange={(e) => setForm((f) => ({ ...f, fb_pixel_id: e.target.value }))}
              placeholder="e.g., 123456789012345"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="mkt-gtag" className="block text-xs font-medium text-slate-700">
              Google Tag / GA4 ID
            </label>
            <input
              id="mkt-gtag"
              type="text"
              value={form.google_tag_id}
              onChange={(e) => setForm((f) => ({ ...f, google_tag_id: e.target.value }))}
              placeholder="e.g., G-XXXXXXXXXX"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>
      </div>

      {/* Social Media Links */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-teal-600" />
          <h2 className="text-sm font-bold text-slate-900">
            {lang === 'bn' ? 'সোশ্যাল মিডিয়া লিংক (ফুটারে দেখাবে)' : 'Social Links (Shown on Storefront Footer)'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="mkt-fb" className="block text-xs font-medium text-slate-700">
              Facebook Page URL
            </label>
            <input
              id="mkt-fb"
              type="url"
              value={form.facebook_url}
              onChange={(e) => setForm((f) => ({ ...f, facebook_url: e.target.value }))}
              placeholder="https://facebook.com/yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="mkt-ig" className="block text-xs font-medium text-slate-700">
              Instagram URL
            </label>
            <input
              id="mkt-ig"
              type="url"
              value={form.instagram_url}
              onChange={(e) => setForm((f) => ({ ...f, instagram_url: e.target.value }))}
              placeholder="https://instagram.com/yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="mkt-yt" className="block text-xs font-medium text-slate-700">
              YouTube Channel URL
            </label>
            <input
              id="mkt-yt"
              type="url"
              value={form.youtube_url}
              onChange={(e) => setForm((f) => ({ ...f, youtube_url: e.target.value }))}
              placeholder="https://youtube.com/@yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>
      </div>

      {/* Return & Refund Policy */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
        <div>
          <label htmlFor="mkt-policy" className="block text-sm font-bold text-slate-900">
            {lang === 'bn' ? 'রিটার্ন ও রিফান্ড পলিসি' : 'Return & Refund Policy'}
          </label>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'কাস্টমাররা আপনার দোকানের নিচে "Return Policy" বাটনে ক্লিক করে এটি পড়তে পারবে।'
              : 'Displayed cleanly in your storefront footer so buyers shop with confidence.'}
          </p>
        </div>
        <textarea
          id="mkt-policy"
          rows={5}
          value={form.return_policy}
          onChange={(e) => setForm((f) => ({ ...f, return_policy: e.target.value }))}
          placeholder={
            lang === 'bn'
              ? 'যেমন: ডেলিভারিম্যানের সামনে পণ্য চেক করে নেবেন। কোনো ত্রুটি থাকলে ৩ দিনের মধ্যে ফ্রি রিপ্লেসমেন্ট পাবেন...'
              : 'e.g., Check your product in front of the delivery rider. Defective or wrong items can be exchanged free within 3 days...'
          }
          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 leading-relaxed"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
        >
          <Check className="w-4 h-4" />
          <span>
            {saving
              ? lang === 'bn'
                ? 'সেভ হচ্ছে...'
                : 'Saving...'
              : lang === 'bn'
                ? 'সেটিংস সেভ করুন'
                : 'Save Marketing & Policies'}
          </span>
        </button>
      </div>
    </form>
  );
}
