import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { formatDateTime, formatTaka, PLAN_META } from '../lib/i18n';
import {
  formatSupabaseError,
  submitSubscriptionRequest,
} from '../lib/supabase';
import {
  Language,
  PlatformSettingsRecord,
  StoreRecord,
  SubscriptionPlanRecord,
  SubscriptionRequestRecord,
} from '../types/vexiso';
import { WhiteSelectSheet } from './WhiteSelectSheet';

interface SubscriptionModalProps {
  open: boolean;
  store: StoreRecord;
  lang: Language;
  platformSettings: PlatformSettingsRecord | null;
  plans: SubscriptionPlanRecord[];
  requests: SubscriptionRequestRecord[];
  onClose: () => void;
  onRequestSubmitted: (created: SubscriptionRequestRecord) => void;
}

export function getStoreSubscriptionSummary(
  store: StoreRecord,
  lang: Language
): {
  planName: string;
  expiresAtIso: string | null;
  daysLeft: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
} {
  const planMeta = PLAN_META[store.plan || 'starter'] ?? PLAN_META.starter;
  const planName =
    (store.plan_name && store.plan_name.trim()) ||
    (lang === 'bn' ? planMeta.bn : planMeta.en);
  const expiresAtIso = store.subscription_expires_at || store.trial_ends_at || null;
  if (!expiresAtIso) {
    return {
      planName,
      expiresAtIso: null,
      daysLeft: null,
      isExpired: false,
      isExpiringSoon: false,
    };
  }
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  const daysLeft = Number.isFinite(diffMs)
    ? Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
    : null;
  return {
    planName,
    expiresAtIso,
    daysLeft,
    isExpired: daysLeft !== null && diffMs <= 0,
    isExpiringSoon: daysLeft !== null && daysLeft <= 5,
  };
}

