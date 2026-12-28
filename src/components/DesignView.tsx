import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LayoutGrid,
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
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  SunMoon,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { cacheLastStoreColor } from '../lib/branding';
import {
  getContrastTextColor,
  getReadableAccentText,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import {
  COPY,
  formatTaka,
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
import type { SellerThemeMode } from '../lib/theme';
import {
  AnnouncementDirection,
  CustomStorefrontSection,
  getStorefrontSettings,
  HeroBannerItem,
  HeroBannerLinkType,
  HomepageSectionId,
  HomepageSectionItem,
  isVipStore,
  Language,
  normalizeAnnouncementDirection,
  normalizeBannerIntervalSec,
  normalizeCustomSections,
  normalizeHeroBanners,
  normalizePaymentConfig,
  normalizeSectionOrder,
  normalizeSupportLinks,
  parseCustomCategoriesField,
  ProductRecord,
  StoreRecord,
  SupportLinksConfig,
} from '../types/vexiso';
import { AppearanceSelector } from './AppearanceSelector';
import { CategoryMultiSelect } from './CategoryMultiSelect';
import { MarketingPixelsCard, TrackingPixelsValue } from './MarketingPixelsCard';
import { WhiteSelectOption, WhiteSelectSheet } from './WhiteSelectSheet';

interface DesignViewProps {
  store: StoreRecord;
  lang: Language;
  products: ProductRecord[];
  themeMode: SellerThemeMode;
  onChangeThemeMode: (mode: SellerThemeMode) => void;
  onStoreUpdated: (updated: StoreRecord) => void;
  onErrorToast?: (title: string, message: string) => void;
}

const BUILTIN_SECTION_LABELS: Record<
  string,
  { en: string; bn: string; descEn: string; descBn: string }
> = {
  hero_banner: {
    en: 'Hero Banner Slider',
    bn: 'হিরো ব্যানার স্লাইডার',
    descEn: 'Top full-width store cover & promo slides',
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

const INTERVAL_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getInitialStoreCategories(store: StoreRecord): string[] {
  const fromCustom = parseCustomCategoriesField(store.custom_categories);
  if (fromCustom.length > 0) return fromCustom;
  const fromCategory = parseStoreCategories(store.category);
  return fromCategory.length > 0 ? fromCategory : ['Electronics & Gadgets'];
}

function getInitialHeroBanners(store: StoreRecord): HeroBannerItem[] {
  const existingPayCfg = normalizePaymentConfig(store.payment_config);
  const fromStore = normalizeHeroBanners(
    store.hero_banners ?? existingPayCfg.storefront?.hero_banners
  );
  if (fromStore.length > 0) return fromStore;
  const legacyUrl = String(store.banner_url || '').trim();
  if (legacyUrl) {
    return [
      {
        id: 'banner-legacy-1',
        image_url: legacyUrl,
        title: '',
        subtitle: '',
        link_type: 'none',
        link_value: '',
      },
    ];
  }
  return [];
}

function getProductThumb(product: ProductRecord): string {
  if (product.image_url) return product.image_url;
  if (Array.isArray(product.images) && product.images.length > 0) return product.images[0];
  return '';
}

function syncSectionOrderWithCustomSections(
  currentOrder: HomepageSectionItem[],
  sections: CustomStorefrontSection[]
): HomepageSectionItem[] {
  const validCustomIds = new Set(sections.map((s) => `custom:${s.id}`));
  const filtered = currentOrder.filter(
    (item) => !item.id.startsWith('custom:') || validCustomIds.has(item.id)
  );
  const present = new Set(filtered.map((item) => item.id));
  for (const sec of sections) {
    const key = `custom:${sec.id}`;
    if (!present.has(key)) {
      filtered.push({ id: key, visible: sec.active });
    }
  }
  return filtered;
}

const inputCls =
  'w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 transition-colors';

const smallInputCls =
  'w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-600 transition-colors';

export function DesignView({
  store,
  lang,
  products,
  themeMode,
  onChangeThemeMode,
  onStoreUpdated,
  onErrorToast,
}: DesignViewProps) {
  const t = COPY[lang];
  const vipAccount = isVipStore(store);
  const isStarter = !vipAccount && (store.plan || 'starter') === 'starter';
  const initialSf = getStorefrontSettings(store);
  const existingPayCfgInit = normalizePaymentConfig(store.payment_config);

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
  const [primaryColor, setPrimaryColor] = useState(store.primary_color || '#0F766E');
  const [customDomain, setCustomDomain] = useState(store.custom_domain || '');
  const initialSupport = normalizeSupportLinks(store);

  const [announcementEnabled, setAnnouncementEnabled] = useState(
    initialSf.announcement_enabled && Boolean(initialSf.announcement_text.trim())
  );
  const [announcementText, setAnnouncementText] = useState(initialSf.announcement_text);
  const [announcementDirection, setAnnouncementDirection] = useState<AnnouncementDirection>(() =>
    normalizeAnnouncementDirection(
      store.announcement_direction ?? existingPayCfgInit.storefront?.announcement_direction
    )
  );

  // Multi-Banner Hero Slider state
  const [heroBanners, setHeroBanners] = useState<HeroBannerItem[]>(() =>
    getInitialHeroBanners(store)
  );
  const [heroBannerIntervalSec, setHeroBannerIntervalSec] = useState<number>(() =>
    normalizeBannerIntervalSec(
      store.hero_banner_interval_sec ?? existingPayCfgInit.storefront?.hero_banner_interval_sec
    )
  );
  const [uploadingBannerId, setUploadingBannerId] = useState<string | null>(null);
  const [failedBannerIds, setFailedBannerIds] = useState<Record<string, boolean>>({});
  const bannerFileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadBannerIdRef = useRef<string | null>(null);

  // Custom Storefront Sections state
  const [customSections, setCustomSections] = useState<CustomStorefrontSection[]>(() =>
    normalizeCustomSections(
      store.custom_sections ?? existingPayCfgInit.storefront?.custom_sections
    )
  );
  const [pickerSectionId, setPickerSectionId] = useState<string | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  // Support & Social state
  const [supportPhone, setSupportPhone] = useState(initialSupport.support_phone);
  const [whatsappNumber, setWhatsappNumber] = useState(
    initialSupport.whatsapp || initialSf.whatsapp_number
  );
  const [facebookUrl, setFacebookUrl] = useState(initialSupport.facebook);
  const [messengerLink, setMessengerLink] = useState(initialSupport.messenger);
  const [supportEmail, setSupportEmail] = useState(
    initialSupport.support_email || store.support_email || ''
  );
  const [telegramNumber, setTelegramNumber] = useState(
    store.telegram_number || initialSupport.telegram || ''
  );
  const [address, setAddress] = useState(store.address || '');

  // Delivery & Free Cancellation state
  const [deliveryInsideDhaka, setDeliveryInsideDhaka] = useState(
    String(initialSf.delivery_inside_dhaka)
  );
  const [deliveryOutsideDhaka, setDeliveryOutsideDhaka] = useState(
    String(initialSf.delivery_outside_dhaka)
  );
  const [deliveryInsideDays, setDeliveryInsideDays] = useState(
    store.delivery_inside_days ||
      existingPayCfgInit.storefront?.delivery_inside_days ||
      initialSf.delivery_time_inside ||
      ''
  );
  const [deliveryOutsideDays, setDeliveryOutsideDays] = useState(
    store.delivery_outside_days ||
      existingPayCfgInit.storefront?.delivery_outside_days ||
      initialSf.delivery_time_outside ||
      ''
  );
  const [freeCancelEnabled, setFreeCancelEnabled] = useState<boolean>(
    store.free_cancel_enabled ?? existingPayCfgInit.storefront?.free_cancel_enabled ?? true
  );
  const [freeCancelHours, setFreeCancelHours] = useState<string>(
    String(
      store.free_cancel_hours ?? existingPayCfgInit.storefront?.free_cancel_hours ?? 12
    )
  );

  // Section organizer synced with custom sections
  const [sectionOrder, setSectionOrder] = useState<HomepageSectionItem[]>(() =>
    syncSectionOrderWithCustomSections(
      normalizeSectionOrder(store.section_order ?? existingPayCfgInit.storefront?.section_order),
      normalizeCustomSections(
        store.custom_sections ?? existingPayCfgInit.storefront?.custom_sections
      )
    )
  );
  const [autoWelcomeMessage, setAutoWelcomeMessage] = useState(
    store.auto_welcome_message ?? existingPayCfgInit.storefront?.auto_welcome_message ?? ''
  );
  const [trackingPixels, setTrackingPixels] = useState<TrackingPixelsValue>(() => ({
    fb_pixel_id: store.store_pixel_id ?? existingPayCfgInit.marketing?.fb_pixel_id ?? '',
    tiktok_pixel_id: store.tiktok_pixel_id ?? existingPayCfgInit.marketing?.tiktok_pixel_id ?? '',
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
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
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
  useBackLayer(Boolean(pickerSectionId), () => {
    setPickerSectionId(null);
    setPickerQuery('');
  }, { modalKey: 'custom-section-product-picker' });

  const logoInputRef = useRef<HTMLInputElement>(null);
  const savedLogoRef = useRef<string>(store.logo_url || '');
  const savedBannerUrlsRef = useRef<Set<string>>(
    new Set(
      [
        ...(store.banner_url ? [store.banner_url.trim()] : []),
        ...getInitialHeroBanners(store).map((b) => b.image_url.trim()),
      ].filter(Boolean)
    )
  );

  const previewSlug = sanitizeStoreSlug(slugInput) || 'your-store';
  const previewSubdomain = `${previewSlug}${STORE_SUBDOMAIN_SUFFIX}`;
  const previewStoreUrl = `${STOREFRONT_BASE_URL}/?store=${encodeURIComponent(previewSlug)}`;

  const saveBtnContrast = getContrastTextColor(primaryColor);
  const saveBtnIsLight = isLightHexColor(primaryColor);
  const brandAccentText = getReadableAccentText(primaryColor);

  // Subtle primary_color themed card accent (hairline border + slim 3px top stripe)
  const themedCardStyle: React.CSSProperties = {
    borderColor: hexToRgba(primaryColor, 0.28),
    borderTopWidth: '3px',
    borderTopColor: primaryColor,
  };
  const themedIconStyle: React.CSSProperties = {
    backgroundColor: hexToRgba(primaryColor, saveBtnIsLight ? 0.22 : 0.12),
    color: brandAccentText,
  };

  // Options for Hero Banner Link Target selectors
  const linkTypeOptions: WhiteSelectOption[] = useMemo(
    () => [
      {
        value: 'none',
        label: lang === 'bn' ? 'কোনো লিংক নেই' : 'No Link',
      },
      {
        value: 'section',
        label: lang === 'bn' ? 'স্টোর সেকশন' : 'Store Section',
      },
      {
        value: 'product',
        label: lang === 'bn' ? 'নির্দিষ্ট পণ্য' : 'Specific Product',
      },
      {
        value: 'url',
        label: lang === 'bn' ? 'কাস্টম লিংক (URL)' : 'Custom URL',
      },
    ],
    [lang]
  );

  const storeSectionTargetOptions: WhiteSelectOption[] = useMemo(() => {
    const builtins: WhiteSelectOption[] = [
      { value: 'flash_sale', label: lang === 'bn' ? 'ফ্ল্যাশ সেল' : 'Flash Sale' },
      {
        value: 'todays_best_deals',
        label: lang === 'bn' ? 'আজকের সেরা ডিল' : "Today's Best Deals",
      },
      { value: 'top_selling', label: lang === 'bn' ? 'বেস্ট সেলিং' : 'Top Selling' },
      { value: 'top_rated', label: lang === 'bn' ? 'টপ রেটেড' : 'Top Rated' },
    ];
    const customs: WhiteSelectOption[] = customSections
      .filter((s) => s.title.trim())
      .map((s) => ({
        value: `custom:${s.id}`,
        label: s.title.trim(),
        description: lang === 'bn' ? 'কাস্টম সেকশন' : 'Custom Section',
      }));
    return [...builtins, ...customs];
  }, [customSections, lang]);

  const productTargetOptions: WhiteSelectOption[] = useMemo(
    () =>
      products.map((p) => ({
        value: p.id,
        label: p.title,
        meta: formatTaka(p.price, lang),
        description: p.category || undefined,
      })),
    [products, lang]
  );

  const activePickerSection = useMemo(
    () => customSections.find((s) => s.id === pickerSectionId) || null,
    [customSections, pickerSectionId]
  );

  const filteredPickerProducts = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
  }, [products, pickerQuery]);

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

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingLogo(true);
    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 400,
        maxHeight: 400,
        targetMaxKB: 50,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'branding');
      const previousTemp = logoUrl.trim();
      if (previousTemp && previousTemp !== savedLogoRef.current && previousTemp !== uploaded.url) {
        deleteStorageFilesByUrls([previousTemp]).catch(() => {});
      }
      setLogoLoadFailed(false);
      setLogoUrl(uploaded.url);
      setSavedNotice(false);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  // Multi-Banner Hero Slider Handlers
  const handleAddHeroBanner = () => {
    setHeroBanners((prev) => [
      ...prev,
      {
        id: makeLocalId('banner'),
        image_url: '',
        title: '',
        subtitle: '',
        link_type: 'none',
        link_value: '',
      },
    ]);
    setSavedNotice(false);
  };

  const handleUpdateHeroBanner = (id: string, patch: Partial<HeroBannerItem>) => {
    setHeroBanners((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    if ('image_url' in patch) {
      setFailedBannerIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
    setSavedNotice(false);
  };

  const handleMoveHeroBanner = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= heroBanners.length) return;
    setHeroBanners((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
    setSavedNotice(false);
  };

  const handleRemoveHeroBanner = (banner: HeroBannerItem) => {
    const url = banner.image_url.trim();
    if (url && !savedBannerUrlsRef.current.has(url)) {
      deleteStorageFilesByUrls([url]).catch(() => {});
    }
    setHeroBanners((prev) => prev.filter((b) => b.id !== banner.id));
    setSavedNotice(false);
  };

  const triggerBannerUpload = (bannerId: string) => {
    pendingUploadBannerIdRef.current = bannerId;
    bannerFileInputRef.current?.click();
  };

  const handleBannerFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = pendingUploadBannerIdRef.current;
    pendingUploadBannerIdRef.current = null;
    if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
    if (!file || !targetId) return;

    setErrorMsg(null);
    setUploadingBannerId(targetId);
    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 1200,
        maxHeight: 680,
        targetMaxKB: 95,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'banners');
      const existing = heroBanners.find((b) => b.id === targetId);
      const oldUrl = existing?.image_url.trim() || '';
      if (oldUrl && !savedBannerUrlsRef.current.has(oldUrl) && oldUrl !== uploaded.url) {
        deleteStorageFilesByUrls([oldUrl]).catch(() => {});
      }
      handleUpdateHeroBanner(targetId, { image_url: uploaded.url });
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setUploadingBannerId(null);
    }
  };

  // Custom Storefront Sections Handlers
  const handleAddCustomSection = () => {
    const newSec: CustomStorefrontSection = {
      id: makeLocalId('sec'),
      title: '',
      subtitle: '',
      active: true,
      product_ids: [],
    };
    setCustomSections((prev) => {
      const next = [...prev, newSec];
      setSectionOrder((order) => syncSectionOrderWithCustomSections(order, next));
      return next;
    });
    setSavedNotice(false);
  };

  const handleUpdateCustomSection = (id: string, patch: Partial<CustomStorefrontSection>) => {
    setCustomSections((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
      if ('active' in patch) {
        setSectionOrder((order) =>
          order.map((item) =>
            item.id === `custom:${id}` ? { ...item, visible: Boolean(patch.active) } : item
          )
        );
      }
      return next;
    });
    setSavedNotice(false);
  };

  const handleMoveCustomSection = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= customSections.length) return;
    setCustomSections((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
    setSavedNotice(false);
  };

  const handleRemoveCustomSection = (id: string) => {
    setCustomSections((prev) => {
      const next = prev.filter((s) => s.id !== id);
      setSectionOrder((order) => syncSectionOrderWithCustomSections(order, next));
      return next;
    });
    setSavedNotice(false);
  };

  const handleToggleProductInSection = (sectionId: string, productId: string) => {
    setCustomSections((prev) =>
      prev.map((s) => {
        if (s.id !== sectionId) return s;
        const has = s.product_ids.includes(productId);
        return {
          ...s,
          product_ids: has
            ? s.product_ids.filter((id) => id !== productId)
            : [...s.product_ids, productId],
        };
      })
    );
    setSavedNotice(false);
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
    const cleanInsideDays = deliveryInsideDays.trim();
    const cleanOutsideDays = deliveryOutsideDays.trim();
    const cleanFreeCancelHours = Math.max(
      1,
      Math.min(168, Math.round(Number(freeCancelHours || 12)))
    );

    const cleanAnnouncement = announcementEnabled ? announcementText.trim() : '';
    const cleanSupportPhone = supportPhone.replace(/[^\d+\-\s]/g, '').trim();
    const cleanWhatsapp = whatsappNumber.replace(/[^\d+]/g, '');
    const cleanTelegramNumber = telegramNumber.replace(/[^\d+\-\s]/g, '').trim();
    const resolvedCareWhatsapp = cleanWhatsapp || cleanSupportPhone.replace(/[^\d+]/g, '');
    const cleanSupportLinks: SupportLinksConfig = {
      support_phone: cleanSupportPhone,
      whatsapp: cleanWhatsapp,
      facebook: facebookUrl.trim(),
      messenger: messengerLink.trim(),
      support_email: cleanEmail,
      telegram: cleanTelegramNumber,
    };

    const cleanHeroBanners: HeroBannerItem[] = heroBanners
      .map((b) => ({
        id: b.id || makeLocalId('banner'),
        image_url: b.image_url.trim(),
        title: (b.title || '').trim(),
        subtitle: (b.subtitle || '').trim(),
        link_type: (['none', 'section', 'product', 'url'].includes(b.link_type)
          ? b.link_type
          : 'none') as HeroBannerLinkType,
        link_value: b.link_type === 'none' ? '' : (b.link_value || '').trim(),
      }))
      .filter((b) => Boolean(b.image_url));

    const cleanBannerInterval = normalizeBannerIntervalSec(heroBannerIntervalSec);

    const cleanCustomSections: CustomStorefrontSection[] = customSections
      .map((s) => ({
        id: s.id || makeLocalId('sec'),
        title: s.title.trim(),
        subtitle: (s.subtitle || '').trim(),
        active: Boolean(s.active),
        product_ids: Array.from(new Set(s.product_ids.filter(Boolean))),
      }))
      .filter((s) => Boolean(s.title));

    const cleanSectionOrder = syncSectionOrderWithCustomSections(
      sectionOrder,
      cleanCustomSections
    );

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
        announcement_direction: announcementDirection,
        whatsapp_number: resolvedCareWhatsapp,
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        delivery_time_inside: cleanInsideDays,
        delivery_time_outside: cleanOutsideDays,
        delivery_inside_days: cleanInsideDays,
        delivery_outside_days: cleanOutsideDays,
        free_cancel_enabled: freeCancelEnabled,
        free_cancel_hours: cleanFreeCancelHours,
        hero_banners: cleanHeroBanners,
        hero_banner_interval_sec: cleanBannerInterval,
        custom_sections: cleanCustomSections,
        section_order: cleanSectionOrder,
        auto_welcome_message: cleanWelcomeMessage,
      },
    };

    const finalLogoUrl = logoUrl.trim() || null;
    const finalPrimaryBannerUrl = cleanHeroBanners[0]?.image_url || null;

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
        banner_url: finalPrimaryBannerUrl,
        hero_banners: cleanHeroBanners,
        hero_banner_interval_sec: cleanBannerInterval,
        custom_sections: cleanCustomSections,
        primary_color: primaryColor,
        category: serializeStoreCategories(cleanCategories),
        custom_categories: cleanCategories,
        whatsapp_number: resolvedCareWhatsapp || null,
        telegram_number: cleanTelegramNumber || null,
        support_email: cleanEmail || null,
        support_links: cleanSupportLinks,
        address: address.trim() || null,
        announcement_text: cleanAnnouncement || null,
        announcement_bar: cleanAnnouncement,
        announcement_direction: announcementDirection,
        delivery_inside_dhaka: insideVal,
        delivery_outside_dhaka: outsideVal,
        delivery_time_inside: cleanInsideDays || null,
        delivery_time_outside: cleanOutsideDays || null,
        delivery_inside_days: cleanInsideDays || null,
        delivery_outside_days: cleanOutsideDays || null,
        free_cancel_enabled: freeCancelEnabled,
        free_cancel_hours: cleanFreeCancelHours,
        section_order: cleanSectionOrder,
        auto_welcome_message: cleanWelcomeMessage || null,
        store_pixel_id: cleanStorePixelId || null,
        tiktok_pixel_id: cleanTiktokPixelId || null,
        ga4_measurement_id: cleanGa4Id || null,
        gtm_container_id: cleanGtmId || null,
        custom_pixel_code: cleanCustomPixelCode || null,
        payment_config: updatedPayCfg,
      };

      if (!isStarter) {
        patch.custom_domain = customDomain.trim() || null;
      }

      const updated = await updateSellerStore(store.id, patch);

      // Hard-delete obsolete logo / hero banner files from Supabase Storage
      const nextSavedBannerUrls = new Set(cleanHeroBanners.map((b) => b.image_url));
      const obsoleteStorageUrls: string[] = [];
      if (savedLogoRef.current && savedLogoRef.current !== (updated.logo_url || '')) {
        obsoleteStorageUrls.push(savedLogoRef.current);
      }
      for (const oldUrl of savedBannerUrlsRef.current) {
        if (oldUrl && !nextSavedBannerUrls.has(oldUrl)) {
          obsoleteStorageUrls.push(oldUrl);
        }
      }
      if (obsoleteStorageUrls.length > 0) {
        deleteStorageFilesByUrls(obsoleteStorageUrls).catch(() => {});
      }
      savedLogoRef.current = updated.logo_url || '';
      savedBannerUrlsRef.current = nextSavedBannerUrls;

      setHeroBanners(cleanHeroBanners);
      setCustomSections(cleanCustomSections);
      setSectionOrder(cleanSectionOrder);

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
      {/* Hidden shared file input for Hero Banner uploads */}
      <input
        ref={bannerFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleBannerFileSelected}
        className="hidden"
      />

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {lang === 'bn' ? 'দোকান সেটিংস ও ডিজাইন' : 'Store Settings & Design'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'আপনার দোকানের লিংক, ব্র্যান্ডিং, ব্যানার স্লাইডার, কাস্টম সেকশন, কন্টাক্ট ও ডেলিভারি কন্ট্রোল করুন'
              : 'Control your storefront link, branding, hero slider, custom sections, contacts, and delivery'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingLogo || Boolean(uploadingBannerId)}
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
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.design.savedSuccess}</span>
        </div>
      )}

      {/* 0. Appearance Mode (Light / Dark / System Default) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-4 sm:p-5 space-y-3"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <SunMoon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'অ্যাপিয়ারেন্স মোড (Light / Dark)' : 'Appearance Mode'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'সেলার অ্যাডমিন প্যানেলের জন্য লাইট, ডার্ক অথবা সিস্টেম ডিফল্ট বেছে নিন'
                : 'Switch your seller admin panel between Light, Dark, or System Default'}
            </p>
          </div>
        </div>
        <div className="max-w-md">
          <AppearanceSelector
            mode={themeMode}
            onChange={onChangeThemeMode}
            lang={lang}
            primaryColor={primaryColor}
          />
        </div>
      </div>

      {/* 1. Store Identity, Subdomain & Tagline */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-5"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <Store className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'দোকানের পরিচয় ও নিজস্ব লিংক' : 'Store Identity & Storefront Link'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'দোকানের নাম, ইউনিক সাবডোমেইন ও ট্যাগলাইন সেট করুন'
                : 'Customize your store name, unique subdomain slug, and short tagline'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Store Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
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
              className={inputCls}
            />
          </div>

          {/* Subdomain Prefix */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="design-subdomain"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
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
                  style={{ color: brandAccentText }}
                  className="text-[11px] font-semibold hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'নামের সাথে সিঙ্ক' : 'Sync with Name'}
                </button>
              )}
            </div>
            <div className="flex items-stretch border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-teal-600/20 focus-within:border-teal-600">
              <input
                id="design-subdomain"
                type="text"
                required
                value={slugInput}
                onChange={(e) => handleSlugChange(e.target.value)}
                placeholder="deshbajar"
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
              />
              <span className="px-3 bg-slate-50 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700 flex items-center text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {STORE_SUBDOMAIN_SUFFIX}
              </span>
            </div>
            {slugAutoNote && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg px-2.5 py-1.5">
                {slugAutoNote}
              </p>
            )}
          </div>

          {/* Tagline */}
          <div className="lg:col-span-2 space-y-1.5">
            <label
              htmlFor="design-tagline"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={inputCls}
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'আপনার কাস্টমার স্টোরফ্রন্টের হেডার ও ফুটারে দোকানের নামের নিচে দেখানো হবে।'
                : 'Displayed in your customer storefront header and footer.'}
            </p>
          </div>
        </div>

        {/* Live Storefront URL & Subdomain Preview Strip */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <Globe className="w-3.5 h-3.5" style={{ color: brandAccentText }} />
                {previewSubdomain}
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {lang === 'bn' ? 'লাইভ স্টোর লিংক' : 'Live Customer URL'}
              </span>
            </div>
            <p className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
              {previewStoreUrl}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyPreviewUrl}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border active:scale-[0.96] transition-all duration-150 shrink-0 cursor-pointer ${
              copiedUrl
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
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

      {/* 2. Store Categories */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-4"
        style={themedCardStyle}
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={themedIconStyle}
            >
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'দোকানের ক্যাটাগরি পরিচালনা করুন' : 'Manage Store Categories'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'নিজের পছন্দমতো কাস্টম ক্যাটাগরি যোগ করুন অথবা তালিকা থেকে বাছাই করুন — স্টোরফ্রন্টে সরাসরি দেখাবে।'
                  : 'Add your own custom categories or pick presets — synced directly to your storefront navigation.'}
              </p>
            </div>
          </div>
          <span
            className="text-xs font-mono tabular-nums font-semibold"
            style={{ color: brandAccentText }}
          >
            {selectedCategories.length} {lang === 'bn' ? 'টি ক্যাটাগরি' : 'categories'} ·{' '}
            {getSubCategoriesForMainCategories(selectedCategories).reduce(
              (sum, g) => sum + g.subCategories.length,
              0
            )}{' '}
            {lang === 'bn' ? 'সাব-ক্যাটাগরি' : 'sub-categories'}
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="custom-category-input"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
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
              className={`flex-1 min-w-0 ${inputCls}`}
            />
            <button
              type="button"
              onClick={handleAddCustomCategory}
              disabled={!customCategoryDraft.trim()}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 active:scale-[0.96] disabled:opacity-40 rounded-lg transition-all duration-150 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
            </button>
          </div>
        </div>

        {selectedCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 text-xs font-semibold text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/70 rounded-lg"
              >
                <span>{getCategoryLabel(cat, lang)}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(cat)}
                  aria-label={`Remove ${cat}`}
                  className="w-5 h-5 rounded-md flex items-center justify-center text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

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

      {/* 3. Brand Color, Logo, Announcement Bar (+ Direction Marquee) & Custom Domain */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-6"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'ব্র্যান্ড কালার, লোগো ও অ্যানাউন্সমেন্ট বার'
                : 'Brand Color, Logo & Announcement Bar'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'দোকানের রঙ, লোগো ও টপ অ্যানাউন্সমেন্ট স্ক্রোলিং ডিরেকশন সেট করুন'
                : 'Configure your brand color, logo, custom domain, and announcement marquee direction'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Primary Color, Announcement Bar + Direction, Custom Domain */}
          <div className="lg:col-span-6 space-y-5">
            {/* Primary Brand Color Picker */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-slate-500 dark:text-slate-400" />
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
                        ? 'scale-105 ring-2 ring-offset-2 ring-slate-900 dark:ring-slate-100 dark:ring-offset-slate-900 border-white'
                        : 'border-slate-200 dark:border-slate-700 hover:scale-105'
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
                <label className="inline-flex items-center gap-2 min-h-[38px] px-3 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 cursor-pointer">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => {
                      setPrimaryColor(e.target.value);
                      setSavedNotice(false);
                    }}
                    className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-700 dark:text-slate-200 uppercase">
                    {primaryColor}
                  </span>
                </label>
              </div>
            </div>

            {/* Announcement Bar Control + Direction Selector */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 shrink-0" style={{ color: brandAccentText }} />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? 'টপ অ্যানাউন্সমেন্ট বার' : 'Top Bar Announcement'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  style={announcementEnabled ? { backgroundColor: primaryColor } : undefined}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                    announcementEnabled ? '' : 'bg-slate-300 dark:bg-slate-600'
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
                <div className="space-y-3">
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
                    className={inputCls}
                  />

                  {/* Announcement Direction Selector */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? 'স্ক্রোল ডিরেকশন' : 'Animation Direction'}
                    </p>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
                      {(
                        [
                          {
                            id: 'rtl' as const,
                            en: 'Right to Left',
                            bn: 'ডান থেকে বাম',
                          },
                          {
                            id: 'ltr' as const,
                            en: 'Left to Right',
                            bn: 'বাম থেকে ডান',
                          },
                          {
                            id: 'static' as const,
                            en: 'Static',
                            bn: 'স্থির (Static)',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = announcementDirection === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setAnnouncementDirection(opt.id);
                              setSavedNotice(false);
                            }}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer truncate ${
                              active
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {lang === 'bn' ? opt.bn : opt.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Marquee Preview */}
                  {announcementText.trim() && (
                    <div
                      className="overflow-hidden rounded-lg px-3 py-2 text-xs font-medium border border-slate-200/40"
                      style={{
                        backgroundColor: primaryColor,
                        color: saveBtnContrast,
                      }}
                    >
                      {announcementDirection === 'static' ? (
                        <p className="text-center truncate">{announcementText}</p>
                      ) : (
                        <div className="w-full overflow-hidden whitespace-nowrap">
                          <span
                            className={`inline-block ${
                              announcementDirection === 'rtl'
                                ? 'animate-marquee-rtl'
                                : 'animate-marquee-ltr'
                            }`}
                          >
                            {announcementText}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Custom Domain (Unlocked for VIP & Paid Plans) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="design-domain"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <Globe className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>{t.design.customDomain}</span>
                </label>
                {isStarter && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-md">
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
                className={`${inputCls} font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/40 disabled:text-slate-400`}
              />
              {isStarter && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.design.domainLockedHint}
                </p>
              )}
            </div>
          </div>

          {/* Right Column: Logo Upload & Preview */}
          <div className="lg:col-span-6 space-y-5">
            <div className="space-y-2.5">
              <label
                htmlFor="design-logo-url"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.design.logoLabel}
              </label>
              <div className="flex items-center gap-3.5">
                <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                  {logoUrl && !logoLoadFailed ? (
                    <img
                      src={logoUrl}
                      alt="Store logo"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoLoadFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-[0.96] rounded-lg transition-all cursor-pointer disabled:opacity-60"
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
                        className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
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
                      className={`${smallInputCls} pl-8 font-mono`}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'টিপস: ব্যানার স্লাইডার' : 'Tip: Multi-Banner Hero Slider'}
              </p>
              <p className="leading-relaxed">
                {lang === 'bn'
                  ? 'এখন নিচের "হিরো ব্যানার স্লাইডার" সেকশন থেকে একাধিক স্লাইড, টাইটেল, স্লাইড টাইমিং ও প্রোডাক্ট/সেকশন লিংক যুক্ত করতে পারবেন।'
                  : 'Use the "Hero Banner Slider" section below to add multiple slides with titles, slide intervals, and clickable product or section links.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Multi-Banner Hero Slider (`hero_banners` + `hero_banner_interval_sec`) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-5"
        style={themedCardStyle}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={themedIconStyle}
            >
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'হিরো ব্যানার স্লাইডার' : 'Hero Banner Slider'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'একাধিক স্লাইড ব্যানার যোগ, সাজানো ও যেকোনো প্রোডাক্ট, সেকশন বা লিংকের সাথে যুক্ত করুন'
                  : 'Add, reorder, and link multiple hero slides to products, store sections, or custom URLs'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddHeroBanner}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ব্যানার যোগ করুন' : 'Add Banner'}</span>
          </button>
        </div>

        {/* Slide Interval Selector (2s - 10s) */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Clock className="w-4 h-4 shrink-0" style={{ color: brandAccentText }} />
            <span>
              {lang === 'bn'
                ? 'স্লাইড পরিবর্তনের সময় (অটো-প্লে)'
                : 'Auto-Slide Interval'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {INTERVAL_OPTIONS.map((sec) => {
              const active = heroBannerIntervalSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setHeroBannerIntervalSec(sec);
                    setSavedNotice(false);
                  }}
                  style={
                    active
                      ? { backgroundColor: primaryColor, color: saveBtnContrast }
                      : undefined
                  }
                  className={`min-w-[34px] h-8 px-2 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {sec}s
                </button>
              );
            })}
          </div>
        </div>

        {heroBanners.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <ImagePlus className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'bn' ? 'কোনো হিরো ব্যানার যোগ করা হয়নি' : 'No hero banners yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'প্রথম স্লাইড ব্যানার যোগ করতে নিচের বাটনে ট্যাপ করুন'
                : 'Add your first promotional slide to highlight offers or collections'}
            </p>
            <button
              type="button"
              onClick={handleAddHeroBanner}
              style={{ backgroundColor: primaryColor, color: saveBtnContrast }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer hover:brightness-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্রথম ব্যানার যোগ করুন' : 'Add First Banner'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {heroBanners.map((banner, idx) => {
              const isUploading = uploadingBannerId === banner.id;
              const imgFailed = failedBannerIds[banner.id];
              return (
                <div
                  key={banner.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <span
                        className="w-6 h-6 rounded-md text-xs font-mono font-bold flex items-center justify-center"
                        style={themedIconStyle}
                      >
                        {idx + 1}
                      </span>
                      <span>
                        {lang === 'bn' ? `স্লাইড #${idx + 1}` : `Slide #${idx + 1}`}
                      </span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveHeroBanner(idx, -1)}
                        aria-label={lang === 'bn' ? 'উপরে নিন' : 'Move up'}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === heroBanners.length - 1}
                        onClick={() => handleMoveHeroBanner(idx, 1)}
                        aria-label={lang === 'bn' ? 'নিচে নিন' : 'Move down'}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveHeroBanner(banner)}
                        aria-label={lang === 'bn' ? 'ব্যানার মুছুন' : 'Delete banner'}
                        className="w-8 h-8 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    {/* Image Preview + Upload */}
                    <div className="lg:col-span-5 space-y-2">
                      <div className="aspect-[16/9] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-900 overflow-hidden relative flex items-center justify-center">
                        {banner.image_url && !imgFailed ? (
                          <img
                            src={banner.image_url}
                            alt={banner.title || `Banner ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedBannerIds((prev) => ({ ...prev, [banner.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-3 text-slate-500 dark:text-slate-400">
                            <ImagePlus className="w-6 h-6 mx-auto mb-1 opacity-70" />
                            <p className="text-[11px]">
                              {lang === 'bn' ? 'ব্যানার ছবি আপলোড করুন' : 'Upload banner image'}
                            </p>
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-slate-950/70 to-transparent flex justify-end">
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => triggerBannerUpload(banner.id)}
                            className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 text-[11px] font-semibold text-slate-900 bg-white/95 hover:bg-white rounded-lg cursor-pointer disabled:opacity-60"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>
                              {isUploading
                                ? lang === 'bn'
                                  ? 'আপলোড হচ্ছে...'
                                  : 'Uploading...'
                                : lang === 'bn'
                                  ? 'ছবি আপলোড'
                                  : 'Upload Image'}
                            </span>
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={banner.image_url}
                          onChange={(e) =>
                            handleUpdateHeroBanner(banner.id, { image_url: e.target.value })
                          }
                          placeholder={
                            lang === 'bn'
                              ? 'অথবা সরাসরি ছবির URL পেস্ট করুন...'
                              : 'Or paste banner image URL (https://...)'
                          }
                          className={`${smallInputCls} pl-8 font-mono`}
                        />
                      </div>
                    </div>

                    {/* Title, Subtitle & Link Target */}
                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          {lang === 'bn' ? 'শিরোনাম (ঐচ্ছিক)' : 'Title (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={banner.title || ''}
                          onChange={(e) =>
                            handleUpdateHeroBanner(banner.id, { title: e.target.value })
                          }
                          placeholder={lang === 'bn' ? 'যেমন: ঈদ মেগা অফার!' : 'e.g., Eid Mega Sale'}
                          className={smallInputCls}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          {lang === 'bn' ? 'সাবটাইটেল (ঐচ্ছিক)' : 'Subtitle (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={banner.subtitle || ''}
                          onChange={(e) =>
                            handleUpdateHeroBanner(banner.id, { subtitle: e.target.value })
                          }
                          placeholder={
                            lang === 'bn' ? 'যেমন: ৩০% পর্যন্ত ছাড়' : 'e.g., Up to 30% off today'
                          }
                          className={smallInputCls}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          {lang === 'bn' ? 'ক্লিক করলে যাবে' : 'Link Target'}
                        </label>
                        <WhiteSelectSheet
                          lang={lang}
                          title={lang === 'bn' ? 'লিংক টার্গেট বাছাই করুন' : 'Select Link Target'}
                          value={banner.link_type}
                          options={linkTypeOptions}
                          onChange={(val) =>
                            handleUpdateHeroBanner(banner.id, {
                              link_type: val as HeroBannerLinkType,
                              link_value: '',
                            })
                          }
                          buttonClassName="min-h-[38px] rounded-lg px-3 text-xs sm:text-sm font-normal"
                        />
                      </div>

                      {banner.link_type === 'section' && (
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            {lang === 'bn' ? 'সেকশন বাছাই করুন' : 'Choose Section'}
                          </label>
                          <WhiteSelectSheet
                            lang={lang}
                            title={lang === 'bn' ? 'স্টোর সেকশন বাছাই করুন' : 'Select Store Section'}
                            value={banner.link_value}
                            options={storeSectionTargetOptions}
                            placeholder={lang === 'bn' ? 'সেকশন বাছাই করুন...' : 'Pick section...'}
                            onChange={(val) =>
                              handleUpdateHeroBanner(banner.id, { link_value: val })
                            }
                            buttonClassName="min-h-[38px] rounded-lg px-3 text-xs sm:text-sm font-normal"
                          />
                        </div>
                      )}

                      {banner.link_type === 'product' && (
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            {lang === 'bn' ? 'পণ্য বাছাই করুন' : 'Choose Product'}
                          </label>
                          <WhiteSelectSheet
                            lang={lang}
                            searchable
                            title={lang === 'bn' ? 'পণ্য বাছাই করুন' : 'Select Product'}
                            searchPlaceholder={
                              lang === 'bn' ? 'পণ্যের নাম লিখে খুঁজুন...' : 'Search products...'
                            }
                            value={banner.link_value}
                            options={productTargetOptions}
                            placeholder={
                              products.length === 0
                                ? lang === 'bn'
                                  ? 'কোনো পণ্য নেই'
                                  : 'No products yet'
                                : lang === 'bn'
                                  ? 'পণ্য বাছাই করুন...'
                                  : 'Pick product...'
                            }
                            onChange={(val) =>
                              handleUpdateHeroBanner(banner.id, { link_value: val })
                            }
                            buttonClassName="min-h-[38px] rounded-lg px-3 text-xs sm:text-sm font-normal"
                          />
                        </div>
                      )}

                      {banner.link_type === 'url' && (
                        <div className="space-y-1">
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            {lang === 'bn' ? 'কাস্টম URL' : 'Custom URL'}
                          </label>
                          <input
                            type="url"
                            value={banner.link_value}
                            onChange={(e) =>
                              handleUpdateHeroBanner(banner.id, { link_value: e.target.value })
                            }
                            placeholder="https://..."
                            className={`${smallInputCls} font-mono`}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Custom Storefront Sections (`custom_sections`) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-5"
        style={themedCardStyle}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={themedIconStyle}
            >
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'কাস্টম হোমপেজ সেকশন' : 'Custom Storefront Sections'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'নিজের মতো করে সেকশন তৈরি করুন (যেমন: "ঈদ কালেকশন", "৳৫০০-এর নিচে") এবং পণ্য যুক্ত করুন'
                  : 'Create curated sections (e.g., "Eid Collection", "Under ৳500") and pick products to feature'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddCustomSection}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সেকশন তৈরি করুন' : 'New Section'}</span>
          </button>
        </div>

        {customSections.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {lang === 'bn' ? 'কোনো কাস্টম সেকশন নেই' : 'No custom sections yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'তৈরি করা সেকশনগুলো নিচের "হোমপেজ ব্লক সাজান" তালিকায় স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                : 'Created sections automatically appear inside "Arrange Homepage Sections" below.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {customSections.map((sec, idx) => (
              <div
                key={sec.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-6 h-6 rounded-md text-xs font-mono font-bold flex items-center justify-center"
                      style={themedIconStyle}
                    >
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sec.active}
                      onClick={() =>
                        handleUpdateCustomSection(sec.id, { active: !sec.active })
                      }
                      style={sec.active ? { backgroundColor: primaryColor } : undefined}
                      className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                        sec.active ? '' : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`block w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                          sec.active ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {sec.active
                        ? lang === 'bn'
                          ? 'সক্রিয়'
                          : 'Active'
                        : lang === 'bn'
                          ? 'বন্ধ'
                          : 'Hidden'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveCustomSection(idx, -1)}
                      aria-label={lang === 'bn' ? 'উপরে নিন' : 'Move up'}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === customSections.length - 1}
                      onClick={() => handleMoveCustomSection(idx, 1)}
                      aria-label={lang === 'bn' ? 'নিচে নিন' : 'Move down'}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomSection(sec.id)}
                      aria-label={lang === 'bn' ? 'সেকশন মুছুন' : 'Delete section'}
                      className="w-8 h-8 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? 'সেকশনের নাম' : 'Section Title'} *
                    </label>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) =>
                        handleUpdateCustomSection(sec.id, { title: e.target.value })
                      }
                      placeholder={lang === 'bn' ? 'যেমন: ঈদ কালেকশন' : 'e.g., Eid Collection'}
                      className={smallInputCls}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? 'সাবটাইটেল (ঐচ্ছিক)' : 'Subtitle (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={sec.subtitle || ''}
                      onChange={(e) =>
                        handleUpdateCustomSection(sec.id, { subtitle: e.target.value })
                      }
                      placeholder={
                        lang === 'bn' ? 'যেমন: সীমিত সময়ের সেরা অফার' : 'e.g., Handpicked bestsellers'
                      }
                      className={smallInputCls}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    {sec.product_ids.length}{' '}
                    {lang === 'bn' ? 'টি পণ্য নির্বাচিত' : 'product(s) selected'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerQuery('');
                      setPickerSectionId(sec.id);
                    }}
                    style={{
                      color: brandAccentText,
                      borderColor: hexToRgba(primaryColor, 0.35),
                      backgroundColor: hexToRgba(primaryColor, saveBtnIsLight ? 0.16 : 0.08),
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer hover:brightness-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'পণ্য বাছাই করুন' : 'Select Products'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. Customer Support & Social Links (Telegram Phone Number!) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-5"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'কাস্টমার সাপোর্ট ও সোশ্যাল চ্যানেল'
                : 'Customer Support & Social Links'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'আপনার স্টোরফ্রন্টের ফুটার ও হেল্প বাটনে দেখানোর জন্য সাপোর্ট ও সোশ্যাল লিংক যোগ করুন'
                : 'Displayed on your customer storefront footer and quick support buttons'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="design-support-phone"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-whatsapp"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-facebook"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={inputCls}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-messenger"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={inputCls}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-support-email"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={inputCls}
            />
          </div>

          {/* Replaced Telegram Username/Link with Telegram Phone Number */}
          <div className="space-y-1.5">
            <label
              htmlFor="design-telegram-number"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
            >
              <Send className="w-4 h-4 text-cyan-600" />
              <span>{lang === 'bn' ? 'টেলিগ্রাম ফোন নম্বর' : 'Telegram Phone Number'}</span>
            </label>
            <input
              id="design-telegram-number"
              type="tel"
              inputMode="tel"
              value={telegramNumber}
              onChange={(e) => {
                setTelegramNumber(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="017XXXXXXXX"
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="design-address"
              className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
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
              className={`${inputCls} resize-y`}
            />
          </div>
        </div>
      </div>

      {/* 7. Delivery Charges, Estimated Days & 12h Free Cancellation */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-5"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <Truck className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'ডেলিভারি চার্জ, সময় ও ফ্রি বাতিল নীতি'
                : 'Delivery Charges, Days & Free Cancellation'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'কাস্টমার চেকআউট ও অর্ডার পেজে দেখানো হবে'
                : 'Automatically shown on your storefront checkout and order summary'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="design-del-inside"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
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
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-del-outside"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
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
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-del-inside-days"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {lang === 'bn' ? 'ঢাকার ভেতরে ডেলিভারি সময়' : 'Inside Dhaka Delivery Days'}
            </label>
            <input
              id="design-del-inside-days"
              type="text"
              value={deliveryInsideDays}
              onChange={(e) => {
                setDeliveryInsideDays(e.target.value);
                setSavedNotice(false);
              }}
              placeholder={lang === 'bn' ? 'যেমন: ১-২ দিন' : 'e.g., 1-2 days'}
              className={inputCls}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="design-del-outside-days"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {lang === 'bn' ? 'ঢাকার বাইরে ডেলিভারি সময়' : 'Outside Dhaka Delivery Days'}
            </label>
            <input
              id="design-del-outside-days"
              type="text"
              value={deliveryOutsideDays}
              onChange={(e) => {
                setDeliveryOutsideDays(e.target.value);
                setSavedNotice(false);
              }}
              placeholder={lang === 'bn' ? 'যেমন: ২-৪ দিন' : 'e.g., 2-4 days'}
              className={inputCls}
            />
          </div>
        </div>

        {/* Free Cancellation Toggle & Hours */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: brandAccentText }}
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'bn'
                    ? 'অর্ডার করার পর ফ্রি বাতিল সুবিধা'
                    : 'Allow Free Order Cancellation'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'নির্ধারিত সময়ের মধ্যে কাস্টমার নিজেই অর্ডার বাতিল করতে পারবে'
                    : 'Customers can cancel their order free of charge within this window'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={freeCancelEnabled}
              onClick={() => {
                setFreeCancelEnabled((v) => !v);
                setSavedNotice(false);
              }}
              style={freeCancelEnabled ? { backgroundColor: primaryColor } : undefined}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                freeCancelEnabled ? '' : 'bg-slate-300 dark:bg-slate-600'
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
            <div className="flex items-center gap-3 pt-1">
              <label
                htmlFor="design-cancel-hours"
                className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                {lang === 'bn' ? 'সময়সীমা (ঘণ্টা):' : 'Window (hours):'}
              </label>
              <input
                id="design-cancel-hours"
                type="number"
                min={1}
                max={168}
                value={freeCancelHours}
                onChange={(e) => {
                  setFreeCancelHours(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-24 min-h-[38px] px-3 py-1.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-600"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'ডিফল্ট ১২ ঘণ্টা' : 'Default 12 hours'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 8. Arrange Homepage Sections (includes Custom Sections!) */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-4"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <LayoutList className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'হোমপেজ ব্লক সাজান (সেকশন অর্ডার)'
                : 'Arrange Homepage Sections'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'উপরে/নিচে বাটন ব্যবহার করে আপনার স্টোরের হোমপেজ ও কাস্টম সেকশন সাজান এবং চালু বা বন্ধ করুন'
                : 'Reorder built-in and custom homepage sections using Up/Down arrows and toggle visibility'}
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
          {sectionOrder.map((sec, idx) => {
            const isCustom = sec.id.startsWith('custom:');
            const customMeta = isCustom
              ? customSections.find((c) => `custom:${c.id}` === sec.id)
              : null;
            const builtinMeta = BUILTIN_SECTION_LABELS[sec.id];
            const title = customMeta
              ? customMeta.title || (lang === 'bn' ? 'কাস্টম সেকশন' : 'Untitled Custom Section')
              : builtinMeta
                ? lang === 'bn'
                  ? builtinMeta.bn
                  : builtinMeta.en
                : sec.id;
            const desc = customMeta
              ? customMeta.subtitle ||
                `${customMeta.product_ids.length} ${lang === 'bn' ? 'টি পণ্য · কাস্টম সেকশন' : 'product(s) · Custom Section'}`
              : builtinMeta
                ? lang === 'bn'
                  ? builtinMeta.descBn
                  : builtinMeta.descEn
                : '';

            return (
              <div
                key={sec.id}
                className={`px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
                  sec.visible
                    ? 'bg-white dark:bg-slate-900'
                    : 'bg-slate-50/80 dark:bg-slate-800/40 opacity-75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {title}
                      </p>
                      {isCustom && (
                        <span
                          className="px-1.5 py-0.5 text-[10px] font-bold rounded shrink-0"
                          style={themedIconStyle}
                        >
                          {lang === 'bn' ? 'কাস্টম' : 'Custom'}
                        </span>
                      )}
                    </div>
                    {desc && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {desc}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSection(idx, -1)}
                    aria-label={lang === 'bn' ? 'উপরে নিন' : 'Move up'}
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sectionOrder.length - 1}
                    onClick={() => handleMoveSection(idx, 1)}
                    aria-label={lang === 'bn' ? 'নিচে নিন' : 'Move down'}
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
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
                        ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800/70 hover:bg-teal-100'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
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

      {/* 9. Live Chat Auto-Welcome Message */}
      <div
        className="bg-white dark:bg-slate-900 border rounded-2xl p-5 sm:p-6 space-y-4"
        style={themedCardStyle}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={themedIconStyle}
          >
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'লাইভ চ্যাট অটো-রিপ্লাই মেসেজ' : 'Live Chat Auto-Welcome Message'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'কাস্টমার আপনার দোকানের লাইভ চ্যাট খুললে স্বয়ংক্রিয়ভাবে এই স্বাগত বার্তাটি দেখাবে'
                : 'Shown automatically when a customer opens Live Chat on your storefront'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="design-auto-welcome"
            className="text-sm font-medium text-slate-700 dark:text-slate-300 block"
          >
            {lang === 'bn' ? 'স্বাগত মেসেজ (ঐচ্ছিক)' : 'Auto-Reply Greeting (Optional)'}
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
            className={`${inputCls} resize-y`}
          />
        </div>
      </div>

      {/* 10. Multi-Platform Marketing Pixels & Tracking */}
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

      {/* Bottom Save Bar */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={saving || uploadingLogo || Boolean(uploadingBannerId)}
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

      {/* Product Picker Modal for Custom Storefront Sections */}
      {activePickerSection && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setPickerSectionId(null);
            setPickerQuery('');
          }}
        >
          <div
            className="w-full sm:max-w-lg max-h-[86dvh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {activePickerSection.title ||
                    (lang === 'bn' ? 'পণ্য বাছাই করুন' : 'Select Section Products')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activePickerSection.product_ids.length}{' '}
                  {lang === 'bn' ? 'টি নির্বাচিত' : 'selected'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerSectionId(null);
                  setPickerQuery('');
                }}
                aria-label="Close product picker"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder={lang === 'bn' ? 'পণ্য খুঁজুন...' : 'Search products...'}
                  className={`${smallInputCls} pl-9`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPickerProducts.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'কোনো পণ্য পাওয়া যায়নি' : 'No matching products found'}
                </p>
              ) : (
                filteredPickerProducts.map((p) => {
                  const selected = activePickerSection.product_ids.includes(p.id);
                  const thumb = getProductThumb(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleToggleProductInSection(activePickerSection.id, p.id)}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-50/70 dark:bg-teal-950/35'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={p.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {p.title}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {formatTaka(p.price, lang)}
                        </p>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'border-transparent text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                        style={selected ? { backgroundColor: primaryColor } : undefined}
                      >
                        {selected && <Check className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPickerSectionId(null);
                  setPickerQuery('');
                }}
                style={{ backgroundColor: primaryColor, color: saveBtnContrast }}
                className="w-full min-h-[42px] rounded-xl text-sm font-semibold cursor-pointer hover:brightness-95"
              >
                {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
