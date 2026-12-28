import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Lock,
  MapPin,
  PackageCheck,
  Percent,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
  Webhook,
  X,
} from 'lucide-react';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { COPY, formatTaka } from '../lib/i18n';
import { formatSupabaseError, updateSellerStore } from '../lib/supabase';
import {
  AdvancePaymentMode,
  BankAccountEntry,
  CourierProviderId,
  CustomDeliveryArea,
  getStorefrontSettings,
  isValidBdPhone,
  Language,
  MobileBankingAccount,
  MobileBankingAccountType,
  MobileBankingProvider,
  normalizeBankAccounts,
  normalizeCourierConfig,
  normalizeCustomDeliveryAreas,
  normalizeMobileBankingAccounts,
  normalizePaymentConfig,
  PaymentConfig,
  StoreCourierConfig,
  StoreRecord,
  validateAdvancePaymentMode,
} from '../types/vexiso';
import { WhiteSelectOption, WhiteSelectSheet } from './WhiteSelectSheet';

const COURIER_PROVIDERS: Array<{
  id: CourierProviderId;
  name: string;
  taglineEn: string;
  taglineBn: string;
  accentBg: string;
  accentText: string;
  secretLabelEn: string;
  secretLabelBn: string;
}> = [
  {
    id: 'steadfast',
    name: 'Steadfast Courier',
    taglineEn: 'Nationwide COD & rapid merchant hub pickup',
    taglineBn: 'সারা দেশে COD ও দ্রুত মার্চেন্ট হাব পিকআপ',
    accentBg: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800/70',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    secretLabelEn: 'Secret Key',
    secretLabelBn: 'Secret Key',
  },
  {
    id: 'pathao',
    name: 'Pathao Courier',
    taglineEn: 'Express city & inter-district parcel delivery',
    taglineBn: 'দ্রুত সিটি ও আন্তঃজেলা পার্সেল ডেলিভারি',
    accentBg: 'bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-800/70',
    accentText: 'text-rose-700 dark:text-rose-300',
    secretLabelEn: 'Secret Key / Store ID',
    secretLabelBn: 'Secret Key / Store ID',
  },
  {
    id: 'redx',
    name: 'RedX',
    taglineEn: 'Smart doorstep delivery & live parcel tracking',
    taglineBn: 'স্মার্ট ডোরস্টেপ ডেলিভারি ও লাইভ ট্র্যাকিং',
    accentBg: 'bg-red-50 border-red-200 dark:bg-red-950/50 dark:border-red-800/70',
    accentText: 'text-red-700 dark:text-red-300',
    secretLabelEn: 'Secret Key / Merchant ID',
    secretLabelBn: 'Secret Key / Merchant ID',
  },
  {
    id: 'paperfly',
    name: 'Paperfly',
    taglineEn: 'Doorstep delivery across 64 districts of Bangladesh',
    taglineBn: 'বাংলাদেশের ৬৪ জেলায় হোম ডেলিভারি নেটওয়ার্ক',
    accentBg: 'bg-sky-50 border-sky-200 dark:bg-sky-950/50 dark:border-sky-800/70',
    accentText: 'text-sky-700 dark:text-sky-300',
    secretLabelEn: 'Secret Key / Merchant ID',
    secretLabelBn: 'Secret Key / Merchant ID',
  },
  {
    id: 'ecourier',
    name: 'eCourier',
    taglineEn: 'Automated merchant booking & cash settlement',
    taglineBn: 'অটোমেটেড বুকিং ও দ্রুত পেমেন্ট সেটেলমেন্ট',
    accentBg: 'bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:border-amber-800/70',
    accentText: 'text-amber-700 dark:text-amber-300',
    secretLabelEn: 'User ID / Secret Key',
    secretLabelBn: 'User ID / Secret Key',
  },
];

const MFS_DOT_CLASSES: Record<MobileBankingProvider, string> = {
  bkash: 'bg-pink-600',
  nagad: 'bg-orange-500',
  rocket: 'bg-purple-600',
  upay: 'bg-sky-500',
};

const MFS_PROVIDER_LABELS: Record<MobileBankingProvider, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  upay: 'Upay',
};

const MFS_TYPE_LABELS: Record<MobileBankingAccountType, { en: string; bn: string }> = {
  personal: { en: 'Personal', bn: 'পার্সোনাল' },
  merchant: { en: 'Merchant', bn: 'মার্চেন্ট' },
  agent: { en: 'Agent', bn: 'এজেন্ট' },
};

const MFS_PROVIDER_OPTIONS: WhiteSelectOption[] = [
  { value: 'bkash', label: 'bKash', dotClass: 'bg-pink-600' },
  { value: 'nagad', label: 'Nagad', dotClass: 'bg-orange-500' },
  { value: 'rocket', label: 'Rocket', dotClass: 'bg-purple-600' },
  { value: 'upay', label: 'Upay', dotClass: 'bg-sky-500' },
];

const MFS_TYPE_OPTIONS: Record<Language, WhiteSelectOption[]> = {
  en: [
    { value: 'personal', label: 'Personal (Send Money)' },
    { value: 'merchant', label: 'Merchant (Payment)' },
    { value: 'agent', label: 'Agent (Cash Out)' },
  ],
  bn: [
    { value: 'personal', label: 'পার্সোনাল (Send Money)' },
    { value: 'merchant', label: 'মার্চেন্ট (Payment)' },
    { value: 'agent', label: 'এজেন্ট (Cash Out)' },
  ],
};

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface PaymentsViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
}

