import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Globe,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { formatDateTime, formatTaka, ORDER_STATUS_META } from '../lib/i18n';
import { formatStoreSubdomain } from '../lib/storeUrl';
import {
  deleteStoreCustomer,
  deleteStorePromoCode,
  fetchStoreCustomers,
  fetchStorePromoCodes,
  formatSupabaseError,
  toggleStorePromoCodeActive,
  updateSellerStore,
  upsertStorePromoCode,
} from '../lib/supabase';
import { MarketingPixelsCard } from './MarketingPixelsCard';
import {
  BlockedPhoneEntry,
  DEFAULT_MARKETING_CONFIG,
  getStorefrontSettings,
  Language,
  normalizePaymentConfig,
  normalizePhoneDigits,
  normalizeStorePromoCodes,
  OrderRecord,
  phonesMatch,
  PromoCoupon,
  ReviewRecord,
  StoreCustomerAddress,
  StoreCustomerRecord,
  StoreMarketingConfig,
  StorePoliciesConfig,
  StoreRecord,
  toStorePromoCodeEntries,
} from '../types/vexiso';

// ============================================================================
// 1. PROMO CODES / COUPONS VIEW
// ============================================================================

interface CouponsViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
  onErrorToast?: (title: string, message: string) => void;
}

function toDateInputVal(raw?: string | null): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CouponsView({ store, lang, onStoreUpdated, onErrorToast }: CouponsViewProps) {
  const legacyCoupons = useMemo(
    () => normalizeStorePromoCodes(store),
    [store.promo_codes, store.payment_config]
  );

  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [tableMissing, setTableMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [value, setValue] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [formActive, setFormActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const reportError = useCallback(
    (msg: string, title?: string) => {
      setErrorMsg(msg);
      if (onErrorToast) {
        onErrorToast(
          title || (lang === 'bn' ? 'প্রোমো কোড সেভ করা যায়নি' : 'Promo code error'),
          msg
        );
      }
    },
    [lang, onErrorToast]
  );

  const loadPromoCodes = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchStorePromoCodes(store.id);
      if (res.tableMissing) {
        setTableMissing(true);
        setCoupons(normalizeStorePromoCodes(store));
      } else {
        setTableMissing(false);
        setCoupons(res.promoCodes);
      }
    } catch (err) {
      reportError(
        formatSupabaseError(err, lang),
        lang === 'bn' ? 'প্রোমো কোড লোড করা যায়নি' : 'Could not load promo codes'
      );
      setCoupons(normalizeStorePromoCodes(store));
    } finally {
      setLoading(false);
    }
  }, [store.id]);

  useEffect(() => {
    void loadPromoCodes();
  }, [loadPromoCodes]);

  const syncStoreMirror = async (nextCoupons: PromoCoupon[]) => {
    const latestPayCfg = normalizePaymentConfig(store.payment_config);
    const updated = await updateSellerStore(store.id, {
      promo_codes: toStorePromoCodeEntries(nextCoupons),
      payment_config: {
        ...latestPayCfg,
        coupons: nextCoupons,
      },
    });
    onStoreUpdated(updated);
  };

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setDiscountType('fixed');
    setValue('');
    setMinOrder('');
    setExpiryDate('');
    setFormActive(true);
  };

  const startEdit = (coupon: PromoCoupon) => {
    setEditingId(coupon.id);
    setCode(coupon.code);
    setDiscountType(coupon.discount_type);
    setValue(String(coupon.discount_value));
    setMinOrder(coupon.min_order && coupon.min_order > 0 ? String(coupon.min_order) : '');
    setExpiryDate(toDateInputVal(coupon.expires_at));
    setFormActive(coupon.active);
    setErrorMsg(null);
    setSavedMsg(null);
  };

  const handleSubmitCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg(null);
    setSavedMsg(null);

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const numVal = Number(value);
    const numMin = minOrder.trim() ? Math.max(0, Number(minOrder)) : 0;

    if (!cleanCode || cleanCode.length < 3) {
      reportError(
        lang === 'bn'
          ? 'কমপক্ষে ৩ অক্ষরের প্রোমো কোড লিখুন (যেমন: EID100)।'
          : 'Enter a promo code with at least 3 characters (e.g., EID100).'
      );
      return;
    }
    if (!Number.isFinite(numVal) || numVal <= 0) {
      reportError(lang === 'bn' ? 'সঠিক ডিসকাউন্ট পরিমাণ দিন।' : 'Enter a valid discount value.');
      return;
    }
    if (discountType === 'percentage' && numVal > 90) {
      reportError(
        lang === 'bn' ? 'শতাংশ ডিসকাউন্ট সর্বোচ্চ ৯০% হতে পারে।' : 'Percentage discount cannot exceed 90%.'
      );
      return;
    }
    if (
      coupons.some(
        (c) => c.code.toUpperCase() === cleanCode && (!editingId || c.id !== editingId)
      )
    ) {
      reportError(
        lang === 'bn' ? 'এই প্রোমো কোডটি আগেই তৈরি করা হয়েছে।' : 'This promo code already exists.'
      );
      return;
    }

    const expiresIso = expiryDate.trim()
      ? new Date(`${expiryDate.trim()}T23:59:59`).toISOString()
      : null;
    const existingEditing = editingId ? coupons.find((c) => c.id === editingId) : undefined;

    setSaving(true);
    try {
      const res = await upsertStorePromoCode(
        store.id,
        {
          code: cleanCode,
          discount_type: discountType,
          discount_value: numVal,
          min_order: Number.isFinite(numMin) ? numMin : 0,
          active: formActive,
          expires_at: expiresIso,
          usage_count: existingEditing?.usage_count ?? 0,
        },
        !tableMissing && editingId ? editingId : undefined
      );

      let nextCoupons: PromoCoupon[];
      if (res.tableMissing || !res.promo) {
        setTableMissing(true);
        const entry: PromoCoupon = {
          id: editingId || `cpn-${Date.now()}`,
          code: cleanCode,
          discount_type: discountType,
          discount_value: numVal,
          min_order: Number.isFinite(numMin) ? numMin : 0,
          active: formActive,
          expires_at: expiresIso,
          usage_count: existingEditing?.usage_count ?? 0,
          created_at: existingEditing?.created_at || new Date().toISOString(),
        };
        const baseList = coupons.length > 0 ? coupons : legacyCoupons;
        nextCoupons = editingId
          ? baseList.map((c) => (c.id === editingId ? entry : c))
          : [entry, ...baseList];
      } else {
        const savedPromo = res.promo;
        nextCoupons = editingId
          ? coupons.map((c) => (c.id === editingId ? savedPromo : c))
          : [savedPromo, ...coupons];
      }

      if (res.tableMissing || !res.promo) {
        await syncStoreMirror(nextCoupons);
      } else {
        await syncStoreMirror(nextCoupons).catch(() => {});
      }
      setCoupons(nextCoupons);

      setSavedMsg(
        editingId
          ? lang === 'bn'
            ? `"${cleanCode}" প্রোমো কোড আপডেট হয়েছে!`
            : `Promo code "${cleanCode}" updated!`
          : lang === 'bn'
            ? `"${cleanCode}" প্রোমো কোড চালু হয়েছে!`
            : `Promo code "${cleanCode}" created!`
      );
      resetForm();
    } catch (err) {
      reportError(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoupon = async (coupon: PromoCoupon) => {
    if (busyId || saving) return;
    const nextActive = !coupon.active;
    setBusyId(coupon.id);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      let nextCoupons: PromoCoupon[];
      if (!tableMissing) {
        const res = await toggleStorePromoCodeActive(store.id, coupon.id, nextActive);
        if (res.tableMissing || !res.promo) {
          setTableMissing(true);
          nextCoupons = coupons.map((c) =>
            c.id === coupon.id ? { ...c, active: nextActive } : c
          );
        } else {
          nextCoupons = coupons.map((c) => (c.id === coupon.id ? res.promo! : c));
        }
      } else {
        nextCoupons = coupons.map((c) =>
          c.id === coupon.id ? { ...c, active: nextActive } : c
        );
      }

      if (tableMissing) {
        await syncStoreMirror(nextCoupons);
      } else {
        await syncStoreMirror(nextCoupons).catch(() => {});
      }
      setCoupons(nextCoupons);
      setSavedMsg(
        lang === 'bn'
          ? `প্রোমো কোড স্ট্যাটাস ${nextActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'} করা হয়েছে।`
          : `Promo code marked ${nextActive ? 'Active' : 'Inactive'}.`
      );
    } catch (err) {
      reportError(
        formatSupabaseError(err, lang),
        lang === 'bn' ? 'স্ট্যাটাস আপডেট হয়নি' : 'Could not update promo code'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCoupon = async (coupon: PromoCoupon) => {
    if (busyId || saving) return;
    setBusyId(coupon.id);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      if (!tableMissing) {
        const res = await deleteStorePromoCode(store.id, coupon.id);
        if (res.tableMissing) setTableMissing(true);
      }
      const nextCoupons = coupons.filter((c) => c.id !== coupon.id);
      if (tableMissing) {
        await syncStoreMirror(nextCoupons);
      } else {
        await syncStoreMirror(nextCoupons).catch(() => {});
      }
      setCoupons(nextCoupons);
      if (editingId === coupon.id) resetForm();
      setSavedMsg(
        lang === 'bn' ? `"${coupon.code}" মুছে ফেলা হয়েছে।` : `Promo code "${coupon.code}" deleted.`
      );
    } catch (err) {
      reportError(
        formatSupabaseError(err, lang),
        lang === 'bn' ? 'প্রোমো কোড মুছা যায়নি' : 'Could not delete promo code'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 dark:text-slate-100">
            <span className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Tag className="w-5 h-5" />
            </span>
            <span>{lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes & Coupons'}</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1 dark:text-slate-400">
            {lang === 'bn'
              ? 'কাস্টমাররা চেকআউটে এই কোডগুলো ব্যবহার করে সাথে সাথে ডিসকাউন্ট পাবে।'
              : 'Create, edit, and manage discount codes connected directly to your store checkout.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPromoCodes()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-300"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Create / Edit Promo Code Card */}
      <form
        onSubmit={handleSubmitCoupon}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs dark:bg-slate-900 dark:border-slate-700"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {editingId
              ? lang === 'bn'
                ? 'প্রোমো কোড এডিট করুন'
                : 'Edit Promo Code'
              : lang === 'bn'
                ? 'নতুন প্রোমো কোড তৈরি করুন'
                : 'Create New Promo Code'}
          </p>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-slate-100"
            >
              {lang === 'bn' ? 'এডিট বাতিল' : 'Cancel Edit'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="coupon-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'প্রোমো কোড *' : 'Promo Code *'}
            </label>
            <input
              id="coupon-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="EID100"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono font-bold uppercase tracking-wider border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'ডিসকাউন্ট ধরন' : 'Discount Type'}
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setDiscountType('fixed')}
                className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer${
                  discountType === 'fixed'
                    ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'bn' ? 'নির্দিষ্ট (Fixed ৳)' : 'Fixed ৳'}
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('percentage')}
                className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer${
                  discountType === 'percentage'
                    ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'bn' ? 'শতাংশ (Percentage %)' : 'Percentage %'}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="coupon-val" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {discountType === 'fixed'
                ? lang === 'bn'
                  ? 'ডিসকাউন্ট পরিমাণ (৳) *'
                  : 'Discount Amount (৳) *'
                : lang === 'bn'
                  ? 'ডিসকাউন্ট হার (%) *'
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
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="coupon-min" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'সর্বনিম্ন অর্ডার (৳) — ঐচ্ছিক' : 'Minimum Order Amount (৳) — Optional'}
            </label>
            <input
              id="coupon-min"
              type="number"
              min={0}
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="500"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="coupon-expiry" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'মেয়াদ শেষ হওয়ার তারিখ (ঐচ্ছিক)' : 'Expiry Date (Optional)'}
            </label>
            <input
              id="coupon-expiry"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1 flex flex-col justify-end">
            <div className="flex items-center justify-between min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {formActive
                  ? lang === 'bn'
                    ? 'স্ট্যাটাস: সক্রিয় (Active)'
                    : 'Status: Active'
                  : lang === 'bn'
                    ? 'স্ট্যাটাস: নিষ্ক্রিয় (Inactive)'
                    : 'Status: Inactive'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={formActive}
                onClick={() => setFormActive((a) => !a)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                  formActive ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    formActive ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              {lang === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {saving
                ? lang === 'bn'
                  ? 'সেভ হচ্ছে...'
                  : 'Saving...'
                : editingId
                  ? lang === 'bn'
                    ? 'পরিবর্তন সেভ করুন'
                    : 'Save Changes'
                  : lang === 'bn'
                    ? 'প্রোমো কোড যোগ করুন'
                    : 'Add Promo Code'}
            </span>
          </button>
        </div>
      </form>

      {/* Active & Inactive Promo Codes List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs dark:bg-slate-900 dark:border-slate-700">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'আপনার প্রোমো কোড তালিকা' : 'Your Promo Codes'} ({coupons.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse dark:bg-slate-800" />
            ))}
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto dark:bg-indigo-950/40">
              <Tag className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'bn' ? 'কোনো প্রোমো কোড এখনো তৈরি করা হয়নি' : 'No promo codes yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'উপরে কোড লিখে আপনার প্রথম ডিসকাউন্ট কুপন তৈরি করুন।'
                : 'Create your first promo code above to reward shoppers at checkout.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {coupons.map((coupon) => {
              const isExpired = Boolean(
                coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()
              );
              const isRowBusy = busyId === coupon.id;

              return (
                <div
                  key={coupon.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors dark:hover:bg-slate-800/60"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-1 rounded-lg font-mono font-bold text-xs tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/70">
                        {coupon.code}
                      </span>
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {coupon.discount_type === 'fixed'
                          ? lang === 'bn'
                            ? 'Fixed ৳'
                            : 'Fixed ৳'
                          : lang === 'bn'
                            ? 'Percentage %'
                            : 'Percentage %'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-sm font-bold text-emerald-700 font-mono tabular-nums">
                        {coupon.discount_type === 'fixed'
                          ? `-${formatTaka(coupon.discount_value, lang)}`
                          : `-${coupon.discount_value}%`}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold${
                          coupon.active ? 'text-emerald-700' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {coupon.active
                          ? lang === 'bn'
                            ? 'সক্রিয় (Active)'
                            : 'Active'
                          : lang === 'bn'
                            ? 'নিষ্ক্রিয় (Inactive)'
                            : 'Inactive'}
                      </span>
                      {isExpired && (
                        <span className="text-xs font-semibold text-rose-600">
                          · {lang === 'bn' ? 'মেয়াদ শেষ' : 'Expired'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 text-xs text-slate-500 flex-wrap tabular-nums dark:text-slate-400">
                      <span>
                        {coupon.min_order && coupon.min_order > 0
                          ? lang === 'bn'
                            ? `সর্বনিম্ন অর্ডার: ${formatTaka(coupon.min_order, lang)}`
                            : `Min order: ${formatTaka(coupon.min_order, lang)}`
                          : lang === 'bn'
                            ? 'সর্বনিম্ন অর্ডার: নেই'
                            : 'Min order: None'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {coupon.expires_at
                          ? lang === 'bn'
                            ? `মেয়াদ: ${formatDateTime(coupon.expires_at, lang)}`
                            : `Expires: ${new Date(coupon.expires_at).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}`
                          : lang === 'bn'
                            ? 'মেয়াদ: সীমাহীন'
                            : 'No expiry'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn'
                          ? `ব্যবহার: ${coupon.usage_count ?? 0} বার`
                          : `Used: ${coupon.usage_count ?? 0}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={coupon.active}
                      aria-label={
                        coupon.active
                          ? `Deactivate ${coupon.code}`
                          : `Activate ${coupon.code}`
                      }
                      disabled={saving || isRowBusy}
                      onClick={() => void handleToggleCoupon(coupon)}
                      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                        coupon.active ? 'bg-emerald-600' : 'bg-slate-200 dark:bg-slate-700'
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
                      disabled={saving || isRowBusy}
                      onClick={() => startEdit(coupon)}
                      aria-label={`Edit ${coupon.code}`}
                      title={lang === 'bn' ? 'এডিট করুন' : 'Edit'}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50 dark:text-slate-400"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || isRowBusy}
                      onClick={() => void handleDeleteCoupon(coupon)}
                      aria-label={`Delete ${coupon.code}`}
                      title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
// 2. PRIVACY-SAFE CUSTOMERS DIRECTORY VIEW (Supabase `store_customers`)
// ============================================================================

interface CustomersViewProps {
  store: StoreRecord;
  lang: Language;
  orders: OrderRecord[];
  reviews: ReviewRecord[];
  onStoreUpdated: (updated: StoreRecord) => void;
  onMessagesDeleted?: (deletedIds: string[]) => void;
  onErrorToast?: (title: string, message: string) => void;
}

interface CustomerDirectoryEntry {
  customer: StoreCustomerRecord;
  matchedOrders: OrderRecord[];
  matchedReviews: ReviewRecord[];
  totalOrders: number;
  totalSpent: number;
}

function formatCustomerAddressEntry(entry: string | StoreCustomerAddress): {
  label: string;
  line: string;
} {
  if (typeof entry === 'string') {
    return { label: '', line: entry.trim() };
  }
  const line = [
    entry.address_detail || entry.address,
    entry.upazila,
    entry.district,
    entry.division,
  ]
    .filter(Boolean)
    .join(', ');
  return {
    label: entry.label || entry.name || '',
    line: line || entry.phone || '',
  };
}

export function CustomersView({
  store,
  lang,
  orders,
  reviews,
  onStoreUpdated,
  onMessagesDeleted,
  onErrorToast,
}: CustomersViewProps) {
  const [rawCustomers, setRawCustomers] = useState<StoreCustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { stepBack } = useBackNav();
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [blockingPhone, setBlockingPhone] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StoreCustomerRecord | null>(null);
  const [alsoDeleteMsgs, setAlsoDeleteMsgs] = useState(false);
  const [deletingCustomer, setDeletingCustomer] = useState(false);

  useBackLayer(Boolean(selectedCustomerId), () => setSelectedCustomerId(null));
  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null));

  const loadCustomers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setErrorMsg(null);
      try {
        const res = await fetchStoreCustomers(store.id);
        setRawCustomers(res.customers);
        setTableMissing(res.tableMissing);
      } catch (err) {
        setErrorMsg(formatSupabaseError(err, lang));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [store.id, lang]
  );

  useEffect(() => {
    void loadCustomers(false);
  }, [loadCustomers]);

  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );
  const blockedSet = useMemo(
    () => new Set((paymentConfig.blocked_phones || []).map((b) => normalizePhoneDigits(b.phone))),
    [paymentConfig.blocked_phones]
  );

  const entries = useMemo<CustomerDirectoryEntry[]>(() => {
    return rawCustomers.map((customer) => {
      const matchedOrders = orders
        .filter(
          (o) =>
            o.store_id === store.id &&
            (phonesMatch(o.sender_phone, customer.phone) ||
              phonesMatch(o.customer_phone, customer.phone))
        )
        .sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

      const totalSpent = matchedOrders
        .filter((o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded')
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

      const custNameLower = customer.full_name.trim().toLowerCase();
      const matchedReviews = reviews
        .filter((r) => {
          if (r.store_id !== store.id) return false;
          if (r.customer_id && customer.id && r.customer_id === customer.id) return true;
          if (r.customer_phone && customer.phone && phonesMatch(r.customer_phone, customer.phone)) {
            return true;
          }
          if (custNameLower && r.customer_name.trim().toLowerCase() === custNameLower) {
            return true;
          }
          return false;
        })
        .sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

      return {
        customer,
        matchedOrders,
        matchedReviews,
        totalOrders: matchedOrders.length,
        totalSpent,
      };
    });
  }, [rawCustomers, orders, reviews, store.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(q);
    if (!q) return entries;
    return entries.filter(({ customer }) => {
      if (customer.full_name.toLowerCase().includes(q)) return true;
      if (customer.phone.toLowerCase().includes(q)) return true;
      if (qDigits && normalizePhoneDigits(customer.phone).includes(qDigits)) return true;
      return false;
    });
  }, [entries, search]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.customer.id === selectedCustomerId) ?? null,
    [entries, selectedCustomerId]
  );

  const repeatCount = entries.filter((e) => e.totalOrders > 1).length;
  const totalCustomerSpend = entries.reduce((sum, e) => sum + e.totalSpent, 0);

  const handleQuickBlock = async (customer: StoreCustomerRecord) => {
    const digits = normalizePhoneDigits(customer.phone);
    if (!digits || blockedSet.has(digits) || blockingPhone) return;
    setBlockingPhone(digits);
    try {
      const nextBlocked: BlockedPhoneEntry[] = [
        {
          phone: customer.phone.trim(),
          reason:
            lang === 'bn'
              ? `${customer.full_name} — কাস্টমার তালিকা থেকে ব্লক`
              : `Blocked from Customers (${customer.full_name})`,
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

  const openDeleteCustomerDialog = (customer: StoreCustomerRecord) => {
    setAlsoDeleteMsgs(false);
    setDeleteTarget(customer);
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!deleteTarget || deletingCustomer) return;
    setDeletingCustomer(true);
    setErrorMsg(null);
    try {
      const res = await deleteStoreCustomer(store.id, deleteTarget, {
        deleteMessagesAndNotifications: alsoDeleteMsgs,
      });
      setRawCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (selectedCustomerId === deleteTarget.id) {
        setSelectedCustomerId(null);
      }
      if (res.deletedMessageIds.length > 0 && onMessagesDeleted) {
        onMessagesDeleted(res.deletedMessageIds);
      }
      setDeleteTarget(null);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'কাস্টমার মুছে ফেলা যায়নি' : 'Could Not Delete Customer',
        msg
      );
    } finally {
      setDeletingCustomer(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 dark:text-slate-100">
            <span className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <span>{lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers'}</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1 dark:text-slate-400">
            {lang === 'bn'
              ? 'আপনার দোকানে নিবন্ধিত সব কাস্টমার ও তাদের অর্ডার হিস্ট্রি (প্রাইভেসি-সুরক্ষিত)।'
              : 'Registered storefront customers ordered by newest first — click any customer to view safe profile details, orders, and reviews.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCustomers(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl active:scale-[0.96] transition-all cursor-pointer self-start sm:self-auto dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {/* Privacy Safeguard Note */}
      <div className="px-3.5 py-2.5 rounded-xl bg-slate-100/80 border border-slate-200 flex items-center gap-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 dark:text-teal-400" />
        <span>
          {lang === 'bn'
            ? 'কাস্টমারের পাসওয়ার্ড, OTP বা ভেরিফিকেশন কোড কখনোই সংগ্রহ বা প্রদর্শন করা হয় না।'
            : 'Privacy-safe directory: only essential contact, delivery, order, and review details are shown.'}
        </span>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="bg-cyan-50/70 border border-cyan-200 rounded-xl p-3 sm:p-4 dark:bg-cyan-950/40 dark:border-cyan-800/70">
          <p className="text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
            {lang === 'bn' ? 'মোট কাস্টমার' : 'Registered Customers'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 tabular-nums dark:text-slate-100">
            {entries.length}
          </p>
        </div>
        <div className="bg-violet-50/70 border border-violet-200 rounded-xl p-3 sm:p-4 dark:bg-violet-950/40 dark:border-violet-800/70">
          <p className="text-[11px] font-semibold text-violet-800 dark:text-violet-300">
            {lang === 'bn' ? 'রিপিট ক্রেতা' : 'Repeat Buyers'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 tabular-nums dark:text-slate-100">
            {repeatCount}
          </p>
        </div>
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 sm:p-4 dark:border-emerald-900/70">
          <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
            {lang === 'bn' ? 'মোট খরচ' : 'Total Spent'}
          </p>
          <p className="font-mono text-base sm:text-xl font-bold text-slate-900 mt-1 tabular-nums truncate dark:text-slate-100">
            {formatTaka(totalCustomerSpend, lang)}
          </p>
        </div>
      </div>

      {/* Search Bar (Name or Phone) */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            lang === 'bn' ? 'নাম বা ফোন নম্বর দিয়ে খুঁজুন...' : 'Search by customer name or phone...'
          }
          className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-600 dark:bg-slate-900 dark:border-slate-700"
        />
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Clean Line-by-Line Customer List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs dark:bg-slate-900 dark:border-slate-700">
        {loading ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-4 flex items-center justify-between gap-4 animate-pulse">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-36 bg-slate-200/80 rounded dark:bg-slate-700/80" />
                  <div className="h-3 w-48 bg-slate-100 rounded dark:bg-slate-800" />
                </div>
                <div className="h-4 w-20 bg-slate-200/80 rounded dark:bg-slate-700/80" />
              </div>
            ))}
          </div>
        ) : tableMissing || filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {search.trim()
                ? lang === 'bn'
                  ? 'খুঁজে পাওয়া যায়নি'
                  : 'No matching customers'
                : lang === 'bn'
                  ? 'এখনো কোনো নিবন্ধিত কাস্টমার নেই'
                  : 'No registered customers yet'}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto dark:text-slate-400">
              {search.trim()
                ? lang === 'bn'
                  ? 'অন্য নাম বা ফোন নম্বর দিয়ে চেষ্টা করুন।'
                  : 'Try searching with a different name or phone number.'
                : lang === 'bn'
                  ? 'ক্রেতারা আপনার স্টোরফ্রন্টে অ্যাকাউন্ট তৈরি করলে এখানে তালিকা দেখাবে।'
                  : 'When shoppers register on your storefront, their safe customer profiles appear here.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Column Header */}
            <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-400">
              <div className="col-span-4">{lang === 'bn' ? 'কাস্টমারের নাম' : 'Customer Name'}</div>
              <div className="col-span-3">{lang === 'bn' ? 'ফোন নম্বর' : 'Phone Number'}</div>
              <div className="col-span-1 text-right">{lang === 'bn' ? 'অর্ডার' : 'Orders'}</div>
              <div className="col-span-2 text-right">{lang === 'bn' ? 'মোট খরচ (৳)' : 'Total Spent'}</div>
              <div className="col-span-2 text-right">{lang === 'bn' ? 'যোগদান' : 'Joined Date'}</div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((entry) => {
                const { customer, totalOrders, totalSpent } = entry;
                const digits = normalizePhoneDigits(customer.phone);
                const isBlocked = digits ? blockedSet.has(digits) : false;

                return (
                  <div
                    key={customer.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedCustomerId(customer.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedCustomerId(customer.id);
                      }
                    }}
                    className="w-full text-left px-4 py-3.5 hover:bg-slate-50/90 active:bg-slate-100/70 transition-colors cursor-pointer"
                  >
                    {/* Desktop Line */}
                    <div className="hidden md:grid grid-cols-12 gap-3 items-center">
                      <div className="col-span-4 min-w-0 flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 truncate dark:text-slate-100">
                          {customer.full_name}
                        </span>
                        {isBlocked && (
                          <span className="text-[11px] font-semibold text-rose-600 shrink-0">
                            · {lang === 'bn' ? 'ব্লকড' : 'Blocked'}
                          </span>
                        )}
                      </div>
                      <div className="col-span-3 font-mono text-xs text-slate-700 tabular-nums truncate dark:text-slate-300">
                        {customer.phone || '—'}
                      </div>
                      <div className="col-span-1 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {totalOrders}
                      </div>
                      <div className="col-span-2 text-right font-mono text-sm font-bold text-emerald-700 tabular-nums">
                        {formatTaka(totalSpent, lang)}
                      </div>
                      <div className="col-span-2 text-right flex items-center justify-end gap-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span className="truncate">{formatDateTime(customer.created_at, lang)}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDeleteCustomerDialog(customer);
                          }}
                          title={lang === 'bn' ? 'কাস্টমার মুছুন' : 'Delete Customer'}
                          aria-label={lang === 'bn' ? 'কাস্টমার মুছুন' : 'Delete Customer'}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Mobile Line */}
                    <div className="md:hidden flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-slate-900 truncate dark:text-slate-100">
                            {customer.full_name}
                          </span>
                          {isBlocked && (
                            <span className="text-[11px] font-semibold text-rose-600">
                              · {lang === 'bn' ? 'ব্লকড' : 'Blocked'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap tabular-nums dark:text-slate-400">
                          <span className="font-mono text-teal-700 dark:text-teal-400">{customer.phone || '—'}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {totalOrders}{' '}
                            {lang === 'bn' ? 'টি অর্ডার' : totalOrders === 1 ? 'order' : 'orders'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-400">
                            {formatDateTime(customer.created_at, lang)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono font-bold text-sm text-emerald-700 tabular-nums">
                          {formatTaka(totalSpent, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDeleteCustomerDialog(customer);
                          }}
                          title={lang === 'bn' ? 'কাস্টমার মুছুন' : 'Delete Customer'}
                          aria-label={lang === 'bn' ? 'কাস্টমার মুছুন' : 'Delete Customer'}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Customer Details Modal / Drawer (Safe Details Only) */}
      {selectedEntry && (() => {
        const { customer, matchedOrders, matchedReviews, totalOrders, totalSpent } = selectedEntry;
        const digits = normalizePhoneDigits(customer.phone);
        const isBlocked = digits ? blockedSet.has(digits) : false;

        const addressItems: Array<{ label: string; line: string }> = [];
        for (const addr of customer.saved_addresses) {
          const formatted = formatCustomerAddressEntry(addr);
          if (formatted.line) addressItems.push(formatted);
        }
        if (
          customer.address &&
          !addressItems.some((a) => a.line.toLowerCase() === customer.address!.toLowerCase())
        ) {
          addressItems.push({ label: '', line: customer.address });
        }

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'bn' ? 'কাস্টমারের বিস্তারিত' : 'Customer Details'}
            onClick={() => setSelectedCustomerId(null)}
          >
            <div
              className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col dark:bg-slate-900 dark:border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0 dark:border-slate-700 dark:bg-slate-950">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!stepBack()) setSelectedCustomerId(null);
                    }}
                    aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                    className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700 dark:text-slate-300"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-slate-900 truncate dark:text-slate-100">
                      {customer.full_name}
                    </h2>
                    <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap tabular-nums mt-0.5 dark:text-slate-400">
                      <span>
                        {lang === 'bn' ? 'যোগদান:' : 'Joined'} {formatDateTime(customer.created_at, lang)}
                      </span>
                      {isBlocked && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-rose-600">
                            {lang === 'bn' ? 'ব্লকড নম্বর' : 'Blocked'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {customer.phone && !isBlocked && (
                    <button
                      type="button"
                      disabled={blockingPhone === digits}
                      onClick={() => handleQuickBlock(customer)}
                      className="min-h-[36px] px-3 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 dark:bg-rose-950/40 dark:border-rose-900/70"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'নম্বর ব্লক' : 'Block Phone'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openDeleteCustomerDialog(customer)}
                    title={lang === 'bn' ? 'কাস্টমার মুছুন' : 'Delete Customer'}
                    aria-label={lang === 'bn' ? 'কাস্টমার মুছুন' : 'Delete Customer'}
                    className="min-h-[36px] px-2.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer dark:bg-slate-900 dark:border-slate-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{lang === 'bn' ? 'মুছুন' : 'Delete'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerId(null)}
                    aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close details'}
                    className="w-9 h-9 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer dark:text-slate-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-6 overflow-y-auto">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 dark:bg-slate-950 dark:border-slate-700">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {lang === 'bn' ? 'মোট অর্ডার' : 'Total Orders'}
                    </p>
                    <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5 dark:text-slate-100">
                      {totalOrders}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 dark:border-emerald-900/70">
                    <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
                      {lang === 'bn' ? 'মোট খরচ (৳)' : 'Total Spent'}
                    </p>
                    <p className="font-mono text-xl font-bold text-emerald-800 tabular-nums mt-0.5 dark:text-emerald-200">
                      {formatTaka(totalSpent, lang)}
                    </p>
                  </div>
                </div>

                {/* Safe Essential Profile Information */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'প্রোফাইল ও যোগাযোগের তথ্য' : 'Profile & Contact Details'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl p-4 dark:bg-slate-800/40 dark:border-slate-700">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}</p>
                      <p className="font-semibold text-slate-900 mt-0.5 dark:text-slate-100">{customer.full_name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'ফোন নম্বর' : 'Phone Number'}</p>
                      {customer.phone ? (
                        <a
                          href={`tel:${customer.phone}`}
                          className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 hover:underline mt-0.5 dark:text-teal-400"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{customer.phone}</span>
                        </a>
                      ) : (
                        <p className="text-slate-500 mt-0.5 dark:text-slate-400">—</p>
                      )}
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'ইমেইল' : 'Email'}</p>
                      <p className="font-medium text-slate-800 mt-0.5 flex items-center gap-1.5 break-all dark:text-slate-200">
                        {customer.email ? (
                          <>
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{customer.email}</span>
                          </>
                        ) : (
                          '—'
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'জেলা' : 'District'}</p>
                      <p className="font-medium text-slate-800 mt-0.5 dark:text-slate-200">
                        {customer.district || '—'}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'যোগদানের তারিখ' : 'Joined Date'}
                      </p>
                      <p className="font-medium text-slate-800 tabular-nums mt-0.5 inline-flex items-center gap-1.5 dark:text-slate-200">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{formatDateTime(customer.created_at, lang)}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Delivery Addresses */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 dark:text-slate-100">
                    <MapPin className="w-4 h-4 text-rose-600" />
                    <span>
                      {lang === 'bn' ? 'সেভ করা ডেলিভারি ঠিকানা' : 'Delivery Addresses'} ({addressItems.length})
                    </span>
                  </h3>
                  {addressItems.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3.5 dark:text-slate-400 dark:bg-slate-950 dark:border-slate-700">
                      {lang === 'bn'
                        ? 'এখনো কোনো ডেলিভারি ঠিকানা সেভ করা হয়নি।'
                        : 'No saved delivery addresses yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden dark:divide-slate-800 dark:border-slate-700">
                      {addressItems.map((item, idx) => (
                        <div key={idx} className="p-3 bg-white text-xs sm:text-sm space-y-0.5 dark:bg-slate-900">
                          {item.label && (
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{item.label}</p>
                          )}
                          <p className="text-slate-800 leading-relaxed dark:text-slate-200">{item.line}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Order History */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 dark:text-slate-100">
                    <ShoppingBag className="w-4 h-4 text-indigo-600" />
                    <span>
                      {lang === 'bn' ? 'অর্ডার হিস্ট্রি' : 'Order History'} ({matchedOrders.length})
                    </span>
                  </h3>
                  {matchedOrders.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3.5 dark:text-slate-400 dark:bg-slate-950 dark:border-slate-700">
                      {lang === 'bn'
                        ? 'এই কাস্টমারের এখনো কোনো অর্ডার নেই।'
                        : 'No orders matched to this customer yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden dark:divide-slate-800 dark:border-slate-700">
                      {matchedOrders.map((ord) => {
                        const stMeta =
                          ORDER_STATUS_META[ord.status] ?? ORDER_STATUS_META.pending_12h;
                        const items = Array.isArray(ord.items) ? ord.items : [];
                        return (
                          <div key={ord.id} className="p-3.5 bg-white space-y-1.5 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                  #{ord.order_number || ord.order_code || ord.id.slice(0, 8)}
                                </span>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {lang === 'bn' ? stMeta.bn : stMeta.en}
                                </span>
                              </div>
                              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                                {formatTaka(ord.total_amount, lang)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 flex-wrap dark:text-slate-400">
                              <span className="truncate">
                                {items.length > 0
                                  ? items.map((it) => `${it.title} ×${it.quantity}`).join(', ')
                                  : ord.payment_method?.toUpperCase()}
                              </span>
                              <span className="tabular-nums shrink-0">
                                {formatDateTime(ord.created_at, lang)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Reviews Given */}
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 dark:text-slate-100">
                    <MessageSquare className="w-4 h-4 text-amber-600" />
                    <span>
                      {lang === 'bn' ? 'প্রদত্ত রিভিউ' : 'Reviews Given'} ({matchedReviews.length})
                    </span>
                  </h3>
                  {matchedReviews.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3.5 dark:text-slate-400 dark:bg-slate-950 dark:border-slate-700">
                      {lang === 'bn'
                        ? 'এই কাস্টমার এখনো কোনো রিভিউ দেননি।'
                        : 'No product reviews from this customer yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden dark:divide-slate-800 dark:border-slate-700">
                      {matchedReviews.map((rev) => {
                        const stars = Math.max(1, Math.min(5, Math.round(Number(rev.rating || 5))));
                        return (
                          <div key={rev.id} className="p-3.5 bg-white space-y-1.5 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <Star
                                    key={n}
                                    className={`w-3.5 h-3.5 ${
                                      n <= stars
                                        ? 'text-amber-500 fill-amber-500'
                                        : 'text-slate-200 fill-slate-200'
                                    }`}
                                  />
                                ))}
                                {rev.product_title && (
                                  <span className="ml-2 text-xs font-medium text-slate-600 truncate dark:text-slate-400">
                                    {rev.product_title}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                {formatDateTime(rev.created_at, lang)}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed dark:text-slate-300">
                              {rev.comment}
                            </p>
                            {rev.seller_reply && (
                              <p className="text-xs text-teal-800 bg-teal-50/70 rounded-lg p-2 dark:text-teal-300">
                                <span className="font-semibold">
                                  {lang === 'bn' ? 'আপনার উত্তর: ' : 'Your reply: '}
                                </span>
                                {rev.seller_reply}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {deleteTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => {
              if (!deletingCustomer) setDeleteTarget(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden dark:bg-slate-900 dark:border-slate-700"
            >
              <div className="p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 dark:bg-rose-950/40">
                    <Trash2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? 'কাস্টমার মুছে ফেলবেন?' : 'Delete Customer?'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 dark:text-slate-400">
                      {lang === 'bn'
                        ? `আপনি কি নিশ্চিতভাবে "${deleteTarget.full_name}" (${deleteTarget.phone || '—'}) কাস্টমার প্রোফাইলটি Supabase থেকে স্থায়ীভাবে মুছে ফেলতে চান?`
                        : `Permanently delete customer "${deleteTarget.full_name}" (${deleteTarget.phone || '—'}) from Supabase?`}
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none dark:bg-slate-950 dark:border-slate-700">
                  <input
                    type="checkbox"
                    checked={alsoDeleteMsgs}
                    onChange={(e) => setAlsoDeleteMsgs(e.target.checked)}
                    disabled={deletingCustomer}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer dark:border-slate-600"
                  />
                  <span className="text-xs font-medium text-slate-700 leading-relaxed dark:text-slate-300">
                    {lang === 'bn'
                      ? 'এই কাস্টমারের সব চ্যাট মেসেজ ও নোটিফিকেশনও স্থায়ীভাবে মুছে ফেলুন'
                      : "Also permanently delete this customer's chat messages & notifications"}
                  </span>
                </label>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 dark:bg-slate-950 dark:border-slate-700">
                <button
                  type="button"
                  disabled={deletingCustomer}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[40px] px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50 dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={deletingCustomer}
                  onClick={() => void handleConfirmDeleteCustomer()}
                  className="min-h-[40px] px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {deletingCustomer
                    ? lang === 'bn'
                      ? 'মুছে ফেলা হচ্ছে...'
                      : 'Deleting...'
                    : lang === 'bn'
                      ? 'স্থায়ীভাবে মুছুন'
                      : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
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
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 dark:text-slate-100">
          <span className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </span>
          <span>{lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fake Order Block List'}</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1 dark:text-slate-400">
          {lang === 'bn'
            ? 'ব্লক করা নম্বর থেকে কেউ আপনার দোকানে চেকআউট করতে চাইলে স্বয়ংক্রিয়ভাবে আটকে দেওয়া হবে।'
            : 'Stop prank or abusive buyers — blocked phone numbers are politely prevented from checking out.'}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Add Phone Form */}
      <form
        onSubmit={handleAddBlock}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs dark:bg-slate-900 dark:border-slate-700"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="block-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'ফোন নম্বর *' : 'Phone Number *'}
            </label>
            <input
              id="block-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01712-345678"
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500 dark:border-slate-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="block-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'কারণ (ঐচ্ছিক)' : 'Reason Note (Optional)'}
            </label>
            <input
              id="block-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: ডেলিভারি রিসিভ করেনি' : 'e.g., Refused COD parcel twice'}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500 dark:border-slate-700"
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
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs dark:bg-slate-900 dark:border-slate-700">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'ব্লক করা নম্বরসমূহ' : 'Blocked Phone Numbers'} ({blockedPhones.length})
          </h2>
        </div>
        {blockedPhones.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto dark:bg-emerald-950/40">
              <Check className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'bn' ? 'কোনো নম্বর ব্লক করা নেই' : 'No blocked numbers yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'সন্দেহজনক বা ফেক অর্ডারকারীর নম্বর এখানে যোগ করুন।'
                : 'Add suspicious or prank buyer phone numbers above anytime.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {blockedPhones.map((entry, idx) => (
              <div
                key={`${entry.phone}-${idx}`}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors dark:hover:bg-slate-800/60"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">{entry.phone}</p>
                  {entry.reason && <p className="text-xs text-slate-500 dark:text-slate-400">{entry.reason}</p>}
                  <p className="text-[11px] text-slate-400">
                    {formatDateTime(entry.blocked_at, lang)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleUnblock(entry.phone)}
                  className="min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer shrink-0 dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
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

export function buildDefaultStorePolicies(
  store: StoreRecord,
  lang: Language
): StorePoliciesConfig {
  const sf = getStorefrontSettings(store);
  const storeName = (
    store.name ||
    formatStoreSubdomain(store.subdomain, '') ||
    (lang === 'bn' ? 'আমাদের দোকান' : 'Store')
  ).trim();
  const whatsapp = (sf.whatsapp_number || store.whatsapp_number || '').trim();
  const email = (store.support_email || '').trim();
  const insideDhaka = Number(sf.delivery_inside_dhaka ?? 60);
  const outsideDhaka = Number(sf.delivery_outside_dhaka ?? 120);
  const insideTime = (store.delivery_time_inside || sf.delivery_time_inside || '').trim();
  const outsideTime = (store.delivery_time_outside || sf.delivery_time_outside || '').trim();

  const contactLineEn =
    [whatsapp ? `WhatsApp/Phone: ${whatsapp}` : '', email ? `Email: ${email}` : '']
      .filter(Boolean)
      .join(' | ') || `${storeName} customer support`;

  const contactLineBn =
    [whatsapp ? `হোয়াটসঅ্যাপ/ফোন: ${whatsapp}` : '', email ? `ইমেইল: ${email}` : '']
      .filter(Boolean)
      .join(' | ') || `${storeName}-এর কাস্টমার সাপোর্ট টিম`;

  if (lang === 'bn') {
    return {
      terms_conditions: `${storeName}-এ কেনাকাটা করার জন্য স্বাগতম। আমাদের স্টোর থেকে অর্ডার করার মাধ্যমে আপনি নিচের শর্তাবলীতে সম্মত হচ্ছেন:\n• পণ্যের দাম ও বিবরণ অর্ডার কনফার্মেশনের আগে স্পষ্টভাবে দেখানো হয়। স্টক থাকা সাপেক্ষে প্রতিটি অর্ডার প্রক্রিয়া করা হয়।\n• প্রতারণা ও ভুয়া অর্ডার এড়াতে সব নতুন অর্ডার ১২ ঘণ্টার রিভিউ উইন্ডোর মধ্যে যাচাই করে কনফার্ম করা হয়।\n• কোনো প্রশ্ন বা পরিবর্তনের প্রয়োজন হলে অনুগ্রহ করে যোগাযোগ করুন: ${contactLineBn}।`,
      privacy_policy: `${storeName} আপনার ব্যক্তিগত তথ্যের গোপনীয়তাকে সর্বোচ্চ গুরুত্ব দেয়:\n• অর্ডার নেওয়ার সময় সংগৃহীত আপনার নাম, ফোন নম্বর এবং ডেলিভারি ঠিকানা শুধুমাত্র অর্ডার প্রক্রিয়াকরণ, কুরিয়ার ডেলিভারি ও কাস্টমার সাপোর্টের জন্য ব্যবহার করা হয়।\n• আমরা কখনোই আপনার ফোন নম্বর বা ব্যক্তিগত তথ্য তৃতীয় পক্ষের কাছে বিক্রি বা শেয়ার করি না।\n• তথ্য আপডেট বা মুছতে চাইলে যোগাযোগ করুন: ${contactLineBn}।`,
      return_policy_enabled: false,
      custom_return_policy: '',
      custom_refund_policy: '',
      return_refund_policy: '',
      shipping_delivery_policy: `${storeName} সারা বাংলাদেশে নির্ভরযোগ্য কুরিয়ারের মাধ্যমে হোম ডেলিভারি প্রদান করে:\n• ঢাকার ভেতরে ডেলিভারি চার্জ: ৳${insideDhaka}${insideTime ? ` (${insideTime})` : ''}।\n• ঢাকার বাইরে ডেলিভারি চার্জ: ৳${outsideDhaka}${outsideTime ? ` (${outsideTime})` : ''}।\n• ক্যাশ অন ডেলিভারি (COD) এবং ভেরিফাইড অ্যাডভান্স পেমেন্ট উভয় সুবিধাই রয়েছে। ডেলিভারি আপডেটের জন্য যোগাযোগ করুন: ${contactLineBn}।`,
    };
  }

  return {
    terms_conditions: `Welcome to ${storeName}. By placing an order through our storefront, you agree to the following terms:\n• All product prices, specifications, and applicable delivery charges are displayed transparently prior to checkout.\n• Orders are subject to stock availability and enter a 12-hour confirmation review before dispatch to prevent unauthorized orders.\n• For order modifications or inquiries, please contact ${contactLineEn}.`,
    privacy_policy: `${storeName} respects and safeguards your personal information:\n• Your name, phone number, email, and delivery address are collected strictly to process orders, coordinate courier delivery, and provide customer support.\n• We never sell, rent, or disclose your personal details to unauthorized third parties.\n• To update or request removal of your order contact information, reach us at ${contactLineEn}.`,
    return_policy_enabled: false,
    custom_return_policy: '',
    custom_refund_policy: '',
    return_refund_policy: '',
    shipping_delivery_policy: `${storeName} delivers across Bangladesh via trusted courier partners:\n• Inside Dhaka delivery charge: ৳${insideDhaka}${insideTime ? ` (${insideTime})` : ''}.\n• Outside Dhaka delivery charge: ৳${outsideDhaka}${outsideTime ? ` (${outsideTime})` : ''}.\n• Cash on Delivery (COD) and verified advance payments are supported. For tracking help, reach us via ${contactLineEn}.`,
  };
}

interface MarketingPoliciesViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
  onErrorToast?: (title: string, message: string) => void;
}

export function MarketingPoliciesView({
  store,
  lang,
  onStoreUpdated,
  onErrorToast,
}: MarketingPoliciesViewProps) {
  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );

  const defaultPolicies = useMemo(
    () => buildDefaultStorePolicies(store, lang),
    [store, lang]
  );

  const [form, setForm] = useState<StoreMarketingConfig>(() => ({
    ...DEFAULT_MARKETING_CONFIG,
    ...(paymentConfig.marketing || {}),
    fb_pixel_id: store.store_pixel_id ?? paymentConfig.marketing?.fb_pixel_id ?? '',
    tiktok_pixel_id: store.tiktok_pixel_id ?? paymentConfig.marketing?.tiktok_pixel_id ?? '',
    ga4_measurement_id:
      store.ga4_measurement_id ??
      paymentConfig.marketing?.ga4_measurement_id ??
      paymentConfig.marketing?.google_tag_id ??
      '',
    gtm_container_id: store.gtm_container_id ?? paymentConfig.marketing?.gtm_container_id ?? '',
    custom_pixel_code: store.custom_pixel_code ?? paymentConfig.marketing?.custom_pixel_code ?? '',
  }));

  const [returnPolicyEnabled, setReturnPolicyEnabled] = useState<boolean>(() =>
    Boolean(
      store.return_policy_enabled ??
        store.store_policies?.return_policy_enabled ??
        paymentConfig.store_policies?.return_policy_enabled ??
        false
    )
  );

  const [customReturnPolicy, setCustomReturnPolicy] = useState<string>(() =>
    String(
      store.custom_return_policy ??
        store.store_policies?.custom_return_policy ??
        paymentConfig.store_policies?.custom_return_policy ??
        ''
    )
  );

  const [customRefundPolicy, setCustomRefundPolicy] = useState<string>(() =>
    String(
      store.custom_refund_policy ??
        store.store_policies?.custom_refund_policy ??
        paymentConfig.store_policies?.custom_refund_policy ??
        ''
    )
  );

  const [policies, setPolicies] = useState<{
    terms_conditions: string;
    privacy_policy: string;
    shipping_delivery_policy: string;
  }>(() => {
    const existing = store.store_policies || paymentConfig.store_policies || {};
    return {
      terms_conditions: existing.terms_conditions?.trim() || defaultPolicies.terms_conditions,
      privacy_policy: existing.privacy_policy?.trim() || defaultPolicies.privacy_policy,
      shipping_delivery_policy:
        existing.shipping_delivery_policy?.trim() ||
        defaultPolicies.shipping_delivery_policy ||
        '',
    };
  });

  const [saving, setSaving] = useState(false);
  const [togglingPolicy, setTogglingPolicy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleToggleReturnPolicy = async () => {
    if (togglingPolicy || saving) return;
    const nextEnabled = !returnPolicyEnabled;
    setReturnPolicyEnabled(nextEnabled);
    setTogglingPolicy(true);
    setErrorMsg(null);
    setSavedMsg(null);

    const cleanCustomReturn = customReturnPolicy.trim();
    const cleanCustomRefund = customRefundPolicy.trim();
    const combinedReturnSummary = [cleanCustomReturn, cleanCustomRefund]
      .filter(Boolean)
      .join('\n\n');

    const cleanedPolicies: StorePoliciesConfig = {
      terms_conditions: policies.terms_conditions.trim() || defaultPolicies.terms_conditions,
      privacy_policy: policies.privacy_policy.trim() || defaultPolicies.privacy_policy,
      shipping_delivery_policy:
        policies.shipping_delivery_policy.trim() ||
        defaultPolicies.shipping_delivery_policy ||
        '',
      return_policy_enabled: nextEnabled,
      custom_return_policy: cleanCustomReturn,
      custom_refund_policy: cleanCustomRefund,
      return_refund_policy: nextEnabled ? combinedReturnSummary : '',
    };

    try {
      const updated = await updateSellerStore(store.id, {
        return_policy_enabled: nextEnabled,
        custom_return_policy: cleanCustomReturn,
        custom_refund_policy: cleanCustomRefund,
        store_policies: cleanedPolicies,
        payment_config: {
          ...paymentConfig,
          store_policies: cleanedPolicies,
          marketing: {
            ...paymentConfig.marketing,
            return_policy: nextEnabled ? combinedReturnSummary : '',
          },
        },
      });
      onStoreUpdated(updated);
      setSavedMsg(
        nextEnabled
          ? lang === 'bn'
            ? 'রিটার্ন ও রিফান্ড সিস্টেম চালু করা হয়েছে।'
            : 'Return & Refund feature enabled across Orders & Storefront.'
          : lang === 'bn'
            ? 'রিটার্ন ও রিফান্ড সিস্টেম বন্ধ করা হয়েছে।'
            : 'Return & Refund feature hidden across Orders & Storefront.'
      );
    } catch (err) {
      setReturnPolicyEnabled(!nextEnabled);
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'পলিসি টগল আপডেট ব্যর্থ' : 'Could Not Update Policy Toggle',
        msg
      );
    } finally {
      setTogglingPolicy(false);
    }
  };

  const handleResetDefaultPolicies = () => {
    const freshDefaults = buildDefaultStorePolicies(store, lang);
    setPolicies({
      terms_conditions: freshDefaults.terms_conditions,
      privacy_policy: freshDefaults.privacy_policy,
      shipping_delivery_policy: freshDefaults.shipping_delivery_policy || '',
    });
    setSavedMsg(
      lang === 'bn'
        ? 'আপনার দোকানের নাম ও তথ্য অনুযায়ী Terms, Privacy ও Shipping পলিসি তৈরি হয়েছে। সেভ বাটনে ক্লিক করুন।'
        : 'Terms, Privacy, and Shipping policies regenerated using your store name and details. Click Save to publish.'
    );
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);

    const cleanCustomReturn = customReturnPolicy.trim();
    const cleanCustomRefund = customRefundPolicy.trim();
    const combinedReturnSummary = [cleanCustomReturn, cleanCustomRefund]
      .filter(Boolean)
      .join('\n\n');

    const cleanedPolicies: StorePoliciesConfig = {
      terms_conditions: policies.terms_conditions.trim() || defaultPolicies.terms_conditions,
      privacy_policy: policies.privacy_policy.trim() || defaultPolicies.privacy_policy,
      shipping_delivery_policy:
        policies.shipping_delivery_policy.trim() ||
        defaultPolicies.shipping_delivery_policy ||
        '',
      return_policy_enabled: returnPolicyEnabled,
      custom_return_policy: cleanCustomReturn,
      custom_refund_policy: cleanCustomRefund,
      return_refund_policy: returnPolicyEnabled ? combinedReturnSummary : '',
    };

    const cleanMetaPixel = form.fb_pixel_id.replace(/\D/g, '').trim();
    const cleanTiktok = (form.tiktok_pixel_id || '').trim();
    const cleanGa4 = (form.ga4_measurement_id || form.google_tag_id || '').trim();
    const cleanGtm = (form.gtm_container_id || '').trim();
    const cleanCustomScript = (form.custom_pixel_code || '').trim();

    try {
      const updated = await updateSellerStore(store.id, {
        store_pixel_id: cleanMetaPixel || null,
        tiktok_pixel_id: cleanTiktok || null,
        ga4_measurement_id: cleanGa4 || null,
        gtm_container_id: cleanGtm || null,
        custom_pixel_code: cleanCustomScript || null,
        return_policy_enabled: returnPolicyEnabled,
        custom_return_policy: cleanCustomReturn,
        custom_refund_policy: cleanCustomRefund,
        store_policies: cleanedPolicies,
        payment_config: {
          ...paymentConfig,
          store_policies: cleanedPolicies,
          marketing: {
            ...paymentConfig.marketing,
            fb_pixel_id: cleanMetaPixel,
            tiktok_pixel_id: cleanTiktok,
            ga4_measurement_id: cleanGa4,
            google_tag_id: cleanGa4,
            gtm_container_id: cleanGtm,
            custom_pixel_code: cleanCustomScript,
            facebook_url: form.facebook_url.trim(),
            instagram_url: form.instagram_url.trim(),
            youtube_url: form.youtube_url.trim(),
            return_policy: returnPolicyEnabled ? combinedReturnSummary : '',
          },
        },
      });
      setPolicies({
        terms_conditions: cleanedPolicies.terms_conditions,
        privacy_policy: cleanedPolicies.privacy_policy,
        shipping_delivery_policy: cleanedPolicies.shipping_delivery_policy || '',
      });
      onStoreUpdated(updated);
      setSavedMsg(
        lang === 'bn'
          ? 'মার্কেটিং ও সব স্টোর পলিসি সেভ হয়েছে!'
          : 'Marketing & Store Policies saved!'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'সেটিংস সেভ করা যায়নি' : 'Could Not Save Settings',
        msg
      );
    } finally {
      setSaving(false);
    }
  };

  const policyFields: Array<{
    key: 'terms_conditions' | 'privacy_policy' | 'shipping_delivery_policy';
    id: string;
    labelEn: string;
    labelBn: string;
    hintEn: string;
    hintBn: string;
  }> = [
    {
      key: 'terms_conditions',
      id: 'policy-terms',
      labelEn: 'Terms & Conditions',
      labelBn: 'শর্তাবলী (Terms & Conditions)',
      hintEn: 'Universal purchase, pricing, and order confirmation terms using your store name.',
      hintBn: 'আপনার দোকানের নাম অনুযায়ী অর্ডার, মূল্য ও কনফার্মেশন সংক্রান্ত নিয়মাবলী।',
    },
    {
      key: 'privacy_policy',
      id: 'policy-privacy',
      labelEn: 'Privacy Policy',
      labelBn: 'প্রাইভেসি পলিসি (Privacy Policy)',
      hintEn: 'Explains how customer names, phone numbers, and delivery addresses are protected.',
      hintBn: 'ক্রেতার নাম, ফোন নম্বর ও ডেলিভারি ঠিকানা কীভাবে সুরক্ষিত রাখা হয়।',
    },
    {
      key: 'shipping_delivery_policy',
      id: 'policy-shipping',
      labelEn: 'Shipping & Delivery Policy',
      labelBn: 'শিপিং ও ডেলিভারি পলিসি',
      hintEn: 'Uses your store name, delivery charges, and custom delivery timeframes if set.',
      hintBn: 'আপনার দোকানের নাম, ডেলিভারি চার্জ ও কাস্টম ডেলিভারি সময়সীমা যুক্ত থাকে।',
    },
  ];

  const activeStoreName =
    (store.name || formatStoreSubdomain(store.subdomain, '') || 'Store').trim();

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 dark:text-slate-100">
          <span className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
            <Megaphone className="w-5 h-5" />
          </span>
          <span>{lang === 'bn' ? 'মার্কেটিং ও স্টোর পলিসি' : 'Marketing & Store Policies'}</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1 dark:text-slate-400">
          {lang === 'bn'
            ? `${activeStoreName}-এর ফেসবুক পিক্সেল, সোশ্যাল লিংক, কাস্টম রিটার্ন/রিফান্ড নিয়ম এবং আইনি পলিসি পরিচালনা করুন।`
            : `Manage ad pixels, social links, custom return/refund rules, and storefront policies for ${activeStoreName}.`}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Multi-Platform Tracking Pixels */}
      <MarketingPixelsCard
        value={{
          fb_pixel_id: form.fb_pixel_id || '',
          tiktok_pixel_id: form.tiktok_pixel_id || '',
          ga4_measurement_id: form.ga4_measurement_id || form.google_tag_id || '',
          gtm_container_id: form.gtm_container_id || '',
          custom_pixel_code: form.custom_pixel_code || '',
        }}
        onChange={(pixels) =>
          setForm((f) => ({
            ...f,
            fb_pixel_id: pixels.fb_pixel_id,
            tiktok_pixel_id: pixels.tiktok_pixel_id,
            ga4_measurement_id: pixels.ga4_measurement_id,
            google_tag_id: pixels.ga4_measurement_id,
            gtm_container_id: pixels.gtm_container_id,
            custom_pixel_code: pixels.custom_pixel_code,
          }))
        }
        lang={lang}
        idPrefix="mkt-pixel"
        title={lang === 'bn' ? 'মার্কেটিং পিক্সেল ও ট্র্যাকিং' : 'Marketing Pixels & Tracking'}
        subtitle={
          lang === 'bn'
            ? 'Facebook, TikTok, GA4, Google Tag Manager অথবা কাস্টম স্ক্রিপ্ট সেট করুন।'
            : 'Connect Meta/Facebook, TikTok, GA4, Google Tag Manager, or custom tracking scripts.'
        }
      />

      {/* Social Media Links */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-teal-600" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'সোশ্যাল মিডিয়া লিংক (ফুটারে দেখাবে)' : 'Social Links (Shown on Storefront Footer)'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="mkt-fb" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Facebook Page URL
            </label>
            <input
              id="mkt-fb"
              type="url"
              value={form.facebook_url}
              onChange={(e) => setForm((f) => ({ ...f, facebook_url: e.target.value }))}
              placeholder="https://facebook.com/yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="mkt-ig" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Instagram URL
            </label>
            <input
              id="mkt-ig"
              type="url"
              value={form.instagram_url}
              onChange={(e) => setForm((f) => ({ ...f, instagram_url: e.target.value }))}
              placeholder="https://instagram.com/yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 dark:border-slate-700"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="mkt-yt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              YouTube Channel URL
            </label>
            <input
              id="mkt-yt"
              type="url"
              value={form.youtube_url}
              onChange={(e) => setForm((f) => ({ ...f, youtube_url: e.target.value }))}
              placeholder="https://youtube.com/@yourshop"
              className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 dark:border-slate-700"
            />
          </div>
        </div>
      </div>

      {/* Custom Return & Refund Policies (Seller-Controlled Toggle + Conditional Custom Inputs) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
        <div
          className={`flex items-start justify-between gap-4 ${
            returnPolicyEnabled ? 'pb-3 border-b border-slate-100 dark:border-slate-800' : ''
          }`}
        >
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'স্টোরফ্রন্ট ও অর্ডারে রিটার্ন ও রিফান্ড চালু করুন'
                : 'Enable Return & Refund Policy'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'চালু করলে অর্ডার প্যানেল ও স্টোরফ্রন্টে রিটার্ন/রিফান্ড অপশন ও আপনার নিয়মাবলী দেখাবে। বন্ধ রাখলে সব রিটার্ন অপশন লুকানো থাকবে।'
                : 'Toggle ON to enable Return & Refund tabs across Orders & Storefront. Turn OFF to keep your shop clean without return/refund options.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={returnPolicyEnabled}
            disabled={togglingPolicy || saving}
            aria-label={
              lang === 'bn'
                ? 'রিটার্ন ও রিফান্ড পলিসি চালু বা বন্ধ করুন'
                : 'Enable Return & Refund Policy'
            }
            onClick={() => void handleToggleReturnPolicy()}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-60${
              returnPolicyEnabled ? 'bg-violet-600' : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                returnPolicyEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {returnPolicyEnabled && (
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="policy-custom-return" className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'কাস্টম রিটার্ন পলিসি (Custom Return Policy)' : 'Custom Return Policy'}
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'কোন ক্ষেত্রে এবং কত দিনের মধ্যে পণ্য রিটার্ন করা যাবে — আপনার নিজের ভাষায় লিখুন।'
                  : 'Write your store’s own return conditions, eligibility, and inspection instructions.'}
              </p>
              <textarea
                id="policy-custom-return"
                rows={3}
                value={customReturnPolicy}
                onChange={(e) => setCustomReturnPolicy(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? `উদাহরণ: ${activeStoreName}-এর নিজস্ব রিটার্ন নিয়মাবলী এখানে লিখুন...`
                    : `Write ${activeStoreName}'s custom return rules here...`
                }
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 leading-relaxed dark:border-slate-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="policy-custom-refund" className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'কাস্টম রিফান্ড পলিসি (Custom Refund Policy)' : 'Custom Refund Policy'}
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'টাকা ফেরত দেওয়ার মাধ্যম ও নিয়মাবলী আপনার দোকান অনুযায়ী লিখুন।'
                  : 'Write your store’s own refund process, payment channels, and conditions.'}
              </p>
              <textarea
                id="policy-custom-refund"
                rows={3}
                value={customRefundPolicy}
                onChange={(e) => setCustomRefundPolicy(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? `উদাহরণ: ${activeStoreName}-এর নিজস্ব রিফান্ড নিয়মাবলী এখানে লিখুন...`
                    : `Write ${activeStoreName}'s custom refund rules here...`
                }
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 leading-relaxed dark:border-slate-700"
              />
            </div>
          </div>
        )}
      </div>

      {/* Universal Terms, Privacy & Shipping Policies */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-5 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 dark:bg-teal-950/40 dark:text-teal-400">
              <FileText className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn'
                  ? `স্টোরের আইনি পলিসি (${activeStoreName})`
                  : `Storefront Legal Policies (${activeStoreName})`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                {lang === 'bn'
                  ? `${activeStoreName}-এর নাম, যোগাযোগ ও ডেলিভারি চার্জ অনুযায়ী তৈরি — প্রয়োজনে এডিট করুন।`
                  : `Dynamically populated with ${activeStoreName}'s name, contact details, and delivery settings.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDefaultPolicies}
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors shrink-0 cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {lang === 'bn' ? 'ডিফল্ট পলিসিতে রিসেট করুন' : 'Reset Terms & Privacy'}
            </span>
          </button>
        </div>

        <div className="space-y-4">
          {policyFields.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <div>
                <label htmlFor={field.id} className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? field.labelBn : field.labelEn}
                </label>
                <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                  {lang === 'bn' ? field.hintBn : field.hintEn}
                </p>
              </div>
              <textarea
                id={field.id}
                rows={4}
                value={policies[field.key]}
                onChange={(e) => {
                  const val = e.target.value;
                  setPolicies((p) => ({ ...p, [field.key]: val }));
                }}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-violet-500 leading-relaxed dark:border-slate-700"
              />
            </div>
          ))}
        </div>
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
