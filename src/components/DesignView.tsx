import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Globe,
  ImagePlus,
  Layers,
  Lock,
  Megaphone,
  MessageCircle,
  Palette,
  Save,
} from 'lucide-react';
import {
  COPY,
  getSubCategoriesForMainCategories,
  parseStoreCategories,
  serializeStoreCategories,
} from '../lib/i18n';
import { getContrastTextColor } from '../lib/colorUtils';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import { formatSupabaseError, updateSellerStore } from '../lib/supabase';
import {
  getStorefrontSettings,
  Language,
  normalizePaymentConfig,
  StoreRecord,
  StoreThemeId,
} from '../types/vexiso';
import { CategoryMultiSelect } from './CategoryMultiSelect';

interface DesignViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
}

const BRAND_PRESETS = [
  '#0F766E', // Vexiso Teal
  '#E11D48', // Crimson Commerce
  '#EA580C', // Daraz Tangerine
  '#1D4ED8', // Royal Blue
  '#111827', // Monochrome Slate
  '#15803D', // Heritage Green
];

const THEMES: Array<{
  id: StoreThemeId;
  name: string;
  descEn: string;
  descBn: string;
  requiresUpgrade: boolean;
  previewBg: string;
  previewAccent: string;
}> = [
  {
    id: 'daraz_modern_v1',
    name: 'Daraz Modern v1',
    descEn: 'High-conversion Bangladeshi marketplace grid with flash sale strip & fast COD checkout.',
    descBn: 'হাই-কনভার্শন বাংলাদেশি মার্কেটপ্লেস গ্রিড, ফ্ল্যাশ সেল ও দ্রুত COD চেকআউট।',
    requiresUpgrade: false,
    previewBg: 'bg-slate-50',
    previewAccent: 'bg-orange-500',
  },
  {
    id: 'minimal_fashion_v2',
    name: 'Minimal Fashion v2',
    descEn: 'Editorial lookbook typography and spacious imagery built for apparel & beauty.',
    descBn: 'পোশাক ও বিউটি ব্র্যান্ডের জন্য মিনিমাল এডিটোরিয়াল লুকবুক লেআউট।',
    requiresUpgrade: true,
    previewBg: 'bg-stone-50',
    previewAccent: 'bg-stone-900',
  },
  {
    id: 'dark_gadget_v3',
    name: 'Dark Gadget v3',
    descEn: 'High-contrast dark tech storefront with specification tables for electronics & audio.',
    descBn: 'ইলেকট্রনিক্স ও গ্যাজেট দোকানের জন্য আধুনিক ডার্ক টেক স্টোরফ্রন্ট।',
    requiresUpgrade: true,
    previewBg: 'bg-slate-900',
    previewAccent: 'bg-teal-400',
  },
];

