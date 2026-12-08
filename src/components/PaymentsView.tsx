import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Lock,
  Percent,
  Save,
  ShieldAlert,
  Smartphone,
  Truck,
  Webhook,
} from 'lucide-react';
import { COPY, formatTaka } from '../lib/i18n';
import { formatSupabaseError, updateSellerStore } from '../lib/supabase';
import {
  AdvancePaymentMode,
  DiscountType,
  getStorefrontSettings,
  isValidBdPhone,
  Language,
  normalizePaymentConfig,
  PaymentConfig,
  StoreRecord,
  validateAdvancePaymentMode,
} from '../types/vexiso';
import { CustomSelect } from './CustomSelect';

interface PaymentsViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
}

export function PaymentsView({ store, lang, onStoreUpdated }: PaymentsViewProps) {
  const t = COPY[lang];
  const initialSf = getStorefrontSettings(store);

  const [config, setConfig] = useState<PaymentConfig>(() =>
    normalizePaymentConfig(store.payment_config)
  );
  const [insideDhaka, setInsideDhaka] = useState(String(initialSf.delivery_inside_dhaka));
  const [outsideDhaka, setOutsideDhaka] = useState(String(initialSf.delivery_outside_dhaka));

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const validation = useMemo(() => validateAdvancePaymentMode(config), [config]);

  const updateConfig = (updater: (prev: PaymentConfig) => PaymentConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      const check = validateAdvancePaymentMode(next);
      if (!check.valid && next.advance_enabled) {
        return { ...next, advance_enabled: false };
      }
      return next;
    });
    setSavedNotice(false);
  };

  const handleToggleAdvance = () => {
    if (!config.advance_enabled) {
      if (!validation.valid) {
        setErrorMsg(lang === 'bn' ? validation.reasonBn : validation.reasonEn);
        return;
      }
      setErrorMsg(null);
      setConfig((prev) => ({ ...prev, advance_enabled: true }));
    } else {
      setErrorMsg(null);
      setConfig((prev) => ({ ...prev, advance_enabled: false }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(false);

    if (config.advance_enabled && !validation.valid) {
      setErrorMsg(lang === 'bn' ? validation.reasonBn : validation.reasonEn);
      return;
    }

    const insideVal = Math.max(0, Math.round(Number(insideDhaka || 0)));
    const outsideVal = Math.max(0, Math.round(Number(outsideDhaka || 0)));

    const latestCfg = normalizePaymentConfig(store.payment_config);
    const cleanConfig: PaymentConfig = {
      ...latestCfg,
      ...config,
      advance_enabled: validation.valid ? config.advance_enabled : false,
      discount_value:
        config.discount_type === 'none'
          ? 0
          : Math.max(
              0,
              config.discount_type === 'percentage'
                ? Math.min(50, Number(config.discount_value || 0))
                : Number(config.discount_value || 0)
            ),
      storefront: {
        ...latestCfg.storefront,
        ...config.storefront,
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
      },
      coupons: latestCfg.coupons,
      blocked_phones: latestCfg.blocked_phones,
      marketing: latestCfg.marketing,
    };

    setSaving(true);
    try {
      const updated = await updateSellerStore(store.id, {
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        payment_config: cleanConfig,
      });
      onStoreUpdated(updated);
      setConfig(cleanConfig);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const discountExample = (() => {
    const sampleTotal = 1000;
    if (config.discount_type === 'fixed' && config.discount_value > 0) {
      return {
        off: formatTaka(config.discount_value, lang),
        final: formatTaka(Math.max(0, sampleTotal - config.discount_value), lang),
      };
    }
    if (config.discount_type === 'percentage' && config.discount_value > 0) {
      const pct = Math.min(50, config.discount_value);
      const offAmt = Math.round((sampleTotal * pct) / 100);
      return {
        off: `${pct}% (${formatTaka(offAmt, lang)})`,
        final: formatTaka(sampleTotal - offAmt, lang),
      };
    }
    return null;
  })();

  const modeCards: Array<{
    id: AdvancePaymentMode;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'manual_mfs',
      title: t.payments.mode1Title,
      desc: t.payments.mode1Desc,
      icon: Smartphone,
    },
    {
      id: 'personal_auto',
      title: t.payments.mode2Title,
      desc: t.payments.mode2Desc,
      icon: Webhook,
    },
    {
      id: 'official_gateway',
      title: t.payments.mode3Title,
      desc: t.payments.mode3Desc,
      icon: CreditCard,
    },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি সেটিংস' : 'Payments & Delivery'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'ঢাকা ও ঢাকার বাইরের ডেলিভারি চার্জ, ক্যাশ অন ডেলিভারি এবং বিকাশ/নগদ নিয়ম সেট করুন'
              : 'Configure Inside/Outside Dhaka delivery charges, Cash on Delivery, and verified Advance Payments'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {saving
              ? lang === 'bn'
                ? 'সেভ হচ্ছে...'
                : 'Saving...'
              : t.payments.savePayments}
          </span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.payments.savedSuccess}</span>
        </div>
      )}

      {/* 0. Delivery Charges (Inside Dhaka / Outside Dhaka) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {lang === 'bn' ? 'ডেলিভারি চার্জ সেটিংস (৳)' : 'Delivery Charges (৳)'}
            </h2>
            <p className="text-sm text-slate-500">
              {lang === 'bn'
                ? 'কাস্টমার চেকআউটে জেলা নির্বাচন করলেই অটোমেটিক সঠিক ডেলিভারি চার্জ যুক্ত হবে।'
                : 'Automatically applied at checkout based on whether the customer selects Dhaka District or Outside Dhaka.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <label htmlFor="del-inside" className="block text-sm font-medium text-slate-700">
              {lang === 'bn' ? 'ঢাকার ভেতরে ডেলিভারি চার্জ (৳)' : 'Inside Dhaka Charge (৳)'}
            </label>
            <input
              id="del-inside"
              type="number"
              min={0}
              value={insideDhaka}
              onChange={(e) => {
                setInsideDhaka(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="60"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="del-outside" className="block text-sm font-medium text-slate-700">
              {lang === 'bn' ? 'ঢাকার বাইরে ডেলিভারি চার্জ (৳)' : 'Outside Dhaka Charge (৳)'}
            </label>
            <input
              id="del-outside"
              type="number"
              min={0}
              value={outsideDhaka}
              onChange={(e) => {
                setOutsideDhaka(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="120"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
        </div>
      </div>

      {/* 1. Cash on Delivery (Enabled by Default) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {t.payments.codTitle}
          </h2>
          <p className="text-sm text-slate-500">{t.payments.codDesc}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.cod_enabled}
          onClick={() => updateConfig((prev) => ({ ...prev, cod_enabled: !prev.cod_enabled }))}
          className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
            config.cod_enabled ? 'bg-teal-700' : 'bg-slate-200'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
              config.cod_enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* 2. Advance Payment with Strict Validation Lock */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {t.payments.advanceTitle}
              </h2>
              {!validation.valid && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'তথ্য পূরণ না করা পর্যন্ত লকড' : 'Locked until verified'}
                  </span>
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500">{t.payments.advanceDesc}</p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.advance_enabled}
            aria-disabled={!validation.valid && !config.advance_enabled}
            onClick={handleToggleAdvance}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              config.advance_enabled
                ? 'bg-teal-700 cursor-pointer'
                : validation.valid
                  ? 'bg-slate-300 cursor-pointer'
                  : 'bg-slate-200 opacity-60 cursor-not-allowed'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                config.advance_enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Strict Lock Status Banner */}
        {!validation.valid ? (
          <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">{t.payments.lockBannerTitle}</p>
              <p className="text-amber-800">
                {lang === 'bn' ? validation.reasonBn : validation.reasonEn}
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs sm:text-sm flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'তথ্য যাচাই সফল হয়েছে! আপনি এখন উপরে অ্যাডভান্স পেমেন্ট চালু করতে পারবেন।'
                : 'Credentials validated. You can now switch Advance Payment ON above.'}
            </span>
          </div>
        )}

        {/* 3 Mode Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {modeCards.map((m) => {
            const Icon = m.icon;
            const active = config.advance_mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateConfig((prev) => ({ ...prev, advance_mode: m.id }))}
                className={`text-left p-4 rounded-xl border transition-colors space-y-1.5 cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-teal-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-500'}`} />
                  <span className="text-sm font-semibold text-slate-900">{m.title}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Mode-Specific Credential Fields */}
        {config.advance_mode === 'manual_mfs' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <label htmlFor="mfs-bkash" className="block text-sm font-medium text-slate-700">
                {t.payments.bkashNumber}
              </label>
              <input
                id="mfs-bkash"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                value={config.manual_mfs.bkash_number}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    manual_mfs: {
                      ...prev.manual_mfs,
                      bkash_number: e.target.value.replace(/\D/g, '').slice(0, 11),
                    },
                  }))
                }
                placeholder="017XXXXXXXX"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {config.manual_mfs.bkash_number.length > 0 && (
                <p
                  className={`text-xs ${
                    isValidBdPhone(config.manual_mfs.bkash_number)
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  }`}
                >
                  {isValidBdPhone(config.manual_mfs.bkash_number)
                    ? lang === 'bn'
                      ? 'সঠিক ১১-সংখ্যার নম্বর'
                      : 'Valid 11-digit BD number'
                    : lang === 'bn'
                      ? '013–019 দিয়ে শুরু হওয়া ১১-সংখ্যার নম্বর দিন'
                      : 'Must be 11 digits starting with 013–019'}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mfs-nagad" className="block text-sm font-medium text-slate-700">
                {t.payments.nagadNumber}
              </label>
              <input
                id="mfs-nagad"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                value={config.manual_mfs.nagad_number}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    manual_mfs: {
                      ...prev.manual_mfs,
                      nagad_number: e.target.value.replace(/\D/g, '').slice(0, 11),
                    },
                  }))
                }
                placeholder="018XXXXXXXX"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {config.manual_mfs.nagad_number.length > 0 && (
                <p
                  className={`text-xs ${
                    isValidBdPhone(config.manual_mfs.nagad_number)
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  }`}
                >
                  {isValidBdPhone(config.manual_mfs.nagad_number)
                    ? lang === 'bn'
                      ? 'সঠিক ১১-সংখ্যার নম্বর'
                      : 'Valid 11-digit BD number'
                    : lang === 'bn'
                      ? '013–019 দিয়ে শুরু হওয়া ১১-সংখ্যার নম্বর দিন'
                      : 'Must be 11 digits starting with 013–019'}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                {t.payments.accountType}
              </label>
              <CustomSelect
                ariaLabel={t.payments.accountType}
                value={config.manual_mfs.account_type}
                options={[
                  { value: 'personal', label: 'Personal (Send Money)' },
                  { value: 'merchant', label: 'Merchant (Payment)' },
                  { value: 'agent', label: 'Agent (Cash Out)' },
                ]}
                onChange={(val) =>
                  updateConfig((prev) => ({
                    ...prev,
                    manual_mfs: {
                      ...prev.manual_mfs,
                      account_type: val as 'personal' | 'merchant' | 'agent',
                    },
                  }))
                }
                buttonClassName="min-h-[44px] rounded-lg px-3.5 text-sm font-normal"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mfs-note" className="block text-sm font-medium text-slate-700">
                {t.payments.instructions}
              </label>
              <input
                id="mfs-note"
                type="text"
                value={config.manual_mfs.instructions}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    manual_mfs: { ...prev.manual_mfs, instructions: e.target.value },
                  }))
                }
                placeholder={
                  lang === 'bn'
                    ? 'সেন্ড মানি করে TrxID ও আপনার নম্বর দিন'
                    : 'Send money and paste your TrxID below'
                }
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        )}

        {config.advance_mode === 'personal_auto' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                {t.payments.provider}
              </label>
              <CustomSelect
                ariaLabel={t.payments.provider}
                value={config.personal_auto.provider}
                options={[
                  { value: 'uddoktapay', label: 'UddoktaPay' },
                  { value: 'sms_app', label: 'Android SMS Auto-Verify App' },
                ]}
                onChange={(val) =>
                  updateConfig((prev) => ({
                    ...prev,
                    personal_auto: {
                      ...prev.personal_auto,
                      provider: val as 'uddoktapay' | 'sms_app',
                    },
                  }))
                }
                className="w-full sm:max-w-xs"
                buttonClassName="min-h-[44px] rounded-lg px-3.5 text-sm font-normal"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auto-apikey" className="block text-sm font-medium text-slate-700">
                {t.payments.apiKey}
              </label>
              <input
                id="auto-apikey"
                type="password"
                value={config.personal_auto.api_key}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    personal_auto: { ...prev.personal_auto, api_key: e.target.value },
                  }))
                }
                placeholder="uddokta_live_..."
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auto-webhook" className="block text-sm font-medium text-slate-700">
                {t.payments.webhookUrl}
              </label>
              <input
                id="auto-webhook"
                type="url"
                value={config.personal_auto.webhook_url}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    personal_auto: { ...prev.personal_auto, webhook_url: e.target.value },
                  }))
                }
                placeholder="https://pay.yourdomain.com/api/webhook"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        )}

        {config.advance_mode === 'official_gateway' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                {t.payments.provider}
              </label>
              <CustomSelect
                ariaLabel={t.payments.provider}
                value={config.official_gateway.provider}
                options={[
                  { value: 'sslcommerz', label: 'SSLCommerz' },
                  { value: 'aamarpay', label: 'aamarPay' },
                  { value: 'bkash_api', label: 'bKash Tokenized Checkout API' },
                ]}
                onChange={(val) =>
                  updateConfig((prev) => ({
                    ...prev,
                    official_gateway: {
                      ...prev.official_gateway,
                      provider: val as 'sslcommerz' | 'aamarpay' | 'bkash_api',
                    },
                  }))
                }
                className="w-full sm:max-w-xs"
                buttonClassName="min-h-[44px] rounded-lg px-3.5 text-sm font-normal"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gw-store" className="block text-sm font-medium text-slate-700">
                {t.payments.gatewayStoreId}
              </label>
              <input
                id="gw-store"
                type="text"
                value={config.official_gateway.store_id}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    official_gateway: { ...prev.official_gateway, store_id: e.target.value },
                  }))
                }
                placeholder="myshop_live_id"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gw-apikey" className="block text-sm font-medium text-slate-700">
                {t.payments.apiKey}
              </label>
              <input
                id="gw-apikey"
                type="password"
                value={config.official_gateway.api_key}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    official_gateway: { ...prev.official_gateway, api_key: e.target.value },
                  }))
                }
                placeholder="store_passwd_or_api_key"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Custom Advance Payment Discount Control */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <Percent className="w-4 h-4 text-teal-700" />
            <span>{t.payments.discountTitle}</span>
          </h2>
          <p className="text-sm text-slate-500">{t.payments.discountDesc}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg max-w-xl">
          {(
            [
              { id: 'none', label: t.payments.discountNone },
              { id: 'fixed', label: t.payments.discountFixed },
              { id: 'percentage', label: t.payments.discountPercent },
            ] as Array<{ id: DiscountType; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                updateConfig((prev) => ({
                  ...prev,
                  discount_type: opt.id,
                  discount_value:
                    opt.id === 'none'
                      ? 0
                      : prev.discount_value || (opt.id === 'fixed' ? 30 : 3),
                }))
              }
              className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                config.discount_type === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {config.discount_type !== 'none' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
            <div className="w-full sm:w-52 space-y-1.5">
              <label htmlFor="disc-val" className="block text-xs font-medium text-slate-600">
                {t.payments.discountValue} (
                {config.discount_type === 'fixed' ? '৳' : '%'})
              </label>
              <input
                id="disc-val"
                type="number"
                min={0}
                max={config.discount_type === 'percentage' ? 50 : 5000}
                value={config.discount_value}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    discount_value: Math.max(0, Number(e.target.value || 0)),
                  }))
                }
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            {discountExample && (
              <p className="text-xs text-slate-600 sm:mt-5 font-mono tabular-nums">
                {lang === 'bn'
                  ? `উদাহরণ: ৳১,০০০ অর্ডারে ${discountExample.off} ছাড় → পেমেন্ট ${discountExample.final}`
                  : `Example: ৳1,000 order gets ${discountExample.off} off → customer pays ${discountExample.final}`}
              </p>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
