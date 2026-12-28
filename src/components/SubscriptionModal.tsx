import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Loader2,
  Send,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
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
  const [step, setStep] = useState<'plans' | 'payment'>('plans');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { goBack } = useBackNav();

  useBackLayer(open, onClose, { modalKey: 'subscription', subscriptionStep: step });
  useBackLayer(
    open && step === 'payment',
    () => {
      setStep('plans');
      setErrorMsg(null);
      setSuccessMsg(null);
    },
    { modalKey: 'subscription', subscriptionStep: 'payment' }
  );

  const summary = useMemo(() => getStoreSubscriptionSummary(store, lang), [store, lang]);

  const themeColor = store.primary_color || '#0F766E';
  const themeTextColor = getContrastTextColor(themeColor);

  const effectivePlans = useMemo<SubscriptionPlanRecord[]>(() => {
    if (plans.length > 0) return plans;
    return [
      {
        id: 'starter',
        name: lang === 'bn' ? 'স্টার্টার প্ল্যান (মাসিক)' : 'Starter Plan (Monthly)',
        code: 'starter',
        badge: null,
        price: 499,
        duration_days: 30,
        description:
          lang === 'bn'
            ? 'নতুন অনলাইন দোকানের জন্য সম্পূর্ণ স্টোর ও অর্ডার ম্যানেজমেন্ট'
            : 'Complete storefront, orders & product management for growing shops',
        features:
          lang === 'bn'
            ? [
                'সম্পূর্ণ অনলাইন স্টোর ও অর্ডার প্যানেল',
                'ইনভয়েস ও POS রসিদ প্রিন্টিং',
                'ফেসবুক/মেটা ও টিকটক পিক্সেল সাপোর্ট',
              ]
            : [
                'Full online store & order management',
                'Printable invoices & 80mm POS receipts',
                'Meta, TikTok & GA4 pixel tracking',
              ],
        is_active: true,
      },
      {
        id: 'business',
        name: lang === 'bn' ? 'বিজনেস প্ল্যান (মাসিক)' : 'Business Plan (Monthly)',
        code: 'business',
        badge: lang === 'bn' ? 'জনপ্রিয়' : 'Popular',
        price: 999,
        duration_days: 30,
        description:
          lang === 'bn'
            ? 'প্রিমিয়াম থিম, কাস্টম ডোমেইন এবং আনলিমিটেড প্রোডাক্ট'
            : 'Premium themes, custom domain & advanced growth tools',
        features:
          lang === 'bn'
            ? [
                'স্টার্টারের সব ফিচারসহ প্রিমিয়াম থিম',
                'কাস্টম ডোমেইন ও প্রোমো কোড সিস্টেম',
                'কুরিয়ার ইন্টিগ্রেশন ও ল্যান্ডিং পেজ বিল্ডার',
              ]
            : [
                'Everything in Starter + premium themes',
                'Custom domain & promo code engine',
                'Courier dispatch & landing page builder',
              ],
        is_active: true,
      },
      {
        id: 'pro',
        name: lang === 'bn' ? 'প্রো প্ল্যান (মাসিক)' : 'Pro Plan (Monthly)',
        code: 'pro',
        badge: null,
        price: 1999,
        duration_days: 30,
        description:
          lang === 'bn'
            ? 'হাই-ভলিউম ব্র্যান্ডের জন্য প্রাইওরিটি সাপোর্ট ও সব ফিচার'
            : 'All pro features, courier integrations & priority support',
        features:
          lang === 'bn'
            ? [
                'সব প্রিমিয়াম থিম ও আনলিমিটেড ল্যান্ডিং পেজ',
                'প্রাইওরিটি সেটআপ ও ডেডিকেটেড সাপোর্ট',
                'অ্যাডভান্সড সেলস ও প্রফিট অ্যানালিটিক্স',
              ]
            : [
                'All themes & unlimited landing pages',
                'Priority setup & dedicated support',
                'Advanced revenue & profit analytics',
              ],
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
    setStep('plans');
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
  }, [open, effectivePlans, store.plan, store.plan_name]);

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

  const isPlanActiveMatch = (plan: SubscriptionPlanRecord): boolean => {
    if (plan.code && store.plan && plan.code.toLowerCase() === store.plan.toLowerCase()) {
      return true;
    }
    if (
      store.plan_name &&
      plan.name.trim().toLowerCase() === store.plan_name.trim().toLowerCase()
    ) {
      return true;
    }
    if (!store.plan_name && plan.id.toLowerCase() === (store.plan || '').toLowerCase()) {
      return true;
    }
    return false;
  };

  const handleSelectPlanForUpgrade = (plan: SubscriptionPlanRecord) => {
    setSelectedPlanId(plan.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    setStep('payment');
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToPlans = () => {
    setStep('plans');
    setErrorMsg(null);
    setSuccessMsg(null);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
          ? 'আপনার পেমেন্ট রিকোয়েস্ট জমা হয়েছে! ভেরিফিকেশনের পর প্ল্যান চালু হবে।'
          : 'Your payment request has been submitted! Your plan will be activated once verified.'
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
      className="fixed inset-0 z-[65] flex flex-col bg-[#F8FAFC] h-[100dvh] max-h-[100dvh] overflow-hidden sm:bg-slate-950/55 sm:backdrop-blur-xs sm:items-center sm:justify-center sm:p-4 dark:bg-slate-950"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}
      onClick={onClose}
    >
      <div
        className="w-full flex-1 min-h-0 flex flex-col bg-[#F8FAFC] overflow-hidden sm:flex-initial sm:w-full sm:max-w-xl sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-2xl dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Non-Shrinking Top Header Bar */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 pb-3 pt-[max(0.85rem,env(safe-area-inset-top))] flex items-center justify-between gap-3 dark:bg-slate-900 dark:border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (!goBack()) {
                  if (step === 'payment') handleBackToPlans();
                  else onClose();
                }
              }}
              aria-label={
                step === 'payment'
                  ? lang === 'bn'
                    ? 'প্ল্যান তালিকায় ফিরুন'
                    : 'Back to Plans'
                  : lang === 'bn'
                    ? 'পেছনে যান'
                    : 'Back'
              }
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate dark:text-slate-100">
                {lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate dark:text-slate-400">{store.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer dark:hover:bg-slate-700 dark:text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Independently Scrollable Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-24 space-y-4"
        >
          {step === 'plans' ? (
            <>
              {/* Compact Current Active Plan Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {lang === 'bn' ? 'বর্তমান সক্রিয় প্ল্যান' : 'Current Active Plan'}
                    </p>
                    <p className="font-display text-lg font-bold text-slate-900 truncate dark:text-slate-100">
                      {summary.planName}
                    </p>
                  </div>
                  {summary.daysLeft !== null && (
                    <div
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0${
                        summary.isExpired
                          ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/70'
                          : summary.isExpiringSoon
                            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/70'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900/70'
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
                  <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {lang === 'bn' ? 'মেয়াদ উত্তীর্ণ হবে:' : 'Valid until:'}{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {formatDateTime(summary.expiresAtIso, lang)}
                    </span>
                  </p>
                )}
              </div>

              {/* Section Header */}
              <div className="px-0.5 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'সকল সাবস্ক্রিপশন প্যাকেজ' : 'Available Subscription Plans'}
                </h3>
                <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {effectivePlans.length}{' '}
                  {lang === 'bn' ? 'টি প্ল্যান' : effectivePlans.length === 1 ? 'plan' : 'plans'}
                </span>
              </div>

              {/* Vertical Stacked Package Cards */}
              <div className="space-y-3.5">
                {effectivePlans.map((plan) => {
                  const hasBadge = Boolean(plan.badge && plan.badge.trim().length > 0);
                  const isCurrent = isPlanActiveMatch(plan);

                  return (
                    <div
                      key={plan.id}
                      style={
                        hasBadge
                          ? {
                              borderColor: hexToRgba(themeColor, 0.55),
                              boxShadow: `0 4px 16px -4px ${hexToRgba(themeColor, 0.14)}`,
                            }
                          : undefined
                      }
                      className={`rounded-2xl border bg-white p-5 shadow-sm space-y-4 transition-all dark:bg-slate-900${
                        hasBadge ? 'ring-1 ring-inset ring-teal-500/10' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {/* Top Row: Plan Name + Optional Badge Pill, Bold Price & Duration */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                              {plan.name}
                            </h4>
                            {hasBadge && (
                              <span
                                style={{
                                  backgroundColor: hexToRgba(themeColor, 0.12),
                                  color: themeColor,
                                }}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap"
                              >
                                {plan.badge}
                              </span>
                            )}
                            {isCurrent && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap dark:bg-emerald-950/40 dark:border-emerald-900/70">
                                {lang === 'bn' ? 'বর্তমান প্ল্যান' : 'Active'}
                              </span>
                            )}
                          </div>
                          {plan.description && (
                            <p className="text-xs text-slate-500 leading-relaxed dark:text-slate-400">
                              {plan.description}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-xl font-extrabold text-slate-900 tabular-nums leading-tight dark:text-slate-100">
                            {formatTaka(plan.price, lang)}
                          </p>
                          <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            / {plan.duration_days} {lang === 'bn' ? 'দিন' : 'days'}
                          </p>
                        </div>
                      </div>

                      {/* Middle: Clean Checklist of Features */}
                      {plan.features.length > 0 && (
                        <ul className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                          {plan.features.map((feat, idx) => (
                            <li
                              key={`${plan.id}-feat-${idx}`}
                              className="text-xs sm:text-sm text-slate-700 flex items-start gap-2 dark:text-slate-300"
                            >
                              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Bottom: Full-Width Upgrade / Renew Button Styled with Store Theme Color */}
                      <button
                        type="button"
                        onClick={() => handleSelectPlanForUpgrade(plan)}
                        style={{
                          backgroundColor: themeColor,
                          color: themeTextColor,
                        }}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <span>
                          {isCurrent
                            ? lang === 'bn'
                              ? 'প্ল্যান রিনিউ করুন'
                              : 'Renew Plan'
                            : lang === 'bn'
                              ? 'আপগ্রেড করুন'
                              : 'Upgrade'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Step 2 — Dedicated Payment Steps View */
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm dark:bg-slate-900 dark:border-slate-700"
            >
              {/* Back Link to Step 1 */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!goBack()) handleBackToPlans();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer py-1 dark:text-teal-400"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অন্য প্ল্যান দেখুন' : 'Change Plan'}</span>
                </button>
                <span className="text-[11px] font-medium text-slate-400">
                  {lang === 'bn' ? 'ধাপ ২ / ২' : 'Step 2 of 2'}
                </span>
              </div>

              {/* Selected Plan Summary Pill */}
              {selectedPlan && (
                <div className="rounded-xl bg-teal-50/75 border border-teal-200/80 px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-teal-950 truncate">
                      {selectedPlan.name}
                    </span>
                    {selectedPlan.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-teal-800 border border-teal-200 whitespace-nowrap dark:bg-slate-900 dark:text-teal-300 dark:border-teal-800/70">
                        {selectedPlan.badge}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-sm font-extrabold text-teal-900 tabular-nums shrink-0">
                    {formatTaka(selectedPlan.price, lang)}{' '}
                    <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                      / {selectedPlan.duration_days} {lang === 'bn' ? 'দিন' : 'days'}
                    </span>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-start gap-2 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Founder Official bKash / Nagad / Rocket Numbers with 1-Tap Copy */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'নিচের নম্বরে সেন্ড মানি / পেমেন্ট করুন (কপি করতে ট্যাপ করুন):'
                    : 'Send Money / Pay to any official number below (1-tap copy):'}
                </p>

                {founderAccounts.length === 0 ? (
                  <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300">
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
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-white border border-slate-200/80 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.96] transition-all cursor-pointer shrink-0 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
                                <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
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
                  <p className="text-[11px] text-slate-500 leading-relaxed dark:text-slate-400">
                    {platformSettings.payment_instructions}
                  </p>
                )}
              </div>

              {/* Payment Method Used (WhiteSelectSheet) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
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

              {/* Sender Number + Transaction ID (TrxID) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="sub-sender-num"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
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
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="sub-trx-id"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {lang === 'bn'
                      ? 'ট্রানজেকশন আইডি (TrxID) *'
                      : 'Transaction ID (TrxID) *'}
                  </label>
                  <input
                    id="sub-trx-id"
                    type="text"
                    required
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                    placeholder="9G7H2K1L0M"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedPlan}
                style={{
                  backgroundColor: themeColor,
                  color: themeTextColor,
                }}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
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
                      ? 'পেমেন্ট রিকোয়েস্ট পাঠান'
                      : 'Submit Payment Request'}
                </span>
              </button>
            </form>
          )}

          {/* Recent Submitted Subscription Requests */}
          {requests.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs dark:bg-slate-900 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'সাম্প্রতিক রিকোয়েস্টসমূহ' : 'Recent Subscription Requests'}
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                        <p className="font-semibold text-slate-900 truncate dark:text-slate-100">
                          {req.plan_name} · {formatTaka(req.amount, lang)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate dark:text-slate-400">
                          {req.payment_method} · {req.sender_number} · {req.trx_id}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase shrink-0${statusTone}`}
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