export function SubscriptionModal({
  open,
  store,
  lang,
  platformSettings,
  plans,
  requests,
  onClose,
  onRequestSubmitted,
}: SubscriptionModalProps) {
  useBackLayer(open, onClose);

  const summary = useMemo(() => getStoreSubscriptionSummary(store, lang), [store, lang]);

  const effectivePlans = useMemo<SubscriptionPlanRecord[]>(() => {
    if (plans.length > 0) return plans;
    return [
      {
        id: 'starter',
        name: lang === 'bn' ? 'স্টার্টার প্ল্যান (মাসিক)' : 'Starter Plan (Monthly)',
        code: 'starter',
        price: 499,
        duration_days: 30,
        description:
          lang === 'bn'
            ? 'নতুন অনলাইন দোকানের জন্য সম্পূর্ণ স্টোর ও অর্ডার ম্যানেজমেন্ট'
            : 'Complete storefront, orders & product management for growing shops',
        features: [],
        is_active: true,
      },
      {
        id: 'business',
        name: lang === 'bn' ? 'বিজনেস প্ল্যান (মাসিক)' : 'Business Plan (Monthly)',
        code: 'business',
        price: 999,
        duration_days: 30,
        description:
          lang === 'bn'
            ? 'প্রিমিয়াম থিম, কাস্টম ডোমেইন এবং আনলিমিটেড প্রোডাক্ট'
            : 'Premium themes, custom domain & advanced growth tools',
        features: [],
        is_active: true,
      },
      {
        id: 'pro',
        name: lang === 'bn' ? 'প্রো প্ল্যান (মাসিক)' : 'Pro Plan (Monthly)',
        code: 'pro',
        price: 1999,
        duration_days: 30,
        description:
          lang === 'bn'
            ? 'হাই-ভলিউম ব্র্যান্ডের জন্য প্রাইওরিটি সাপোর্ট ও সব ফিচার'
            : 'All pro features, courier integrations & priority support',
        features: [],
        is_active: true,
      },
    ];
  }, [plans, lang]);

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!selectedPlanId || !effectivePlans.some((p) => p.id === selectedPlanId)) {
      const preferred =
        effectivePlans.find(
          (p) =>
            p.code?.toLowerCase() === (store.plan || '').toLowerCase() ||
            p.name.toLowerCase() === (store.plan_name || '').toLowerCase()
        ) || effectivePlans[0];
      if (preferred) setSelectedPlanId(preferred.id);
    }
  }, [open, effectivePlans, selectedPlanId, store.plan, store.plan_name]);

  const selectedPlan = useMemo(
    () => effectivePlans.find((p) => p.id === selectedPlanId) || effectivePlans[0] || null,
    [effectivePlans, selectedPlanId]
  );

  const founderAccounts = useMemo(() => {
    const accounts: Array<{ key: string; label: string; number: string; accent: string }> = [];
    if (platformSettings?.bkash_number) {
      accounts.push({
        key: 'bKash',
        label: 'bKash',
        number: platformSettings.bkash_number,
        accent: 'border-pink-200 bg-pink-50/70 text-pink-900',
      });
    }
    if (platformSettings?.nagad_number) {
      accounts.push({
        key: 'Nagad',
        label: 'Nagad',
        number: platformSettings.nagad_number,
        accent: 'border-orange-200 bg-orange-50/70 text-orange-900',
      });
    }
    if (platformSettings?.rocket_number) {
      accounts.push({
        key: 'Rocket',
        label: 'Rocket',
        number: platformSettings.rocket_number,
        accent: 'border-purple-200 bg-purple-50/70 text-purple-900',
      });
    }
    return accounts;
  }, [platformSettings]);

  useEffect(() => {
    if (founderAccounts.length > 0 && !founderAccounts.some((a) => a.key === paymentMethod)) {
      setPaymentMethod(founderAccounts[0].key);
    }
  }, [founderAccounts, paymentMethod]);

  const handleCopyNumber = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const inp = document.createElement('input');
      inp.value = value;
      document.body.appendChild(inp);
      inp.select();
      document.execCommand('copy');
      document.body.removeChild(inp);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || submitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanSender = senderNumber.replace(/[^\d+]/g, '').trim();
    const cleanTrx = trxId.trim().toUpperCase();

    if (cleanSender.length < 11) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক ১১-সংখ্যার সেন্ডার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।'
          : 'Please enter a valid 11-digit Sender Number (e.g., 017XXXXXXXX).'
      );
      return;
    }

    if (cleanTrx.length < 4) {
      setErrorMsg(
        lang === 'bn'
          ? 'পেমেন্টের সঠিক Transaction ID (TrxID) লিখুন।'
          : 'Please enter a valid Transaction ID (TrxID).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitSubscriptionRequest({
        storeId: store.id,
        storeName: store.name,
        ownerId: store.owner_id || store.user_id || null,
        planId: plans.length > 0 ? selectedPlan.id : null,
        planName: selectedPlan.name,
        amount: selectedPlan.price,
        paymentMethod,
        senderNumber: cleanSender,
        trxId: cleanTrx,
      });

      onRequestSubmitted(created);
      setSenderNumber('');
      setTrxId('');
      setSuccessMsg(
        lang === 'bn'
          ? 'আপনার সাবস্ক্রিপশন রিকোয়েস্ট জমা হয়েছে! ভেরিফিকেশনের পর প্ল্যান চালু হবে।'
          : 'Your renewal request has been submitted! Your plan will be activated once verified.'
      );
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle (Mobile) */}
        <div className="pt-2.5 pb-1 flex justify-center bg-white sm:hidden shrink-0">
          <span className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">{store.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-slate-50/60 pb-safe">
          {/* Current Plan Status Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500">
                  {lang === 'bn' ? 'বর্তমান প্ল্যান' : 'Current Active Plan'}
                </p>
                <p className="font-display text-lg font-bold text-slate-900 truncate">
                  {summary.planName}
                </p>
              </div>
              {summary.daysLeft !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
                    summary.isExpired
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : summary.isExpiringSoon
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {summary.isExpired
                      ? lang === 'bn'
                        ? 'মেয়াদ শেষ'
                        : 'Expired'
                      : lang === 'bn'
                        ? `${summary.daysLeft} দিন বাকি`
                        : `${summary.daysLeft}d left`}
                  </span>
                </div>
              )}
            </div>

            {summary.expiresAtIso && (
              <p className="text-xs text-slate-500 tabular-nums">
                {lang === 'bn' ? 'মেয়াদ উত্তীর্ণ হবে:' : 'Valid until:'}{' '}
                <span className="font-semibold text-slate-700">
                  {formatDateTime(summary.expiresAtIso, lang)}
                </span>
              </p>
            )}
          </div>

          {/* Renew / Upgrade Plan Form */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-700 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'bn' ? 'প্ল্যান রিনিউ / আপগ্রেড করুন' : 'Renew / Upgrade Plan'}
              </h3>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Plan Selector via WhiteSelectSheet */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                {lang === 'bn' ? 'প্ল্যান নির্বাচন করুন' : 'Select Plan'}
              </label>
              <WhiteSelectSheet
                lang={lang}
                title={lang === 'bn' ? 'সাবস্ক্রিপশন প্ল্যান বাছাই করুন' : 'Choose Subscription Plan'}
                subtitle={
                  lang === 'bn'
                    ? 'আপনার দোকানের জন্য উপযুক্ত প্যাকেজ বেছে নিন'
                    : 'Pick the package that fits your store'
                }
                value={selectedPlan?.id || ''}
                options={effectivePlans.map((plan) => ({
                  value: plan.id,
                  label: plan.name,
                  description: plan.description || undefined,
                  meta: `${formatTaka(plan.price, lang)} / ${plan.duration_days}${lang === 'bn' ? ' দিন' : 'd'}`,
                }))}
                onChange={(val) => {
                  setSelectedPlanId(val);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                buttonClassName="min-h-[46px] px-3.5 text-sm font-semibold rounded-xl"
              />
            </div>

            {/* Selected Plan Summary & Features */}
            {selectedPlan && (
              <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-950">{selectedPlan.name}</span>
                  <span className="font-mono text-sm font-extrabold text-teal-800 tabular-nums">
                    {formatTaka(selectedPlan.price, lang)}{' '}
                    <span className="text-[11px] font-medium text-teal-700">
                      / {selectedPlan.duration_days} {lang === 'bn' ? 'দিন' : 'days'}
                    </span>
                  </span>
                </div>
                {selectedPlan.description && (
                  <p className="text-xs text-teal-900/80 leading-relaxed">
                    {selectedPlan.description}
                  </p>
                )}
                {selectedPlan.features.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {selectedPlan.features.map((feat, idx) => (
                      <li key={idx} className="text-xs text-teal-900 flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Founder bKash / Nagad / Rocket Numbers with 1-Tap Copy */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                {lang === 'bn'
                  ? 'নিচের নম্বরে সেন্ড মানি / পেমেন্ট করুন (কপি করতে ট্যাপ করুন):'
                  : 'Send Money / Pay to any official number below (1-tap copy):'}
              </p>

              {founderAccounts.length === 0 ? (
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs">
                  {lang === 'bn'
                    ? 'পেমেন্ট নম্বর এখনো কনফিগার করা হয়নি। এডমিনের সাথে যোগাযোগ করুন।'
                    : 'Official payment numbers have not been configured yet. Please contact support.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {founderAccounts.map((acc) => {
                    const isCopied = copiedKey === acc.key;
                    return (
                      <div
                        key={acc.key}
                        className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${acc.accent}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                            {acc.label}
                          </p>
                          <p className="font-mono text-sm font-bold tabular-nums">{acc.number}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyNumber(acc.key, acc.number)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-white border border-slate-200/80 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.96] transition-all cursor-pointer shrink-0"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700">
                                {lang === 'bn' ? 'কপি হয়েছে' : 'Copied'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {platformSettings?.payment_instructions && (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {platformSettings.payment_instructions}
                </p>
              )}
            </div>

            {/* Payment Method via WhiteSelectSheet */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                {lang === 'bn' ? 'কোন মাধ্যমে টাকা পাঠিয়েছেন?' : 'Payment Method Used'}
              </label>
              <WhiteSelectSheet
                lang={lang}
                title={lang === 'bn' ? 'পেমেন্ট মাধ্যম বাছাই করুন' : 'Select Payment Method'}
                value={paymentMethod}
                options={[
                  { value: 'bKash', label: 'bKash', dotClass: 'bg-pink-500' },
                  { value: 'Nagad', label: 'Nagad', dotClass: 'bg-orange-500' },
                  { value: 'Rocket', label: 'Rocket', dotClass: 'bg-purple-500' },
                ]}
                onChange={(val) => setPaymentMethod(val)}
                buttonClassName="min-h-[44px] px-3.5 text-sm font-semibold rounded-xl"
              />
            </div>

            {/* Sender Number + TrxID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="sub-sender-num" className="block text-xs font-semibold text-slate-700">
                  {lang === 'bn' ? 'আপনার সেন্ডার নম্বর *' : 'Sender Number *'}
                </label>
                <input
                  id="sub-sender-num"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="sub-trx-id" className="block text-xs font-semibold text-slate-700">
                  {lang === 'bn' ? 'ট্রানজেকশন আইডি (TrxID) *' : 'Transaction ID (TrxID) *'}
                </label>
                <input
                  id="sub-trx-id"
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                  placeholder="9G7H2K1L0M"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedPlan}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? lang === 'bn'
                    ? 'জমা হচ্ছে...'
                    : 'Submitting...'
                  : lang === 'bn'
                    ? 'রিনিউ / আপগ্রেড রিকোয়েস্ট পাঠান'
                    : 'Submit Renewal Request'}
              </span>
            </button>
          </form>

          {/* Recent Submitted Requests */}
          {requests.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100">
                <h3 className="text-xs font-bold text-slate-900">
                  {lang === 'bn' ? 'সাম্প্রতিক রিকোয়েস্টসমূহ' : 'Recent Subscription Requests'}
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {requests.slice(0, 5).map((req) => {
                  const st = req.status.toLowerCase();
                  const statusTone =
                    st === 'approved' || st === 'active'
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : st === 'rejected'
                        ? 'text-rose-700 bg-rose-50 border-rose-200'
                        : 'text-amber-800 bg-amber-50 border-amber-200';
                  return (
                    <div
                      key={req.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold text-slate-900 truncate">
                          {req.plan_name} · {formatTaka(req.amount, lang)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {req.payment_method} · {req.sender_number} · {req.trx_id}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase shrink-0 ${statusTone}`}
                      >
                        {req.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