export function PaymentsView({ store, lang, onStoreUpdated }: PaymentsViewProps) {
  const t = COPY[lang];
  const initialSf = getStorefrontSettings(store);
  const initialCfg = normalizePaymentConfig(store.payment_config);

  const brandColor = store.primary_color || '#0F766E';
  const brandContrast = getContrastTextColor(brandColor);
  const cardAccentStyle: React.CSSProperties = {
    borderColor: hexToRgba(brandColor, 0.24),
  };
  const topBarStyle: React.CSSProperties = {
    backgroundColor: brandColor,
  };
  const iconTintStyle: React.CSSProperties = {
    backgroundColor: hexToRgba(brandColor, 0.12),
    color: brandColor,
  };

  const [config, setConfig] = useState<PaymentConfig>(() => ({
    ...initialCfg,
    cod_enabled:
      typeof store.cod_enabled === 'boolean' ? store.cod_enabled : initialCfg.cod_enabled,
  }));

  // Delivery charges, timelines & cancellation policy
  const [insideDhaka, setInsideDhaka] = useState(String(initialSf.delivery_inside_dhaka));
  const [outsideDhaka, setOutsideDhaka] = useState(String(initialSf.delivery_outside_dhaka));
  const [deliveryInsideDays, setDeliveryInsideDays] = useState(
    store.delivery_inside_days || initialSf.delivery_inside_days || initialSf.delivery_time_inside || ''
  );
  const [deliveryOutsideDays, setDeliveryOutsideDays] = useState(
    store.delivery_outside_days ||
      initialSf.delivery_outside_days ||
      initialSf.delivery_time_outside ||
      ''
  );
  const [deliveryTimeInside, setDeliveryTimeInside] = useState(
    initialSf.delivery_time_inside || ''
  );
  const [deliveryTimeOutside, setDeliveryTimeOutside] = useState(
    initialSf.delivery_time_outside || ''
  );
  const [freeCancelEnabled, setFreeCancelEnabled] = useState<boolean>(
    typeof store.free_cancel_enabled === 'boolean'
      ? store.free_cancel_enabled
      : Boolean(initialSf.free_cancel_enabled)
  );
  const [freeCancelHours, setFreeCancelHours] = useState<string>(
    String(
      store.free_cancel_hours ??
        (initialSf.free_cancel_hours !== undefined ? initialSf.free_cancel_hours : 12)
    )
  );

  const [customAreas, setCustomAreas] = useState<CustomDeliveryArea[]>(() =>
    normalizeCustomDeliveryAreas(initialSf.custom_delivery_areas)
  );
  const [draftAreaName, setDraftAreaName] = useState('');
  const [draftAreaCharge, setDraftAreaCharge] = useState('');

  // Courier hub
  const [courierConfig, setCourierConfig] = useState<StoreCourierConfig>(() =>
    normalizeCourierConfig(store.courier_config ?? store.payment_config?.courier_config)
  );
  const [expandedCourier, setExpandedCourier] = useState<CourierProviderId | null>('steadfast');

  // Mobile Banking accounts
  const [mobileBankingEnabled, setMobileBankingEnabled] = useState<boolean>(
    typeof store.mobile_banking_enabled === 'boolean'
      ? store.mobile_banking_enabled
      : Boolean(
          initialCfg.mobile_banking_enabled ??
            (initialCfg.manual_mfs.bkash_number || initialCfg.manual_mfs.nagad_number)
        )
  );
  const [mobileBankingAccounts, setMobileBankingAccounts] = useState<MobileBankingAccount[]>(() => {
    const raw =
      store.mobile_banking_accounts ?? initialCfg.mobile_banking_accounts ?? undefined;
    const normalized = normalizeMobileBankingAccounts(raw);
    if (normalized.length > 0) return normalized;
    // Seed from legacy manual_mfs if seller already configured bKash/Nagad previously
    const seeded: MobileBankingAccount[] = [];
    const mappedType: MobileBankingAccountType =
      initialCfg.manual_mfs.account_type === 'merchant'
        ? 'merchant'
        : initialCfg.manual_mfs.account_type === 'agent'
          ? 'agent'
          : 'personal';
    if (initialCfg.manual_mfs.bkash_number.trim()) {
      seeded.push({
        id: 'legacy-bkash',
        provider: 'bkash',
        number: initialCfg.manual_mfs.bkash_number.trim(),
        type: mappedType,
        instruction: initialCfg.manual_mfs.instructions || '',
      });
    }
    if (initialCfg.manual_mfs.nagad_number.trim()) {
      seeded.push({
        id: 'legacy-nagad',
        provider: 'nagad',
        number: initialCfg.manual_mfs.nagad_number.trim(),
        type: mappedType,
        instruction: initialCfg.manual_mfs.instructions || '',
      });
    }
    return seeded;
  });

  // Card / Bank accounts
  const [bankPaymentEnabled, setBankPaymentEnabled] = useState<boolean>(
    typeof store.bank_payment_enabled === 'boolean'
      ? store.bank_payment_enabled
      : Boolean(initialCfg.bank_payment_enabled)
  );
  const [bankAccounts, setBankAccounts] = useState<BankAccountEntry[]>(() =>
    normalizeBankAccounts(store.bank_accounts ?? initialCfg.bank_accounts)
  );

  // Advance Payment Discount (default OFF!)
  const [advancePaymentEnabled, setAdvancePaymentEnabled] = useState<boolean>(() => {
    if (typeof store.advance_payment_enabled === 'boolean') {
      return store.advance_payment_enabled;
    }
    if (typeof initialCfg.advance_payment_enabled === 'boolean') {
      return initialCfg.advance_payment_enabled;
    }
    return false;
  });
  const [advanceDiscountType, setAdvanceDiscountType] = useState<'fixed' | 'percentage'>(() => {
    const raw =
      store.advance_discount_type ??
      initialCfg.advance_discount_type ??
      (initialCfg.discount_type === 'percentage' ? 'percentage' : 'fixed');
    return raw === 'percentage' ? 'percentage' : 'fixed';
  });
  const [advanceDiscountAmount, setAdvanceDiscountAmount] = useState<string>(() => {
    const raw =
      store.advance_discount_amount ??
      initialCfg.advance_discount_amount ??
      (initialCfg.discount_value > 0 ? initialCfg.discount_value : 0);
    return String(Number(raw || 0));
  });

  // Collapsible Advanced Auto-Verify / Official Gateway API
  const [showAdvancedGateways, setShowAdvancedGateways] = useState<boolean>(() =>
    Boolean(
      initialCfg.advance_enabled &&
        (initialCfg.advance_mode === 'personal_auto' ||
          initialCfg.advance_mode === 'official_gateway')
    )
  );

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

  const handleToggleAdvanceGateway = () => {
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
    setSavedNotice(false);
  };

  const handleAddCustomArea = () => {
    const cleanArea = draftAreaName.trim();
    const numericCharge = Math.max(0, Math.round(Number(draftAreaCharge || 0)));
    if (!cleanArea) {
      setErrorMsg(
        lang === 'bn'
          ? 'এলাকা বা জেলার নাম লিখুন (যেমন: ফেনী সদর, উত্তরা)।'
          : 'Enter an area or district name (e.g., Feni Sadar, Uttara).'
      );
      return;
    }
    if (!Number.isFinite(numericCharge) || draftAreaCharge.trim() === '') {
      setErrorMsg(
        lang === 'bn' ? 'সঠিক ডেলিভারি চার্জ (৳) লিখুন।' : 'Enter a valid delivery charge (৳).'
      );
      return;
    }

    setErrorMsg(null);
    setCustomAreas((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.area.toLowerCase() === cleanArea.toLowerCase()
      );
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx ? { area: cleanArea, charge: numericCharge } : item
        );
      }
      return [...prev, { area: cleanArea, charge: numericCharge }];
    });
    setDraftAreaName('');
    setDraftAreaCharge('');
    setSavedNotice(false);
  };

  const handleRemoveCustomArea = (areaName: string) => {
    setCustomAreas((prev) => prev.filter((item) => item.area !== areaName));
    setSavedNotice(false);
  };

  const handleUpdateCourier = (
    providerId: CourierProviderId,
    patch: Partial<{ enabled: boolean; api_key: string; secret_key: string }>
  ) => {
    setCourierConfig((prev) => ({
      ...prev,
      [providerId]: {
        ...prev[providerId],
        ...patch,
      },
    }));
    setSavedNotice(false);
  };

  // Mobile Banking Account CRUD
  const handleAddMobileAccount = () => {
    setMobileBankingAccounts((prev) => [
      ...prev,
      {
        id: makeLocalId('mfs'),
        provider: prev.some((a) => a.provider === 'bkash') ? 'nagad' : 'bkash',
        number: '',
        type: 'personal',
        instruction: '',
      },
    ]);
    setMobileBankingEnabled(true);
    setSavedNotice(false);
  };

  const handleUpdateMobileAccount = (id: string, patch: Partial<MobileBankingAccount>) => {
    setMobileBankingAccounts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    setSavedNotice(false);
  };

  const handleRemoveMobileAccount = (id: string) => {
    setMobileBankingAccounts((prev) => prev.filter((item) => item.id !== id));
    setSavedNotice(false);
  };

  // Bank Account CRUD
  const handleAddBankAccount = () => {
    setBankAccounts((prev) => [
      ...prev,
      {
        id: makeLocalId('bank'),
        bank_name: '',
        account_name: '',
        account_number: '',
        branch: '',
        routing_number: '',
        instruction: '',
      },
    ]);
    setBankPaymentEnabled(true);
    setSavedNotice(false);
  };

  const handleUpdateBankAccount = (id: string, patch: Partial<BankAccountEntry>) => {
    setBankAccounts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    setSavedNotice(false);
  };

  const handleRemoveBankAccount = (id: string) => {
    setBankAccounts((prev) => prev.filter((item) => item.id !== id));
    setSavedNotice(false);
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
    const cleanInsideDays = deliveryInsideDays.trim();
    const cleanOutsideDays = deliveryOutsideDays.trim();
    const cleanTimeInside = deliveryTimeInside.trim() || cleanInsideDays;
    const cleanTimeOutside = deliveryTimeOutside.trim() || cleanOutsideDays;
    const cleanCancelHours = Math.max(
      1,
      Math.min(720, Math.round(Number(freeCancelHours || 12)))
    );
    const cleanAreas = normalizeCustomDeliveryAreas(customAreas);
    const cleanCouriers = normalizeCourierConfig(courierConfig);

    const cleanMobileAccounts = mobileBankingAccounts
      .map((a) => ({
        ...a,
        number: a.number.trim(),
        instruction: a.instruction?.trim() || '',
      }))
      .filter((a) => a.number.length > 0);

    const cleanBankAccounts = bankAccounts
      .map((b) => ({
        ...b,
        bank_name: b.bank_name.trim(),
        account_name: b.account_name.trim(),
        account_number: b.account_number.trim(),
        branch: b.branch?.trim() || '',
        routing_number: b.routing_number?.trim() || '',
        instruction: b.instruction?.trim() || '',
      }))
      .filter((b) => b.bank_name.length > 0 || b.account_number.length > 0);

    // Mirror first bkash/nagad into manual_mfs for backward compatibility
    const firstBkash = cleanMobileAccounts.find((a) => a.provider === 'bkash');
    const firstNagad = cleanMobileAccounts.find((a) => a.provider === 'nagad');
    const firstAny = firstBkash || firstNagad || cleanMobileAccounts[0];
    const mirroredAccountType: 'personal' | 'merchant' | 'agent' =
      firstAny?.type === 'merchant'
        ? 'merchant'
        : firstAny?.type === 'agent'
          ? 'agent'
          : 'personal';

    const rawDiscountAmt = Math.max(0, Number(advanceDiscountAmount || 0));
    const cleanDiscountAmt =
      advanceDiscountType === 'percentage' ? Math.min(50, rawDiscountAmt) : rawDiscountAmt;
    const effectiveDiscountEnabled = advancePaymentEnabled && cleanDiscountAmt > 0;

    const latestCfg = normalizePaymentConfig(store.payment_config);
    const mergedManualMfs = {
      bkash_number: firstBkash?.number || config.manual_mfs.bkash_number,
      nagad_number: firstNagad?.number || config.manual_mfs.nagad_number,
      account_type: firstAny ? mirroredAccountType : config.manual_mfs.account_type,
      instructions: firstAny?.instruction || config.manual_mfs.instructions,
    };

    const nextCfgCandidate: PaymentConfig = {
      ...latestCfg,
      ...config,
      cod_enabled: config.cod_enabled,
      manual_mfs: mergedManualMfs,
      mobile_banking_enabled: mobileBankingEnabled,
      mobile_banking_accounts: cleanMobileAccounts,
      bank_payment_enabled: bankPaymentEnabled,
      bank_accounts: cleanBankAccounts,
      advance_payment_enabled: advancePaymentEnabled,
      advance_discount_type: advanceDiscountType,
      advance_discount_amount: cleanDiscountAmt,
      discount_type: effectiveDiscountEnabled ? advanceDiscountType : 'none',
      discount_value: effectiveDiscountEnabled ? cleanDiscountAmt : 0,
      storefront: {
        ...latestCfg.storefront,
        ...config.storefront,
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        delivery_inside_days: cleanInsideDays,
        delivery_outside_days: cleanOutsideDays,
        delivery_time_inside: cleanTimeInside,
        delivery_time_outside: cleanTimeOutside,
        free_cancel_enabled: freeCancelEnabled,
        free_cancel_hours: cleanCancelHours,
        custom_delivery_areas: cleanAreas,
      },
      courier_config: cleanCouriers,
      coupons: latestCfg.coupons,
      blocked_phones: latestCfg.blocked_phones,
      marketing: latestCfg.marketing,
      support_links: latestCfg.support_links,
      store_policies: latestCfg.store_policies,
    };

    const nextValidation = validateAdvancePaymentMode(nextCfgCandidate);
    const cleanConfig: PaymentConfig = {
      ...nextCfgCandidate,
      advance_enabled: nextValidation.valid ? config.advance_enabled : false,
    };

    setSaving(true);
    try {
      const updated = await updateSellerStore(store.id, {
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        delivery_inside_days: cleanInsideDays || null,
        delivery_outside_days: cleanOutsideDays || null,
        delivery_time_inside: cleanTimeInside || null,
        delivery_time_outside: cleanTimeOutside || null,
        free_cancel_enabled: freeCancelEnabled,
        free_cancel_hours: cleanCancelHours,
        custom_delivery_areas: cleanAreas,
        courier_config: cleanCouriers,
        cod_enabled: config.cod_enabled,
        mobile_banking_enabled: mobileBankingEnabled,
        mobile_banking_accounts: cleanMobileAccounts,
        bank_payment_enabled: bankPaymentEnabled,
        bank_accounts: cleanBankAccounts,
        advance_payment_enabled: advancePaymentEnabled,
        advance_discount_type: advanceDiscountType,
        advance_discount_amount: cleanDiscountAmt,
        payment_config: cleanConfig,
      });
      onStoreUpdated(updated);
      setConfig(cleanConfig);
      setCustomAreas(cleanAreas);
      setCourierConfig(cleanCouriers);
      setMobileBankingAccounts(cleanMobileAccounts);
      setBankAccounts(cleanBankAccounts);
      setFreeCancelHours(String(cleanCancelHours));
      setAdvanceDiscountAmount(String(cleanDiscountAmt));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const numericDiscountAmt = Math.max(0, Number(advanceDiscountAmount || 0));
  const discountExample = (() => {
    const sampleTotal = 1000;
    if (!advancePaymentEnabled || numericDiscountAmt <= 0) return null;
    if (advanceDiscountType === 'fixed') {
      return {
        off: formatTaka(numericDiscountAmt, lang),
        final: formatTaka(Math.max(0, sampleTotal - numericDiscountAmt), lang),
      };
    }
    const pct = Math.min(50, numericDiscountAmt);
    const offAmt = Math.round((sampleTotal * pct) / 100);
    return {
      off: `${pct}% (${formatTaka(offAmt, lang)})`,
      final: formatTaka(sampleTotal - offAmt, lang),
    };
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

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:focus:border-teal-500 transition-colors';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি সেটিংস' : 'Payments & Delivery'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'ডেলিভারি চার্জ ও সময়, ক্যান্সেলেশন নীতি, ক্যাশ অন ডেলিভারি, মোবাইল ব্যাংকিং ও ব্যাংক অ্যাকাউন্ট সেট করুন'
              : 'Configure delivery rates, timelines, cancellation policy, COD, Mobile Banking, Bank accounts, and optional discounts'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{ backgroundColor: brandColor, color: brandContrast }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-lg shadow-xs hover:brightness-95 active:scale-[0.98] disabled:opacity-60 transition-all whitespace-nowrap shrink-0 cursor-pointer"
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
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.payments.savedSuccess}</span>
        </div>
      )}

      {/* 1. Delivery Charges, Timelines, Cancellation & Custom Area Rates */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={iconTintStyle}
            >
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bn'
                  ? 'ডেলিভারি চার্জ, সময়, ক্যান্সেলেশন ও এলাকাভিত্তিক রেট'
                  : 'Delivery Charges, Timelines & Policies'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'ঢাকা, ঢাকার বাইরের চার্জ, ডেলিভারির আনুমানিক দিন, ফ্রি ক্যান্সেলেশন সময় ও কাস্টম এলাকার রেট সেট করুন।'
                  : 'Set Inside/Outside Dhaka charges, estimated delivery days, free order cancellation window, and custom area rates.'}
              </p>
            </div>
          </div>

          {/* Standard Inside / Outside Dhaka Charges + Delivery Days */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label
                htmlFor="del-inside"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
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
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="del-outside"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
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
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="del-inside-days"
                className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {lang === 'bn' ? 'ঢাকার ভেতরে ডেলিভারি দিন' : 'Inside Dhaka Delivery Days'}
                </span>
              </label>
              <input
                id="del-inside-days"
                type="text"
                value={deliveryInsideDays}
                onChange={(e) => {
                  setDeliveryInsideDays(e.target.value);
                  setDeliveryTimeInside(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder={lang === 'bn' ? 'যেমন: ১-২ দিন' : 'e.g., 1-2 days'}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="del-outside-days"
                className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {lang === 'bn' ? 'ঢাকার বাইরে ডেলিভারি দিন' : 'Outside Dhaka Delivery Days'}
                </span>
              </label>
              <input
                id="del-outside-days"
                type="text"
                value={deliveryOutsideDays}
                onChange={(e) => {
                  setDeliveryOutsideDays(e.target.value);
                  setDeliveryTimeOutside(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder={lang === 'bn' ? 'যেমন: ২-৪ দিন' : 'e.g., 2-4 days'}
                className={inputClass}
              />
            </div>
          </div>

          {/* Free Cancellation Window Toggle */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'ফ্রি অর্ডার ক্যান্সেলেশন সুবিধা'
                      : 'Free Order Cancellation Window'}
                  </span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'চালু থাকলে কাস্টমাররা নির্দিষ্ট সময়ের মধ্যে অর্ডার নিজেই বাতিল করতে পারবে'
                    : 'Allow shoppers to cancel an order freely within the configured hours'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={freeCancelEnabled}
                aria-label={lang === 'bn' ? 'ফ্রি ক্যান্সেলেশন চালু/বন্ধ' : 'Toggle free cancellation'}
                onClick={() => {
                  setFreeCancelEnabled((v) => !v);
                  setSavedNotice(false);
                }}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  freeCancelEnabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    freeCancelEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {freeCancelEnabled && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <div className="w-full sm:w-48 space-y-1">
                  <label
                    htmlFor="free-cancel-hours"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    {lang === 'bn' ? 'ক্যান্সেলেশন সময়সীমা (ঘণ্টা)' : 'Cancellation Window (Hours)'}
                  </label>
                  <input
                    id="free-cancel-hours"
                    type="number"
                    min={1}
                    max={720}
                    value={freeCancelHours}
                    onChange={(e) => {
                      setFreeCancelHours(e.target.value);
                      setSavedNotice(false);
                    }}
                    placeholder="12"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 sm:mt-5">
                  {lang === 'bn'
                    ? `অর্ডার করার পর ${freeCancelHours || 12} ঘণ্টার মধ্যে ফ্রি বাতিল করা যাবে।`
                    : `Storefront badge: Free cancellation within ${freeCancelHours || 12} hours.`}
                </p>
              </div>
            )}
          </div>

          {/* Custom Area-Wise Delivery Charges Builder */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>
                    {lang === 'bn'
                      ? 'কাস্টম এলাকা ভিত্তিক ডেলিভারি চার্জ'
                      : 'Custom Area Delivery Charges'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'bn'
                    ? 'নির্দিষ্ট জেলা বা থানার নাম ও চার্জ লিখে + বাটনে চাপুন'
                    : 'Add custom rates for specific areas or districts (e.g., Feni Sadar, Uttara)'}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {customAreas.length} {lang === 'bn' ? 'টি এলাকা' : 'areas'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={draftAreaName}
                onChange={(e) => setDraftAreaName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomArea();
                  }
                }}
                placeholder={
                  lang === 'bn'
                    ? 'এলাকা / জেলার নাম (যেমন: ফেনী সদর)'
                    : 'Area / District Name (e.g., Feni Sadar)'
                }
                className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-600"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={draftAreaCharge}
                  onChange={(e) => setDraftAreaCharge(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomArea();
                    }
                  }}
                  placeholder={lang === 'bn' ? 'চার্জ (৳)' : 'Charge (৳)'}
                  className="w-32 sm:w-36 min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={handleAddCustomArea}
                  aria-label={lang === 'bn' ? 'এলাকা যোগ করুন' : 'Add delivery area'}
                  className="min-w-[44px] min-h-[42px] px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-lg transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'যোগ' : 'Add'}</span>
                </button>
              </div>
            </div>

            {customAreas.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                {customAreas.map((item) => (
                  <div
                    key={item.area}
                    className="px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.area}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-sm font-bold text-teal-800 dark:text-teal-300 tabular-nums">
                        {formatTaka(item.charge, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomArea(item.area)}
                        aria-label={`Remove ${item.area}`}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Pre-Built Bangladeshi Courier Services Hub */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={iconTintStyle}
            >
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bn'
                  ? 'বাংলাদেশি কুরিয়ার সার্ভিস হাব (Vexiso Logistics)'
                  : 'Bangladeshi Courier Services Hub (Vexiso Logistics)'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'আপনার ব্যবহৃত কুরিয়ারে ক্লিক করে API Key ও Secret Key যুক্ত করুন এবং অর্ডার থেকে সরাসরি কুরিয়ারে পাঠান।'
                  : 'Connect your merchant courier accounts below to dispatch Confirmed orders straight from Orders.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {COURIER_PROVIDERS.map((cp) => {
              const entry = courierConfig[cp.id];
              const isSelected = expandedCourier === cp.id;
              const isActive = entry.enabled && entry.api_key.trim().length > 0;

              return (
                <div
                  key={cp.id}
                  onClick={() => setExpandedCourier(cp.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedCourier(cp.id);
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'border-teal-600 ring-1 ring-teal-600 bg-teal-50/20 dark:bg-teal-950/25'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 text-xs font-bold rounded-md border ${cp.accentBg} ${cp.accentText}`}
                    >
                      {cp.name}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={entry.enabled}
                      aria-label={`Toggle ${cp.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedCourier(cp.id);
                        handleUpdateCourier(cp.id, { enabled: !entry.enabled });
                      }}
                      className={`relative w-10 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                        entry.enabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                          entry.enabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                    {lang === 'bn' ? cp.taglineBn : cp.taglineEn}
                  </p>

                  <p className="text-[11px] font-medium">
                    {isActive ? (
                      <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {lang === 'bn' ? 'সক্রিয় ও প্রস্তুত' : 'Active & ready'}
                      </span>
                    ) : entry.enabled ? (
                      <span className="text-amber-700 dark:text-amber-400">
                        {lang === 'bn' ? 'API Key দিন' : 'Paste API credentials below'}
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">
                        {lang === 'bn' ? 'সংযুক্ত করতে ক্লিক করুন' : 'Click to configure'}
                      </span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>

          {expandedCourier && (() => {
            const activeMeta = COURIER_PROVIDERS.find((p) => p.id === expandedCourier)!;
            const activeEntry = courierConfig[expandedCourier];
            return (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 space-y-3.5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {activeMeta.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'আপনার মার্চেন্ট ড্যাশবোর্ড থেকে API Key ও Secret Key কপি করে বসান'
                        : 'Paste your API Key and Secret Key / Merchant ID from your courier merchant portal'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={activeEntry.enabled}
                      onChange={(e) =>
                        handleUpdateCourier(expandedCourier, { enabled: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                    />
                    <span>{lang === 'bn' ? 'চালু রাখুন' : 'Enable Courier'}</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label
                      htmlFor={`courier-api-${expandedCourier}`}
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      API Key
                    </label>
                    <input
                      id={`courier-api-${expandedCourier}`}
                      type="text"
                      value={activeEntry.api_key}
                      onChange={(e) =>
                        handleUpdateCourier(expandedCourier, { api_key: e.target.value })
                      }
                      placeholder={`${activeMeta.id}_api_key...`}
                      className={`${inputClass} text-xs sm:text-sm font-mono`}
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`courier-secret-${expandedCourier}`}
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {lang === 'bn' ? activeMeta.secretLabelBn : activeMeta.secretLabelEn}
                    </label>
                    <input
                      id={`courier-secret-${expandedCourier}`}
                      type="password"
                      value={activeEntry.secret_key}
                      onChange={(e) =>
                        handleUpdateCourier(expandedCourier, { secret_key: e.target.value })
                      }
                      placeholder="secret_key_or_merchant_id"
                      className={`${inputClass} text-xs sm:text-sm font-mono`}
                    />
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* 3. Cash on Delivery Toggle */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <div className="p-5 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.payments.codTitle}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.payments.codDesc}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.cod_enabled}
            onClick={() => updateConfig((prev) => ({ ...prev, cod_enabled: !prev.cod_enabled }))}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
              config.cod_enabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                config.cod_enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* 4. Mobile Banking Accounts (bKash, Nagad, Rocket, Upay) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={iconTintStyle}
              >
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'মোবাইল ব্যাংকিং পেমেন্ট' : 'Mobile Banking'}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'বিকাশ, নগদ, রকেট বা উপায় নম্বর যুক্ত করুন যাতে কাস্টমার সরাসরি পেমেন্ট করতে পারে।'
                    : 'Add one or more bKash, Nagad, Rocket, or Upay accounts with account type and note.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={mobileBankingEnabled}
              aria-label={lang === 'bn' ? 'মোবাইল ব্যাংকিং চালু/বন্ধ' : 'Toggle Mobile Banking'}
              onClick={() => {
                setMobileBankingEnabled((v) => !v);
                setSavedNotice(false);
              }}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                mobileBankingEnabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  mobileBankingEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="space-y-3">
            {mobileBankingAccounts.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'এখনো কোনো মোবাইল ব্যাংকিং অ্যাকাউন্ট যোগ করা হয়নি।'
                  : 'No mobile banking accounts added yet.'}
              </div>
            ) : (
              mobileBankingAccounts.map((acc) => {
                const phoneValid = acc.number.length === 0 || isValidBdPhone(acc.number);
                return (
                  <div
                    key={acc.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/50 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${MFS_DOT_CLASSES[acc.provider] || 'bg-teal-600'}`}
                        />
                        {MFS_PROVIDER_LABELS[acc.provider] || acc.provider} ·{' '}
                        {MFS_TYPE_LABELS[acc.type]?.[lang] || acc.type}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveMobileAccount(acc.id)}
                        aria-label={lang === 'bn' ? 'অ্যাকাউন্ট মুছুন' : 'Remove account'}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                          {lang === 'bn' ? 'প্রোভাইডার' : 'Provider'}
                        </label>
                        <WhiteSelectSheet
                          lang={lang}
                          title={lang === 'bn' ? 'মোবাইল ব্যাংকিং প্রোভাইডার' : 'Select Provider'}
                          value={acc.provider}
                          options={MFS_PROVIDER_OPTIONS}
                          onChange={(val) =>
                            handleUpdateMobileAccount(acc.id, {
                              provider: val as MobileBankingProvider,
                            })
                          }
                          buttonClassName="min-h-[44px] rounded-lg px-3.5 text-sm font-normal"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                          {lang === 'bn' ? 'অ্যাকাউন্ট নম্বর' : 'Phone Number'}
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={11}
                          value={acc.number}
                          onChange={(e) =>
                            handleUpdateMobileAccount(acc.id, {
                              number: e.target.value.replace(/\D/g, '').slice(0, 11),
                            })
                          }
                          placeholder="017XXXXXXXX"
                          className={`${inputClass} font-mono tabular-nums`}
                        />
                        {!phoneValid && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400">
                            {lang === 'bn'
                              ? '013–019 দিয়ে ১১ সংখ্যার নম্বর দিন'
                              : 'Enter 11 digits starting with 013–019'}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                          {lang === 'bn' ? 'অ্যাকাউন্ট ধরন' : 'Account Type'}
                        </label>
                        <WhiteSelectSheet
                          lang={lang}
                          title={lang === 'bn' ? 'অ্যাকাউন্ট ধরন' : 'Select Account Type'}
                          value={acc.type}
                          options={MFS_TYPE_OPTIONS[lang]}
                          onChange={(val) =>
                            handleUpdateMobileAccount(acc.id, {
                              type: val as MobileBankingAccountType,
                            })
                          }
                          buttonClassName="min-h-[44px] rounded-lg px-3.5 text-sm font-normal"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                          {lang === 'bn' ? 'নির্দেশনা (ঐচ্ছিক)' : 'Customer Instruction (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={acc.instruction || ''}
                          onChange={(e) =>
                            handleUpdateMobileAccount(acc.id, { instruction: e.target.value })
                          }
                          placeholder={
                            lang === 'bn'
                              ? 'যেমন: সেন্ড মানি করে TrxID ও আপনার নম্বর দিন'
                              : 'e.g., Send Money and enter your TrxID below'
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            <button
              type="button"
              onClick={handleAddMobileAccount}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {lang === 'bn' ? 'মোবাইল ব্যাংকিং অ্যাকাউন্ট যোগ করুন' : 'Add Mobile Banking Account'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 5. Card / Bank Transfer Accounts */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={iconTintStyle}
              >
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'কার্ড / ব্যাংক ট্রান্সফার' : 'Card / Bank Transfer'}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'ব্যাংক নাম, অ্যাকাউন্ট নাম/নম্বর, ব্রাঞ্চ ও রাউটিং নম্বর যুক্ত করুন।'
                    : 'Configure bank transfer accounts shown to customers at checkout.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={bankPaymentEnabled}
              aria-label={lang === 'bn' ? 'ব্যাংক ট্রান্সফার চালু/বন্ধ' : 'Toggle Bank Transfer'}
              onClick={() => {
                setBankPaymentEnabled((v) => !v);
                setSavedNotice(false);
              }}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                bankPaymentEnabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  bankPaymentEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="space-y-3">
            {bankAccounts.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'এখনো কোনো ব্যাংক অ্যাকাউন্ট যোগ করা হয়নি।'
                  : 'No bank transfer accounts added yet.'}
              </div>
            ) : (
              bankAccounts.map((bank, idx) => (
                <div
                  key={bank.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {bank.bank_name.trim() ||
                        (lang === 'bn' ? `ব্যাংক অ্যাকাউন্ট #${idx + 1}` : `Bank Account #${idx + 1}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveBankAccount(bank.id)}
                      aria-label={lang === 'bn' ? 'ব্যাংক অ্যাকাউন্ট মুছুন' : 'Remove bank account'}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'ব্যাংকের নাম' : 'Bank Name'}
                      </label>
                      <input
                        type="text"
                        value={bank.bank_name}
                        onChange={(e) =>
                          handleUpdateBankAccount(bank.id, { bank_name: e.target.value })
                        }
                        placeholder={lang === 'bn' ? 'যেমন: ডাচ-বাংলা ব্যাংক' : 'e.g., Dutch-Bangla Bank'}
                        className={inputClass}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'অ্যাকাউন্ট হোল্ডারের নাম' : 'Account Name'}
                      </label>
                      <input
                        type="text"
                        value={bank.account_name}
                        onChange={(e) =>
                          handleUpdateBankAccount(bank.id, { account_name: e.target.value })
                        }
                        placeholder={lang === 'bn' ? 'যেমন: আপনার দোকানের নাম' : 'e.g., Vexiso Enterprise'}
                        className={inputClass}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'অ্যাকাউন্ট নম্বর' : 'Account Number'}
                      </label>
                      <input
                        type="text"
                        value={bank.account_number}
                        onChange={(e) =>
                          handleUpdateBankAccount(bank.id, { account_number: e.target.value })
                        }
                        placeholder="101.110.0001234"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'ব্রাঞ্চ' : 'Branch'}
                      </label>
                      <input
                        type="text"
                        value={bank.branch || ''}
                        onChange={(e) =>
                          handleUpdateBankAccount(bank.id, { branch: e.target.value })
                        }
                        placeholder={lang === 'bn' ? 'যেমন: মতিঝিল ব্রাঞ্চ' : 'e.g., Motijheel Branch'}
                        className={inputClass}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'রাউটিং নম্বর (ঐচ্ছিক)' : 'Routing Number (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={bank.routing_number || ''}
                        onChange={(e) =>
                          handleUpdateBankAccount(bank.id, { routing_number: e.target.value })
                        }
                        placeholder="090270000"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        {lang === 'bn' ? 'নির্দেশনা (ঐচ্ছিক)' : 'Transfer Instruction (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={bank.instruction || ''}
                        onChange={(e) =>
                          handleUpdateBankAccount(bank.id, { instruction: e.target.value })
                        }
                        placeholder={
                          lang === 'bn'
                            ? 'যেমন: ট্রান্সফারের পর রেফারেন্স নম্বর দিন'
                            : 'e.g., Share deposit slip / reference ID'
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}

            <button
              type="button"
              onClick={handleAddBankAccount}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'ব্যাংক অ্যাকাউন্ট যোগ করুন' : 'Add Bank Account'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6. Advance Payment Discount (Master Toggle DEFAULT OFF) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={iconTintStyle}
              >
                <Percent className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.payments.discountTitle}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'চালু করলে ও ছাড়ের পরিমাণ > ০ হলেই কেবল স্টোরফ্রন্টে অগ্রিম পেমেন্ট ডিসকাউন্ট দেখাবে।'
                    : 'Only shown on your storefront when this toggle is ON and discount amount is greater than 0.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={advancePaymentEnabled}
              aria-label={t.payments.discountTitle}
              onClick={() => {
                setAdvancePaymentEnabled((v) => !v);
                setSavedNotice(false);
              }}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                advancePaymentEnabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  advancePaymentEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {advancePaymentEnabled ? (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg max-w-sm">
                {(
                  [
                    { id: 'fixed', label: t.payments.discountFixed },
                    { id: 'percentage', label: t.payments.discountPercent },
                  ] as Array<{ id: 'fixed' | 'percentage'; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAdvanceDiscountType(opt.id);
                      if (Number(advanceDiscountAmount || 0) === 0) {
                        setAdvanceDiscountAmount(opt.id === 'fixed' ? '30' : '3');
                      }
                      setSavedNotice(false);
                    }}
                    className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      advanceDiscountType === opt.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-full sm:w-52 space-y-1.5">
                  <label
                    htmlFor="disc-val"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    {t.payments.discountValue} ({advanceDiscountType === 'fixed' ? '৳' : '%'})
                  </label>
                  <input
                    id="disc-val"
                    type="number"
                    min={0}
                    max={advanceDiscountType === 'percentage' ? 50 : 5000}
                    value={advanceDiscountAmount}
                    onChange={(e) => {
                      setAdvanceDiscountAmount(e.target.value);
                      setSavedNotice(false);
                    }}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                {discountExample && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 sm:mt-5 font-mono tabular-nums">
                    {lang === 'bn'
                      ? `উদাহরণ: ৳১,০০০ অর্ডারে ${discountExample.off} ছাড় → পেমেন্ট ${discountExample.final}`
                      : `Example: ৳1,000 order gets ${discountExample.off} off → customer pays ${discountExample.final}`}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              {lang === 'bn'
                ? 'বর্তমানে বন্ধ আছে — স্টোরফ্রন্টে কোনো অগ্রিম পেমেন্ট ডিসকাউন্ট দেখানো হবে না।'
                : 'Currently OFF — no advance payment discount will appear on your storefront.'}
            </p>
          )}
        </div>
      </div>

      {/* 7. Collapsible Advanced Auto-Verify / Official Gateway API */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden shadow-2xs"
        style={cardAccentStyle}
      >
        <div className="h-[3px] w-full" style={topBarStyle} />
        <button
          type="button"
          onClick={() => setShowAdvancedGateways((v) => !v)}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={iconTintStyle}
            >
              <Webhook className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'bn'
                    ? 'অ্যাডভান্সড অটো-ভেরিফাই / অফিসিয়াল গেটওয়ে API'
                    : 'Advanced Auto-Verify / Official Gateway API'}
                </h2>
                {config.advance_enabled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                    <CheckCircle2 className="w-3 h-3" />
                    {lang === 'bn' ? 'সক্রিয়' : 'Active'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'UddoktaPay, Android SMS Auto-Verify, SSLCommerz, aamarPay বা bKash Tokenized API সংযুক্ত করুন'
                  : 'Optional webhook/API integration for UddoktaPay, SMS Verify, SSLCommerz, aamarPay, or bKash API'}
              </p>
            </div>
          </div>

          {showAdvancedGateways ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {showAdvancedGateways && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-5">
            <div className="flex items-start justify-between gap-4 pt-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.payments.advanceTitle}
                  </p>
                  {!validation.valid && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn' ? 'তথ্য পূরণ না করা পর্যন্ত লকড' : 'Locked until verified'}
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.payments.advanceDesc}</p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={config.advance_enabled}
                aria-disabled={!validation.valid && !config.advance_enabled}
                onClick={handleToggleAdvanceGateway}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  config.advance_enabled
                    ? 'bg-teal-700 cursor-pointer'
                    : validation.valid
                      ? 'bg-slate-300 dark:bg-slate-600 cursor-pointer'
                      : 'bg-slate-200 dark:bg-slate-700 opacity-60 cursor-not-allowed'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    config.advance_enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {!validation.valid ? (
              <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">{t.payments.lockBannerTitle}</p>
                  <p className="text-amber-800 dark:text-amber-300">
                    {lang === 'bn' ? validation.reasonBn : validation.reasonEn}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'তথ্য যাচাই সফল হয়েছে! আপনি এখন উপরে অ্যাডভান্স গেটওয়ে চালু করতে পারবেন।'
                    : 'Credentials validated. You can now switch the gateway toggle ON above.'}
                </span>
              </div>
            )}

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
                        ? 'border-teal-600 bg-teal-50/40 dark:bg-teal-950/30'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        className={`w-4 h-4 ${
                          active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500'
                        }`}
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {m.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {m.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {config.advance_mode === 'manual_mfs' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="mfs-bkash"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="mfs-nagad"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            )}

            {config.advance_mode === 'personal_auto' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t.payments.provider}
                  </label>
                  <WhiteSelectSheet
                    lang={lang}
                    title={t.payments.provider}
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
                  <label
                    htmlFor="auto-apikey"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auto-webhook"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            )}

            {config.advance_mode === 'official_gateway' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t.payments.provider}
                  </label>
                  <WhiteSelectSheet
                    lang={lang}
                    title={t.payments.provider}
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
                  <label
                    htmlFor="gw-store"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="gw-apikey"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
