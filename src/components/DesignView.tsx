import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  Layers,
  LayoutList,
  Link2,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  Save,
  Send,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { cacheLastStoreColor } from '../lib/branding';
import {
  getContrastTextColor,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import {
  COPY,
  getCategoryLabel,
  getSubCategoriesForMainCategories,
  parseStoreCategories,
  serializeStoreCategories,
} from '../lib/i18n';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  extractStoreSlug,
  sanitizeStoreSlug,
  STORE_SUBDOMAIN_SUFFIX,
  STOREFRONT_BASE_URL,
} from '../lib/storeUrl';
import {
  checkAndResolveAvailableStoreSlug,
  deleteStorageFilesByUrls,
  formatSupabaseError,
  updateSellerStore,
} from '../lib/supabase';
import {
  getStorefrontSettings,
  HomepageSectionId,
  HomepageSectionItem,
  Language,
  normalizePaymentConfig,
  normalizeSectionOrder,
  normalizeSupportLinks,
  parseCustomCategoriesField,
  StoreRecord,
  StoreThemeId,
  SupportLinksConfig,
} from '../types/vexiso';
import { CategoryMultiSelect } from './CategoryMultiSelect';
import { MarketingPixelsCard, TrackingPixelsValue } from './MarketingPixelsCard';

interface DesignViewProps {
  store: StoreRecord;
  lang: Language;
  onStoreUpdated: (updated: StoreRecord) => void;
  onErrorToast?: (title: string, message: string) => void;
}

const SECTION_LABELS: Record<
  HomepageSectionId,
  { en: string; bn: string; descEn: string; descBn: string }
> = {
  hero_banner: {
    en: 'Hero Banner',
    bn: 'হিরো ব্যানার',
    descEn: 'Top full-width store cover & promo banner',
    descBn: 'স্টোরের ওপরের প্রধান ব্যানার ও অফার স্লাইড',
  },
  flash_sale: {
    en: 'Flash Sale',
    bn: 'ফ্ল্যাশ সেল',
    descEn: 'Time-limited discounted flash deal products',
    descBn: 'বিশেষ ছাড় ও ফ্ল্যাশ ডিল প্রোডাক্ট সেকশন',
  },
  categories: {
    en: 'Categories',
    bn: 'ক্যাটাগরি',
    descEn: 'Quick category icons & browse pills',
    descBn: 'দোকানের বিভিন্ন ক্যাটাগরি ফিল্টার লিস্ট',
  },
  top_selling: {
    en: 'Top Selling',
    bn: 'বেস্ট সেলিং',
    descEn: 'Most popular & best-selling store items',
    descBn: 'সবচেয়ে বেশি বিক্রি হওয়া জনপ্রিয় পণ্যসমূহ',
  },
  just_for_you: {
    en: 'Just For You',
    bn: 'আপনার জন্য',
    descEn: 'Personalized product discovery grid',
    descBn: 'কাস্টমারের জন্য সম্পূর্ণ প্রোডাক্ট গ্রিড',
  },
};