export function DesignView({ store, lang, onStoreUpdated }: DesignViewProps) {
  const t = COPY[lang];
  const isStarter = (store.plan || 'starter') === 'starter';
  const initialSf = getStorefrontSettings(store);

  const [name, setName] = useState(store.name || '');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => {
    const parsed = parseStoreCategories(store.category);
    return parsed.length > 0 ? parsed : ['Electronics & Gadgets'];
  });
  const [logoUrl, setLogoUrl] = useState(store.logo_url || '');
  const [bannerUrl, setBannerUrl] = useState(store.banner_url || '');
  const [primaryColor, setPrimaryColor] = useState(store.primary_color || '#0F766E');
  const [customDomain, setCustomDomain] = useState(store.custom_domain || '');
  const [theme, setTheme] = useState<StoreThemeId>(store.theme || 'daraz_modern_v1');

  const [announcementEnabled, setAnnouncementEnabled] = useState(initialSf.announcement_enabled);
  const [announcementText, setAnnouncementText] = useState(initialSf.announcement_text);
  const [whatsappNumber, setWhatsappNumber] = useState(initialSf.whatsapp_number);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    if (kind === 'logo') setUploadingLogo(true);
    else setUploadingBanner(true);

    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: kind === 'logo' ? 400 : 1280,
        maxHeight: kind === 'logo' ? 400 : 640,
        targetMaxKB: kind === 'logo' ? 50 : 80,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'branding');
      if (kind === 'logo') setLogoUrl(uploaded.url);
      else setBannerUrl(uploaded.url);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      if (kind === 'logo') {
        setUploadingLogo(false);
        if (logoInputRef.current) logoInputRef.current.value = '';
      } else {
        setUploadingBanner(false);
        if (bannerInputRef.current) bannerInputRef.current.value = '';
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(false);

    if (!name.trim()) {
      setErrorMsg(lang === 'bn' ? 'দোকানের নাম ফাঁকা রাখা যাবে না।' : 'Store name is required.');
      return;
    }
    if (selectedCategories.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'কমপক্ষে ১টি ব্যবসার ক্যাটাগরি নির্বাচন করুন।'
          : 'Please select at least 1 business category.'
      );
      return;
    }

    const existingPayCfg = normalizePaymentConfig(store.payment_config);
    const updatedPayCfg = {
      ...existingPayCfg,
      storefront: {
        ...existingPayCfg.storefront,
        announcement_enabled: announcementEnabled,
        announcement_text: announcementText.trim(),
        whatsapp_number: whatsappNumber.replace(/[^\d+]/g, ''),
      },
    };

    setSaving(true);
    try {
      const patch: Partial<StoreRecord> = {
        name: name.trim(),
        category: serializeStoreCategories(selectedCategories),
        logo_url: logoUrl || null,
        banner_url: bannerUrl || null,
        primary_color: primaryColor,
        theme: isStarter ? 'daraz_modern_v1' : theme,
        announcement_bar: announcementEnabled ? announcementText.trim() : '',
        whatsapp_number: whatsappNumber.replace(/[^\d+]/g, '') || null,
        payment_config: updatedPayCfg,
      };
      if (!isStarter) {
        patch.custom_domain = customDomain.trim() || null;
      }

      const updated = await updateSellerStore(store.id, patch);
      onStoreUpdated(updated);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {lang === 'bn' ? 'দোকান ডিজাইন ও সেটিংস' : 'Store Design & Settings'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'এখানে যেকোনো পরিবর্তন সেভ করলেই সাথে সাথে আপনার লাইভ দোকানে আপডেট হবে'
              : 'Every change saved here instantly updates your live customer storefront'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingLogo || uploadingBanner}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {saving
              ? lang === 'bn'
                ? 'সেভ হচ্ছে...'
                : 'Saving...'
              : t.design.saveDesign}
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
          <span>{t.design.savedSuccess}</span>
        </div>
      )}

      {/* Dedicated Manage Store Categories Card (Unlimited) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn' ? 'দোকানের ক্যাটাগরি পরিচালনা করুন' : 'Manage Store Categories'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'যতগুলো ইচ্ছা মেইন ক্যাটাগরি যোগ বা বাদ দিন — পণ্য যোগ করার সময় সাব-ক্যাটাগরি অটো আপডেট হবে।'
                  : 'Add or remove as many main categories as you want — product sub-categories update automatically.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold">
            {getSubCategoriesForMainCategories(selectedCategories).reduce(
              (sum, g) => sum + g.subCategories.length,
              0
            )}{' '}
            {lang === 'bn' ? 'টি সাব-ক্যাটাগরি চালু আছে' : 'sub-categories unlocked'}
          </span>
        </div>

        <CategoryMultiSelect
          id="design-store-category"
          selected={selectedCategories}
          onChange={setSelectedCategories}
          lang={lang}
          label={lang === 'bn' ? 'সক্রিয় মেইন ক্যাটাগরিসমূহ' : 'Enabled Main Categories'}
        />
      </div>

      {/* Brand Identity & Media */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Store Info, WhatsApp, Brand Color, Domain */}
          <div className="lg:col-span-6 space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="design-name" className="block text-sm font-medium text-slate-700">
                {t.design.storeName}
              </label>
              <input
                id="design-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            {/* WhatsApp Support Number */}
            <div className="space-y-1.5">
              <label
                htmlFor="design-whatsapp"
                className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <span>
                  {lang === 'bn' ? 'হোয়াটসঅ্যাপ সাপোর্ট নম্বর' : 'WhatsApp Contact Number'}
                </span>
              </label>
              <input
                id="design-whatsapp"
                type="tel"
                inputMode="numeric"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'আপনার লাইভ দোকানে ফ্লোটিং WhatsApp বাটন দেখাবে যাতে কাস্টমার সরাসরি মেসেজ করতে পারে।'
                  : 'Enables the floating WhatsApp chat button on your live storefront so buyers can message you directly.'}
              </p>
            </div>

            {/* Primary Brand Color Picker */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-slate-500" />
                <span>{t.design.brandColor}</span>
              </label>
              <div className="flex items-center gap-2.5 flex-wrap">
                {BRAND_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setPrimaryColor(hex)}
                    aria-label={`Select color ${hex}`}
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-transform cursor-pointer ${
                      primaryColor.toLowerCase() === hex.toLowerCase()
                        ? 'scale-105 ring-2 ring-offset-2 ring-slate-900 border-white'
                        : 'border-slate-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  >
                    {primaryColor.toLowerCase() === hex.toLowerCase() && (
                      <Check
                        className="w-4 h-4"
                        style={{ color: getContrastTextColor(hex) }}
                      />
                    )}
                  </button>
                ))}
                <label className="inline-flex items-center gap-2 min-h-[38px] px-3 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-700 uppercase">
                    {primaryColor}
                  </span>
                </label>
              </div>
            </div>

            {/* Custom Domain (Locked on Starter) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="design-domain"
                  className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
                >
                  <Globe className="w-4 h-4 text-slate-500" />
                  <span>{t.design.customDomain}</span>
                </label>
                {isStarter && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                    <Lock className="w-3 h-3" />
                    {t.design.upgradeBadge}
                  </span>
                )}
              </div>
              <input
                id="design-domain"
                type="text"
                disabled={isStarter}
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
                placeholder={t.design.customDomainPlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {isStarter && (
                <p className="text-xs text-slate-500">{t.design.domainLockedHint}</p>
              )}
            </div>
          </div>

          {/* Right Column: Announcement Bar + Logo & Banner */}
          <div className="lg:col-span-6 space-y-5">
            {/* Announcement Bar Control */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-teal-700" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lang === 'bn' ? 'স্টোর অ্যানাউন্সমেন্ট বার' : 'Store Announcement Bar'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {lang === 'bn'
                        ? 'দোকানের একদম উপরে অফার বা ডেলিভারি বার্তা দেখান'
                        : 'Show a slim offer or delivery notice at the top of your storefront'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={announcementEnabled}
                  onClick={() => setAnnouncementEnabled((v) => !v)}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                    announcementEnabled ? 'bg-teal-700' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      announcementEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {announcementEnabled && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: সারা বাংলাদেশে ক্যাশ অন ডেলিভারি · ৩ দিনের মধ্যে হোম ডেলিভারি'
                        : 'e.g., Cash on Delivery across Bangladesh — Fast Home Delivery'
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                  {announcementText.trim() && (
                    <div
                      className="px-3 py-1.5 rounded-md text-[11px] font-medium text-center truncate border border-slate-200/60"
                      style={{
                        backgroundColor: primaryColor,
                        color: getContrastTextColor(primaryColor),
                      }}
                    >
                      {announcementText}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Logo */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                {t.design.logoLabel}
              </label>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt="Store logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'logo')}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {uploadingLogo
                      ? lang === 'bn'
                        ? 'কম্প্রেস হচ্ছে...'
                        : 'Compressing...'
                      : t.design.uploadLogo}
                  </span>
                </button>
              </div>
            </div>

            {/* Banner */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                {t.design.bannerLabel}
              </label>
              <div className="aspect-video w-full rounded-xl border border-slate-200 bg-slate-100 overflow-hidden relative">
                <img
                  src={bannerUrl || '/src/assets/images/default_store_banner_1796274738958.jpg'}
                  alt="Store hero banner preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-slate-950/70 to-transparent flex justify-end">
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'banner')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingBanner}
                    onClick={() => bannerInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-900 bg-white/95 hover:bg-white rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {uploadingBanner
                        ? lang === 'bn'
                          ? 'কম্প্রেস হচ্ছে...'
                          : 'Compressing...'
                        : t.design.uploadBanner}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Theme Selector */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">{t.design.themeTitle}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {THEMES.map((item) => {
            const locked = item.requiresUpgrade && isStarter;
            const selected = theme === item.id;

            return (
              <div
                key={item.id}
                className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors ${
                  selected ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div
                    className={`h-24 rounded-lg border border-slate-200/80 p-3 flex flex-col justify-between ${item.previewBg}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-12 h-2.5 rounded-xs ${item.previewAccent}`} />
                      <div className="w-6 h-2 rounded-xs bg-slate-300/60" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="h-9 rounded-xs bg-slate-300/40" />
                      <div className="h-9 rounded-xs bg-slate-300/40" />
                      <div className="h-9 rounded-xs bg-slate-300/40" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-semibold text-sm text-slate-900">
                        {item.name}
                      </h3>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md whitespace-nowrap">
                          <Lock className="w-3 h-3" />
                          {t.design.upgradeRequired}
                        </span>
                      ) : selected ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md whitespace-nowrap">
                          <Check className="w-3 h-3" />
                          {t.design.activeTheme}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {lang === 'bn' ? item.descBn : item.descEn}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={locked || selected}
                  onClick={() => setTheme(item.id)}
                  className={`w-full min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    selected
                      ? 'bg-teal-50 text-teal-800 cursor-default'
                      : locked
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                  }`}
                >
                  {selected
                    ? t.design.activeTheme
                    : locked
                      ? t.design.upgradeRequired
                      : t.design.selectTheme}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </form>
  );
}