const BRAND_PRESETS = [
  '#0F766E', // Vexiso Teal
  '#E11D48', // Crimson Commerce
  '#EA580C', // Vexiso Tangerine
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
    id: 'vexiso_commerce_v1',
    name: 'Vexiso Commerce v1',
    descEn: 'High-conversion Bangladeshi storefront grid with flash deals & fast checkout.',
    descBn: 'ফ্ল্যাশ ডিল ও দ্রুত চেকআউটসহ হাই-কনভার্শন বাংলাদেশি স্টোরফ্রন্ট গ্রিড।',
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

function getInitialStoreCategories(store: StoreRecord): string[] {
  const fromCustom = parseCustomCategoriesField(store.custom_categories);
  if (fromCustom.length > 0) return fromCustom;
  const fromCategory = parseStoreCategories(store.category);
  return fromCategory.length > 0 ? fromCategory : ['Electronics & Gadgets'];
}

export function DesignView({ store, lang, onStoreUpdated, onErrorToast }: DesignViewProps) {
  const t = COPY[lang];
  const isStarter = (store.plan || 'starter') === 'starter';
  const initialSf = getStorefrontSettings(store);

  const [name, setName] = useState(store.name || '');
  const [slugInput, setSlugInput] = useState(() =>
    extractStoreSlug(store.subdomain, store.name)
  );
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [slugAutoNote, setSlugAutoNote] = useState<string | null>(null);
  const [tagline, setTagline] = useState(store.tagline || '');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() =>
    getInitialStoreCategories(store)
  );
  const [customCategoryDraft, setCustomCategoryDraft] = useState('');

  const [logoUrl, setLogoUrl] = useState(store.logo_url || '');
  const [bannerUrl, setBannerUrl] = useState(store.banner_url || '');
  const [primaryColor, setPrimaryColor] = useState(store.primary_color || '#0F766E');
  const [customDomain, setCustomDomain] = useState(store.custom_domain || '');
  const initialSupport = normalizeSupportLinks(store);
  const [theme, setTheme] = useState<StoreThemeId>(() => {
    const raw = store.theme_id || store.theme;
    return raw === 'minimal_fashion_v2' || raw === 'dark_gadget_v3'
      ? raw
      : 'vexiso_commerce_v1';
  });

  const [announcementEnabled, setAnnouncementEnabled] = useState(
    initialSf.announcement_enabled && Boolean(initialSf.announcement_text.trim())
  );
  const [announcementText, setAnnouncementText] = useState(initialSf.announcement_text);

  const [supportPhone, setSupportPhone] = useState(initialSupport.support_phone);
  const [whatsappNumber, setWhatsappNumber] = useState(
    initialSupport.whatsapp || initialSf.whatsapp_number
  );
  const [facebookUrl, setFacebookUrl] = useState(initialSupport.facebook);
  const [messengerLink, setMessengerLink] = useState(initialSupport.messenger);
  const [supportEmail, setSupportEmail] = useState(
    initialSupport.support_email || store.support_email || ''
  );
  const [telegramLink, setTelegramLink] = useState(initialSupport.telegram);
  const [address, setAddress] = useState(store.address || '');

  const [deliveryInsideDhaka, setDeliveryInsideDhaka] = useState(
    String(initialSf.delivery_inside_dhaka)
  );
  const [deliveryOutsideDhaka, setDeliveryOutsideDhaka] = useState(
    String(initialSf.delivery_outside_dhaka)
  );

  const existingPayCfgInit = normalizePaymentConfig(store.payment_config);
  const [sectionOrder, setSectionOrder] = useState<HomepageSectionItem[]>(() =>
    normalizeSectionOrder(store.section_order ?? existingPayCfgInit.storefront?.section_order)
  );
  const [autoWelcomeMessage, setAutoWelcomeMessage] = useState(
    store.auto_welcome_message ?? existingPayCfgInit.storefront?.auto_welcome_message ?? ''
  );
  const [trackingPixels, setTrackingPixels] = useState<TrackingPixelsValue>(() => ({
    fb_pixel_id:
      store.store_pixel_id ?? existingPayCfgInit.marketing?.fb_pixel_id ?? '',
    tiktok_pixel_id:
      store.tiktok_pixel_id ?? existingPayCfgInit.marketing?.tiktok_pixel_id ?? '',
    ga4_measurement_id:
      store.ga4_measurement_id ??
      existingPayCfgInit.marketing?.ga4_measurement_id ??
      existingPayCfgInit.marketing?.google_tag_id ??
      '',
    gtm_container_id:
      store.gtm_container_id ?? existingPayCfgInit.marketing?.gtm_container_id ?? '',
    custom_pixel_code:
      store.custom_pixel_code ?? existingPayCfgInit.marketing?.custom_pixel_code ?? '',
  }));

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [bannerLoadFailed, setBannerLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [settingsSubSection, setSettingsSubSection] = useState<'marketing_pixels' | null>(null);

  const { goBack } = useBackNav();
  useBackLayer(
    settingsSubSection === 'marketing_pixels',
    () => setSettingsSubSection(null),
    { settingsSubSection: 'marketing_pixels' }
  );

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const savedLogoRef = useRef<string>(store.logo_url || '');
  const savedBannerRef = useRef<string>(store.banner_url || '');

  const previewSlug = sanitizeStoreSlug(slugInput) || 'your-store';
  const previewSubdomain = `${previewSlug}${STORE_SUBDOMAIN_SUFFIX}`;
  const previewStoreUrl = `${STOREFRONT_BASE_URL}/?store=${encodeURIComponent(previewSlug)}`;

  const saveBtnContrast = getContrastTextColor(primaryColor);
  const saveBtnIsLight = isLightHexColor(primaryColor);

  const handleSlugChange = (raw: string) => {
    const cleaned = raw
      .toLowerCase()
      .replace(/^https?:\/\//i, '')
      .replace(/\.vexiso\.com$/i, '')
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-{2,}/g, '-')
      .slice(0, 40);
    setSlugInput(cleaned);
    setSlugManuallyEdited(true);
    setSlugAutoNote(null);
    setSavedNotice(false);
  };

  const handleAddCustomCategory = () => {
    const clean = customCategoryDraft.trim();
    if (!clean) return;
    if (selectedCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCustomCategoryDraft('');
      return;
    }
    setSelectedCategories((prev) => [...prev, clean]);
    setCustomCategoryDraft('');
    setSavedNotice(false);
  };

  const handleRemoveCategory = (cat: string) => {
    setSelectedCategories((prev) => prev.filter((item) => item !== cat));
    setSavedNotice(false);
  };

  const handleMoveSection = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sectionOrder.length) return;
    setSectionOrder((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
    setSavedNotice(false);
  };

  const handleToggleSectionVisible = (id: HomepageSectionId) => {
    setSectionOrder((prev) =>
      prev.map((item) => (item.id === id ? { ...item, visible: !item.visible } : item))
    );
    setSavedNotice(false);
  };

  const handleCopyPreviewUrl = async () => {
    try {
      await navigator.clipboard.writeText(previewStoreUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = previewStoreUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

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
        maxWidth: kind === 'logo' ? 400 : 1000,
        maxHeight: kind === 'logo' ? 400 : 640,
        targetMaxKB: kind === 'logo' ? 50 : 75,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'branding');
      if (kind === 'logo') {
        const previousTemp = logoUrl.trim();
        if (previousTemp && previousTemp !== savedLogoRef.current && previousTemp !== uploaded.url) {
          deleteStorageFilesByUrls([previousTemp]).catch(() => {});
        }
        setLogoLoadFailed(false);
        setLogoUrl(uploaded.url);
      } else {
        const previousTemp = bannerUrl.trim();
        if (previousTemp && previousTemp !== savedBannerRef.current && previousTemp !== uploaded.url) {
          deleteStorageFilesByUrls([previousTemp]).catch(() => {});
        }
        setBannerLoadFailed(false);
        setBannerUrl(uploaded.url);
      }
      setSavedNotice(false);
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

    const cleanName = name.trim();
    const cleanSlug = sanitizeStoreSlug(slugInput);

    if (!cleanName) {
      setErrorMsg(lang === 'bn' ? 'দোকানের নাম ফাঁকা রাখা যাবে না।' : 'Store name is required.');
      return;
    }
    if (cleanSlug.length < 3) {
      setErrorMsg(
        lang === 'bn'
          ? 'সাবডোমেইন প্রিফিক্স কমপক্ষে ৩ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা বা হাইফেন)।'
          : 'Subdomain prefix must be at least 3 characters (letters, numbers, or hyphens).'
      );
      return;
    }
    if (selectedCategories.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'কমপক্ষে ১টি দোকানের ক্যাটাগরি যোগ বা নির্বাচন করুন।'
          : 'Please add or select at least 1 store category.'
      );
      return;
    }

    const cleanEmail = supportEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক কাস্টমার কেয়ার ইমেইল ঠিকানা দিন।'
          : 'Please enter a valid customer care email address.'
      );
      return;
    }

    const insideVal = Math.max(0, Math.round(Number(deliveryInsideDhaka || 0)));
    const outsideVal = Math.max(0, Math.round(Number(deliveryOutsideDhaka || 0)));
    const cleanAnnouncement = announcementEnabled ? announcementText.trim() : '';
    const cleanSupportPhone = supportPhone.replace(/[^\d+\-\s]/g, '').trim();
    const cleanWhatsapp = whatsappNumber.replace(/[^\d+]/g, '');
    const resolvedCareWhatsapp = cleanWhatsapp || cleanSupportPhone.replace(/[^\d+]/g, '');
    const cleanSupportLinks: SupportLinksConfig = {
      support_phone: cleanSupportPhone,
      whatsapp: cleanWhatsapp,
      facebook: facebookUrl.trim(),
      messenger: messengerLink.trim(),
      support_email: cleanEmail,
      telegram: telegramLink.trim(),
    };

    // Deduplicate categories preserving order
    const cleanCategories: string[] = [];
    for (const raw of selectedCategories) {
      const c = raw.trim();
      if (c && !cleanCategories.some((x) => x.toLowerCase() === c.toLowerCase())) {
        cleanCategories.push(c);
      }
    }

    const cleanWelcomeMessage = autoWelcomeMessage.trim();
    const cleanStorePixelId = trackingPixels.fb_pixel_id.replace(/\D/g, '').trim();
    const cleanTiktokPixelId = trackingPixels.tiktok_pixel_id.trim();
    const cleanGa4Id = trackingPixels.ga4_measurement_id.trim();
    const cleanGtmId = trackingPixels.gtm_container_id.trim();
    const cleanCustomPixelCode = trackingPixels.custom_pixel_code.trim();

    const existingPayCfg = normalizePaymentConfig(store.payment_config);
    const updatedPayCfg = {
      ...existingPayCfg,
      support_links: cleanSupportLinks,
      marketing: {
        ...existingPayCfg.marketing,
        facebook_url: cleanSupportLinks.facebook || existingPayCfg.marketing?.facebook_url || '',
        fb_pixel_id: cleanStorePixelId,
        tiktok_pixel_id: cleanTiktokPixelId,
        ga4_measurement_id: cleanGa4Id,
        google_tag_id: cleanGa4Id || existingPayCfg.marketing?.google_tag_id || '',
        gtm_container_id: cleanGtmId,
        custom_pixel_code: cleanCustomPixelCode,
      },
      storefront: {
        ...existingPayCfg.storefront,
        announcement_enabled: announcementEnabled,
        announcement_text: announcementText.trim(),
        whatsapp_number: resolvedCareWhatsapp,
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        section_order: sectionOrder,
        auto_welcome_message: cleanWelcomeMessage,
      },
    };

    const finalLogoUrl = logoUrl.trim() || null;
    const finalBannerUrl = bannerUrl.trim() || null;

    setSaving(true);
    setSlugAutoNote(null);
    let attemptedSubdomain = `${cleanSlug}${STORE_SUBDOMAIN_SUFFIX}`;
    try {
      const resolved = await checkAndResolveAvailableStoreSlug(store.id, cleanSlug);
      attemptedSubdomain = resolved.subdomain;

      const patch: Partial<StoreRecord> & { slug?: string } = {
        name: cleanName,
        slug: resolved.slug,
        subdomain: resolved.subdomain,
        tagline: tagline.trim() || null,
        logo_url: finalLogoUrl,
        banner_url: finalBannerUrl,
        primary_color: primaryColor,
        category: serializeStoreCategories(cleanCategories),
        custom_categories: cleanCategories,
        whatsapp_number: resolvedCareWhatsapp || null,
        support_email: cleanEmail || null,
        support_links: cleanSupportLinks,
        address: address.trim() || null,
        announcement_text: cleanAnnouncement || null,
        announcement_bar: cleanAnnouncement,
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        section_order: sectionOrder,
        auto_welcome_message: cleanWelcomeMessage || null,
        store_pixel_id: cleanStorePixelId || null,
        tiktok_pixel_id: cleanTiktokPixelId || null,
        ga4_measurement_id: cleanGa4Id || null,
        gtm_container_id: cleanGtmId || null,
        custom_pixel_code: cleanCustomPixelCode || null,
        theme: isStarter ? 'vexiso_commerce_v1' : theme,
        theme_id: isStarter ? 'vexiso_commerce_v1' : theme,
        payment_config: updatedPayCfg,
      };

      if (!isStarter) {
        patch.custom_domain = customDomain.trim() || null;
      }

      const updated = await updateSellerStore(store.id, patch);

      // Delete old logo / banner files from Storage if replaced or removed
      const obsoleteStorageUrls: string[] = [];
      if (savedLogoRef.current && savedLogoRef.current !== (updated.logo_url || '')) {
        obsoleteStorageUrls.push(savedLogoRef.current);
      }
      if (savedBannerRef.current && savedBannerRef.current !== (updated.banner_url || '')) {
        obsoleteStorageUrls.push(savedBannerRef.current);
      }
      if (obsoleteStorageUrls.length > 0) {
        deleteStorageFilesByUrls(obsoleteStorageUrls).catch(() => {});
      }
      savedLogoRef.current = updated.logo_url || '';
      savedBannerRef.current = updated.banner_url || '';

      try {
        window.localStorage.removeItem('vexiso_store_slug');
        window.localStorage.removeItem('vexiso_active_store_slug');
      } catch {
        // ignore storage restrictions
      }
      cacheLastStoreColor(updated.primary_color || primaryColor);

      setSlugInput(extractStoreSlug(updated.subdomain, updated.name));
      setSlugManuallyEdited(false);
      if (resolved.wasAdjusted) {
        setSlugAutoNote(
          lang === 'bn'
            ? `"${cleanSlug}" আগে থেকেই অন্য দোকানে ব্যবহৃত হচ্ছে, তাই আপনার লিংক "${resolved.slug}" হিসেবে আপডেট হয়েছে।`
            : `"${cleanSlug}" was already taken, so your storefront slug was saved as "${resolved.slug}".`
        );
      }
      onStoreUpdated(updated);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      const rawErr = formatSupabaseError(err, lang);
      const displayErr = /duplicate key|unique constraint|subdomain/i.test(rawErr)
        ? lang === 'bn'
          ? `"${attemptedSubdomain}" সাবডোমেইনটি ইতিমধ্যে অন্য একটি দোকানে ব্যবহৃত হচ্ছে। অন্য একটি নাম চেষ্টা করুন।`
          : `The subdomain "${attemptedSubdomain}" is already taken by another store. Please choose a different slug.`
        : rawErr;
      setErrorMsg(displayErr);
      if (onErrorToast) {
        onErrorToast(
          lang === 'bn' ? 'দোকান সেটিংস সেভ করা যায়নি' : 'Could not save store settings',
          displayErr
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {lang === 'bn' ? 'দোকান সেটিংস ও ডিজাইন' : 'Store Settings & Design'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'আপনার দোকানের লিংক, ব্র্যান্ডিং, ক্যাটাগরি, কন্টাক্ট ও ডেলিভারি চার্জ এখান থেকেই কন্ট্রোল করুন'
              : 'Control your individual storefront link, branding, categories, customer care, and delivery charges'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingLogo || uploadingBanner}
          style={{
            backgroundColor: primaryColor,
            color: saveBtnContrast,
            boxShadow: `0 2px 10px ${hexToRgba(primaryColor, 0.28)}`,
            border: saveBtnIsLight
              ? `1px solid ${hexToRgba(primaryColor, 0.65)}`
              : '1px solid transparent',
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold hover:brightness-95 active:scale-[0.96] disabled:opacity-60 rounded-xl transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {saving
              ? lang === 'bn'
                ? 'সেভ হচ্ছে...'
                : 'Saving...'
              : lang === 'bn'
                ? 'সব সেটিংস সেভ করুন'
                : 'Save Store Settings'}
          </span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.design.savedSuccess}</span>
        </div>
      )}

      {/* 1. Store Identity, Subdomain & Tagline */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn' ? 'দোকানের পরিচয় ও নিজস্ব লিংক' : 'Store Identity & Storefront Link'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'দোকানের নাম, ইউনিক সাবডোমেইন ও ট্যাগলাইন সেট করুন'
                : 'Customize your store name, unique subdomain slug, and short tagline'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Store Name */}
          <div className="space-y-1.5">
            <label htmlFor="design-name" className="block text-sm font-medium text-slate-700">
              {t.design.storeName} <span className="text-rose-500">*</span>
            </label>
            <input
              id="design-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                if (!slugManuallyEdited) {
                  const synced = sanitizeStoreSlug(nextName);
                  if (synced) setSlugInput(synced);
                }
                setSlugAutoNote(null);
                setSavedNotice(false);
              }}
              placeholder={lang === 'bn' ? 'যেমন: দেশবাজার' : 'e.g., Desh Bajar'}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* Subdomain Prefix */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="design-subdomain" className="block text-sm font-medium text-slate-700">
                {lang === 'bn' ? 'দোকানের সাবডোমেইন প্রিফিক্স' : 'Store Subdomain Prefix'}{' '}
                <span className="text-rose-500">*</span>
              </label>
              {slugManuallyEdited && (
                <button
                  type="button"
                  onClick={() => {
                    setSlugManuallyEdited(false);
                    const synced = sanitizeStoreSlug(name);
                    if (synced) setSlugInput(synced);
                    setSavedNotice(false);
                  }}
                  className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'নামের সাথে সিঙ্ক' : 'Sync with Name'}
                </button>
              )}
            </div>
            <div className="flex items-stretch border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-teal-600/20 focus-within:border-teal-600">
              <input
                id="design-subdomain"
                type="text"
                required
                value={slugInput}
                onChange={(e) => handleSlugChange(e.target.value)}
                placeholder="deshbajar"
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm font-mono focus:outline-none"
              />
              <span className="px-3 bg-slate-50 border-l border-slate-200 flex items-center text-xs font-mono text-slate-500 whitespace-nowrap">
                {STORE_SUBDOMAIN_SUFFIX}
              </span>
            </div>
            {slugAutoNote && (
              <p className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                {slugAutoNote}
              </p>
            )}
          </div>

          {/* Tagline */}
          <div className="lg:col-span-2 space-y-1.5">
            <label
              htmlFor="design-tagline"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{lang === 'bn' ? 'দোকানের ট্যাগলাইন' : 'Store Tagline'}</span>
            </label>
            <input
              id="design-tagline"
              type="text"
              maxLength={140}
              value={tagline}
              onChange={(e) => {
                setTagline(e.target.value);
                setSavedNotice(false);
              }}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: শতভাগ অরিজিনাল পণ্য ও সারা বাংলাদেশে দ্রুত হোম ডেলিভারি'
                  : 'e.g., Authentic products with fast nationwide Cash on Delivery'
              }
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'আপনার কাস্টমার স্টোরফ্রন্টের হেডার ও ফুটারে দোকানের নামের নিচে দেখানো হবে।'
                : 'Displayed in your customer storefront header and footer.'}
            </p>
          </div>
        </div>

        {/* Live Storefront URL & Subdomain Preview Strip */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <Globe className="w-3.5 h-3.5 text-teal-600" />
                {previewSubdomain}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] font-medium text-emerald-700">
                {lang === 'bn' ? 'লাইভ স্টোর লিংক' : 'Live Customer URL'}
              </span>
            </div>
            <p className="text-xs font-mono text-slate-800 truncate">{previewStoreUrl}</p>
          </div>

          <button
            type="button"
            onClick={handleCopyPreviewUrl}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border active:scale-[0.96] transition-all duration-150 shrink-0 cursor-pointer ${
              copiedUrl
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>
              {copiedUrl
                ? lang === 'bn'
                  ? 'কপি হয়েছে'
                  : 'Copied!'
                : lang === 'bn'
                  ? 'লিংক কপি'
                  : 'Copy Link'}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Store Categories (Custom + Preset, synced to custom_categories & category) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn' ? 'দোকানের ক্যাটাগরি পরিচালনা করুন' : 'Manage Store Categories'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'নিজের পছন্দমতো কাস্টম ক্যাটাগরি যোগ করুন অথবা তালিকা থেকে বাছাই করুন — স্টোরফ্রন্টে সরাসরি দেখাবে।'
                  : 'Add your own custom categories or pick presets — synced directly to your storefront navigation.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold">
            {selectedCategories.length} {lang === 'bn' ? 'টি ক্যাটাগরি' : 'categories'} ·{' '}
            {getSubCategoriesForMainCategories(selectedCategories).reduce(
              (sum, g) => sum + g.subCategories.length,
              0
            )}{' '}
            {lang === 'bn' ? 'সাব-ক্যাটাগরি' : 'sub-categories'}
          </span>
        </div>

        {/* Add Custom Category Inline Input */}
        <div className="space-y-1.5">
          <label htmlFor="custom-category-input" className="block text-sm font-medium text-slate-700">
            {lang === 'bn' ? 'নিজস্ব কাস্টম ক্যাটাগরি যোগ করুন' : 'Add Custom Category'}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="custom-category-input"
              type="text"
              value={customCategoryDraft}
              onChange={(e) => setCustomCategoryDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomCategory();
                }
              }}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: উইন্টার কালেকশন, কম্বো অফার, গিফট বক্স...'
                  : 'e.g., Winter Collection, Combo Offers, Gift Box...'
              }
              className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
            <button
              type="button"
              onClick={handleAddCustomCategory}
              disabled={!customCategoryDraft.trim()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 active:scale-[0.96] disabled:opacity-40 rounded-lg transition-all duration-150 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
            </button>
          </div>
        </div>

        {/* Active Category Chips (Editable & Removable) */}
        {selectedCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg"
              >
                <span>{getCategoryLabel(cat, lang)}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(cat)}
                  aria-label={`Remove ${cat}`}
                  className="w-5 h-5 rounded-md flex items-center justify-center text-teal-700 hover:bg-teal-100 hover:text-teal-950 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Preset Category Multi-Select Picker */}
        <CategoryMultiSelect
          id="design-store-category"
          selected={selectedCategories}
          onChange={(next) => {
            setSelectedCategories(next);
            setSavedNotice(false);
          }}
          lang={lang}
          label={
            lang === 'bn'
              ? 'অথবা প্রিসেট ক্যাটাগরি তালিকা থেকে বাছাই করুন'
              : 'Or pick from preset categories'
          }
        />
      </div>

      {/* 3. Branding, Media (URL or Upload), Announcement Bar & Color */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn' ? 'ব্র্যান্ড কালার, লোগো, ব্যানার ও অ্যানাউন্সমেন্ট' : 'Brand Color, Logo, Banner & Announcement'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'ছবি আপলোড করুন অথবা সরাসরি ইমেজ লিংক (URL) পেস্ট করুন'
                : 'Upload optimized WebP images or paste direct image URLs for your storefront'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Primary Color, Announcement Bar, Custom Domain */}
          <div className="lg:col-span-6 space-y-5">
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
                    onClick={() => {
                      setPrimaryColor(hex);
                      setSavedNotice(false);
                    }}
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
                    onChange={(e) => {
                      setPrimaryColor(e.target.value);
                      setSavedNotice(false);
                    }}
                    className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-700 uppercase">
                    {primaryColor}
                  </span>
                </label>
              </div>
            </div>

            {/* Announcement Bar Control (`announcement_text`) */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-teal-700" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lang === 'bn' ? 'টপ অ্যানাউন্সমেন্ট বার' : 'Top Bar Announcement'}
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
                  onClick={() => {
                    setAnnouncementEnabled((v) => !v);
                    setSavedNotice(false);
                  }}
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
                    onChange={(e) => {
                      setAnnouncementText(e.target.value);
                      setSavedNotice(false);
                    }}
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
                onChange={(e) => {
                  setCustomDomain(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder={t.design.customDomainPlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {isStarter && (
                <p className="text-xs text-slate-500">{t.design.domainLockedHint}</p>
              )}
            </div>
          </div>

          {/* Right Column: Logo (URL + Upload) & Banner (URL + Upload) */}
          <div className="lg:col-span-6 space-y-5">
            {/* Logo */}
            <div className="space-y-2.5">
              <label htmlFor="design-logo-url" className="block text-sm font-medium text-slate-700">
                {t.design.logoLabel}
              </label>
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                  {logoUrl && !logoLoadFailed ? (
                    <img
                      src={logoUrl}
                      alt="Store logo"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoLoadFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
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
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 active:scale-[0.96] rounded-lg transition-all cursor-pointer disabled:opacity-60"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {uploadingLogo
                          ? lang === 'bn'
                            ? 'কম্প্রেস হচ্ছে...'
                            : 'Compressing...'
                          : t.design.uploadLogo}
                      </span>
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoUrl('');
                          setSavedNotice(false);
                        }}
                        className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'মুছুন' : 'Remove'}</span>
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="design-logo-url"
                      type="text"
                      value={logoUrl}
                      onChange={(e) => {
                        setLogoLoadFailed(false);
                        setLogoUrl(e.target.value);
                        setSavedNotice(false);
                      }}
                      placeholder={
                        lang === 'bn'
                          ? 'অথবা লোগোর সরাসরি ইমেজ URL পেস্ট করুন...'
                          : 'Or paste direct logo image URL (https://...)'
                      }
                      className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Banner */}
            <div className="space-y-2.5">
              <label htmlFor="design-banner-url" className="block text-sm font-medium text-slate-700">
                {t.design.bannerLabel}
              </label>
              <div className="aspect-video w-full rounded-xl border border-slate-200 bg-slate-100 overflow-hidden relative">
                <img
                  src={
                    bannerUrl && !bannerLoadFailed
                      ? bannerUrl
                      : '/src/assets/images/default_store_banner_1796274738958.jpg'
                  }
                  alt="Store hero banner preview"
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (bannerUrl && !bannerLoadFailed) {
                      setBannerLoadFailed(true);
                    }
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-slate-950/70 to-transparent flex items-center justify-end gap-2">
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'banner')}
                    className="hidden"
                  />
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setBannerUrl('');
                        setSavedNotice(false);
                      }}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900/75 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={uploadingBanner}
                    onClick={() => bannerInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-slate-900 bg-white/95 hover:bg-white rounded-lg transition-colors cursor-pointer disabled:opacity-60"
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
              <div className="relative">
                <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="design-banner-url"
                  type="text"
                  value={bannerUrl}
                  onChange={(e) => {
                    setBannerLoadFailed(false);
                    setBannerUrl(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder={
                    lang === 'bn'
                      ? 'অথবা ব্যানারের সরাসরি ইমেজ URL পেস্ট করুন...'
                      : 'Or paste direct banner image URL (https://...)'
                  }
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Customer Support & Social Links (For Storefront Footer) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn'
                ? 'কাস্টমার সাপোর্ট ও সোশ্যাল চ্যানেল'
                : 'Customer Support & Social Links'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'আপনার স্টোরফ্রন্টের ফুটার ও হেল্প বাটনে দেখানোর জন্য সাপোর্ট ও সোশ্যাল লিংক যোগ করুন'
                : 'Displayed on your customer storefront footer and quick support buttons'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Customer Care Phone Number */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-support-phone"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <Phone className="w-4 h-4 text-teal-600" />
              <span>
                {lang === 'bn' ? 'কাস্টমার কেয়ার ফোন নম্বর' : 'Customer Care Phone Number'}
              </span>
            </label>
            <input
              id="design-support-phone"
              type="tel"
              inputMode="tel"
              value={supportPhone}
              onChange={(e) => {
                setSupportPhone(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="017XXXXXXXX"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* WhatsApp Number */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-whatsapp"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপ নম্বর' : 'WhatsApp Number'}</span>
            </label>
            <input
              id="design-whatsapp"
              type="tel"
              inputMode="numeric"
              value={whatsappNumber}
              onChange={(e) => {
                setWhatsappNumber(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="017XXXXXXXX"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* Facebook Page URL */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-facebook"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <Globe className="w-4 h-4 text-blue-600" />
              <span>{lang === 'bn' ? 'ফেসবুক পেজ লিংক' : 'Facebook Page URL'}</span>
            </label>
            <input
              id="design-facebook"
              type="url"
              value={facebookUrl}
              onChange={(e) => {
                setFacebookUrl(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="https://facebook.com/yourpage"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* Messenger Link */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-messenger"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 text-indigo-600" />
              <span>{lang === 'bn' ? 'মেসেঞ্জার লিংক' : 'Messenger Link'}</span>
            </label>
            <input
              id="design-messenger"
              type="text"
              value={messengerLink}
              onChange={(e) => {
                setMessengerLink(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="https://m.me/yourpage"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* Support Email */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-support-email"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <Mail className="w-4 h-4 text-sky-600" />
              <span>{lang === 'bn' ? 'সাপোর্ট ইমেইল' : 'Support Email'}</span>
            </label>
            <input
              id="design-support-email"
              type="email"
              value={supportEmail}
              onChange={(e) => {
                setSupportEmail(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="support@yourstore.com"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* Telegram Username / Link */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-telegram"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <Send className="w-4 h-4 text-cyan-600" />
              <span>{lang === 'bn' ? 'টেলিগ্রাম ইউজারনেম / লিংক' : 'Telegram Username / Link'}</span>
            </label>
            <input
              id="design-telegram"
              type="text"
              value={telegramLink}
              onChange={(e) => {
                setTelegramLink(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="https://t.me/yourusername or @username"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {/* Physical Address */}
          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="design-address"
              className="text-sm font-medium text-slate-700 flex items-center gap-1.5"
            >
              <MapPin className="w-4 h-4 text-rose-600" />
              <span>
                {lang === 'bn' ? 'দোকানের ঠিকানা (ফুটারের জন্য)' : 'Store Physical Address (Footer)'}
              </span>
            </label>
            <textarea
              id="design-address"
              rows={2}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setSavedNotice(false);
              }}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: বাসা ১২, রোড ৫, ধানমন্ডি, ঢাকা-১২০৫, বাংলাদেশ'
                  : 'e.g., House 12, Road 5, Dhanmondi, Dhaka 1205, Bangladesh'
              }
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 resize-y"
            />
          </div>
        </div>
      </div>

      {/* 5. Delivery Charges (Inside / Outside Dhaka) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn' ? 'ডেলিভারি চার্জ (৳)' : 'Delivery Charges (৳)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'কাস্টমার চেকআউটে ঢাকা ও ঢাকার বাইরের জন্য অটোমেটিক ডেলিভারি চার্জ নির্ধারণ করুন'
                : 'Automatically applied on your customer storefront checkout'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="design-del-inside" className="block text-sm font-medium text-slate-700">
              {lang === 'bn' ? 'ঢাকার ভেতরে ডেলিভারি চার্জ (৳)' : 'Inside Dhaka Charge (৳)'}
            </label>
            <input
              id="design-del-inside"
              type="number"
              min={0}
              value={deliveryInsideDhaka}
              onChange={(e) => {
                setDeliveryInsideDhaka(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="60"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="design-del-outside" className="block text-sm font-medium text-slate-700">
              {lang === 'bn' ? 'ঢাকার বাইরে ডেলিভারি চার্জ (৳)' : 'Outside Dhaka Charge (৳)'}
            </label>
            <input
              id="design-del-outside"
              type="number"
              min={0}
              value={deliveryOutsideDhaka}
              onChange={(e) => {
                setDeliveryOutsideDhaka(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="120"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
        </div>
      </div>

      {/* 6. Homepage Section Organizer ("Arrange Homepage Sections" / "হোমপেজ ব্লক সাজান") */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <LayoutList className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn'
                ? 'হোমপেজ ব্লক সাজান (সেকশন অর্ডার)'
                : 'Arrange Homepage Sections'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'উপরে/নিচে বাটন ব্যবহার করে আপনার স্টোরের হোমপেজ সেকশন সাজান এবং চালু বা বন্ধ করুন'
                : 'Reorder your storefront homepage blocks using Up/Down arrows and toggle visibility'}
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
          {sectionOrder.map((sec, idx) => {
            const meta = SECTION_LABELS[sec.id];
            return (
              <div
                key={sec.id}
                className={`px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
                  sec.visible ? 'bg-white' : 'bg-slate-50/80 opacity-75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-600 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {lang === 'bn' ? meta.bn : meta.en}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {lang === 'bn' ? meta.descBn : meta.descEn}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSection(idx, -1)}
                    aria-label={lang === 'bn' ? 'উপরে নিন' : 'Move up'}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sectionOrder.length - 1}
                    onClick={() => handleMoveSection(idx, 1)}
                    aria-label={lang === 'bn' ? 'নিচে নিন' : 'Move down'}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={sec.visible}
                    aria-label={
                      sec.visible
                        ? lang === 'bn'
                          ? 'লুকান'
                          : 'Hide section'
                        : lang === 'bn'
                          ? 'দেখান'
                          : 'Show section'
                    }
                    onClick={() => handleToggleSectionVisible(sec.id)}
                    className={`ml-1 inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      sec.visible
                        ? 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                        : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {sec.visible ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {lang === 'bn' ? 'চালু' : 'Visible'}
                        </span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {lang === 'bn' ? 'বন্ধ' : 'Hidden'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 7. Live Chat Auto-Welcome Message */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn' ? 'লাইভ চ্যাট অটো-রিপ্লাই মেসেজ' : 'Live Chat Auto-Welcome Message'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'কাস্টমার আপনার দোকানের লাইভ চ্যাট খুললে স্বয়ংক্রিয়ভাবে এই স্বাগত বার্তাটি দেখাবে'
                : 'Shown automatically when a customer opens Live Chat on your storefront'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="design-auto-welcome"
            className="text-sm font-medium text-slate-700 block"
          >
            {lang === 'bn'
              ? 'স্বাগত মেসেজ (ঐচ্ছিক)'
              : 'Auto-Reply Greeting (Optional)'}
          </label>
          <textarea
            id="design-auto-welcome"
            rows={2}
            value={autoWelcomeMessage}
            onChange={(e) => {
              setAutoWelcomeMessage(e.target.value);
              setSavedNotice(false);
            }}
            placeholder={
              lang === 'bn'
                ? 'যেমন: আসসালামু আলাইকুম! আমাদের স্টোরে স্বাগতম। কীভাবে সাহায্য করতে পারি?'
                : 'e.g., Assalamu Alaikum! Welcome to our store. How can we help you today?'
            }
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 resize-y"
          />
        </div>
      </div>

      {/* 8. Multi-Platform Marketing Pixels & Tracking */}
      <MarketingPixelsCard
        value={trackingPixels}
        onChange={(next) => {
          setTrackingPixels(next);
          setSavedNotice(false);
        }}
        expanded={settingsSubSection === 'marketing_pixels'}
        onExpandedChange={(open) => setSettingsSubSection(open ? 'marketing_pixels' : null)}
        onBack={() => {
          if (!goBack()) setSettingsSubSection(null);
        }}
        lang={lang}
        idPrefix="store-pixel"
        title={
          lang === 'bn'
            ? 'মার্কেটিং পিক্সেল ও ট্র্যাকিং (পুরো স্টোর)'
            : 'Marketing Pixels & Tracking'
        }
        subtitle={
          lang === 'bn'
            ? 'পুরো স্টোর ও চেকআউটের ভিজিটর ট্র্যাক করতে Meta, TikTok, GA4, GTM বা কাস্টম স্ক্রিপ্ট যোগ করুন'
            : 'Track PageView, AddToCart & Purchase events across your entire storefront with Meta, TikTok, GA4, GTM, or custom scripts'
        }
      />

      {/* 8. Theme Selector */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">{t.design.themeTitle}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {THEMES.map((item) => {
            const locked = item.requiresUpgrade && isStarter;
            const selected = theme === item.id;

            return (
              <div
                key={item.id}
                className={`bg-white border rounded-2xl p-4 flex flex-col justify-between gap-4 transition-colors ${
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
                  onClick={() => {
                    setTheme(item.id);
                    setSavedNotice(false);
                  }}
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

      {/* Bottom Save Bar for convenience on mobile */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={saving || uploadingLogo || uploadingBanner}
          style={{
            backgroundColor: primaryColor,
            color: saveBtnContrast,
            boxShadow: `0 2px 10px ${hexToRgba(primaryColor, 0.28)}`,
            border: saveBtnIsLight
              ? `1px solid ${hexToRgba(primaryColor, 0.65)}`
              : '1px solid transparent',
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 text-sm font-semibold hover:brightness-95 active:scale-[0.96] disabled:opacity-60 rounded-xl transition-all duration-150 ease-out cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {saving
              ? lang === 'bn'
                ? 'সেভ হচ্ছে...'
                : 'Saving...'
              : lang === 'bn'
                ? 'সব সেটিংস সেভ করুন'
                : 'Save Store Settings'}
          </span>
        </button>
      </div>
    </form>
  );
}
