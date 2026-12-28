import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  HelpCircle,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  Package,
  Palette,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Timer,
  Trash2,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { formatDateTime, formatTaka } from '../lib/i18n';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  getLandingPageUrl,
  getStorefrontProductUrl,
  sanitizeLandingPageSlug,
} from '../lib/storeUrl';
import {
  collectProductImageUrls,
  deleteStorageFilesByUrls,
  deleteStoreLandingPage,
  fetchStoreProducts,
  formatSupabaseError,
  toggleLandingPageActive,
  upsertStoreLandingPage,
} from '../lib/supabase';
import {
  getPrimaryProductImage,
  getStorefrontSettings,
  LandingCountdownMode,
  LandingPackageCustomZone,
  LandingPageFaq,
  LandingPagePackage,
  LandingPageRecord,
  Language,
  ProductRecord,
  StoreRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';
import { MarketingPixelsCard } from './MarketingPixelsCard';
import { ResilientProductImage } from './ResilientProductImage';

interface LandingPagesViewProps {
  store: StoreRecord;
  lang: Language;
  products: ProductRecord[];
  landingPages: LandingPageRecord[];
  tableMissing?: boolean;
  loading: boolean;
  onLandingPagesChange: (next: LandingPageRecord[]) => void;
  onErrorToast?: (title: string, message: string) => void;
}

const ACCENT_PRESETS = [
  '#0F766E',
  '#2563EB',
  '#DC2626',
  '#EA580C',
  '#7C3AED',
  '#059669',
  '#0F172A',
];

const DEFAULT_STARTER_BENEFITS_BN = [
  '১০০% অরিজিনাল প্রোডাক্টের নিশ্চয়তা',
  'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি',
  'পণ্য হাতে পেয়ে চেক করে নেওয়ার সুবিধা',
];

const DEFAULT_STARTER_BENEFITS_EN = [
  '100% Genuine & Quality Checked Product',
  'Fast Cash on Delivery Across Bangladesh',
  'Check Your Parcel Before Final Payment',
];

const DEFAULT_SUBHEADLINE_BN =
  'স্টক শেষ হওয়ার আগেই আপনার পছন্দের প্যাকেজটি অর্ডার করুন — ক্যাশ অন ডেলিভারি সুবিধা।';
const DEFAULT_SUBHEADLINE_EN =
  'Order your favorite package before stock runs out — fast Cash on Delivery nationwide.';

const DEFAULT_CTA_BN = 'অর্ডার করতে চাই';
const DEFAULT_CTA_EN = 'Order Now';

interface BuilderFormState {
  product_id: string;
  title: string;
  slug: string;
  headline: string;
  subheadline: string;
  hero_image: string;
  video_url: string;
  accent_color: string;
  cta_text: string;
  show_countdown: boolean;
  countdown_mode: LandingCountdownMode;
  countdown_end_at: string; // local datetime string `YYYY-MM-DDTHH:mm`
  countdown_days: string;
  countdown_hours: string;
  countdown_minutes: string;
  benefits: string[];
  packages: LandingPagePackage[];
  faqs: LandingPageFaq[];
  fb_pixel_id: string;
  tiktok_pixel_id: string;
  ga4_measurement_id: string;
  gtm_container_id: string;
  custom_pixel_code: string;
  is_active: boolean;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function toDateTimeLocalValue(isoOrRaw?: string | null): string {
  if (!isoOrRaw) return '';
  const d = new Date(isoOrRaw);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const hrs = pad2(d.getHours());
  const mins = pad2(d.getMinutes());
  return `${year}-${month}-${day}T${hrs}:${mins}`;
}

function defaultEndDateTimeLocal(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setSeconds(0, 0);
  return toDateTimeLocalValue(tomorrow.toISOString());
}

function moveArrayItem<T>(list: T[], fromIdx: number, toIdx: number): T[] {
  if (toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return list;
  const copy = [...list];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

type VideoPreviewInfo =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'youtube'; embedUrl: string }
  | { kind: 'mp4'; directUrl: string }
  | { kind: 'external'; directUrl: string };

function parseVideoPreview(rawUrl: string): VideoPreviewInfo {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: 'empty' };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'invalid' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { kind: 'invalid' };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host.includes('youtube.com') || host.includes('youtu.be')) {
    let ytId = '';
    if (host.includes('youtu.be')) {
      ytId = path.replace(/^\/+/, '').split('/')[0] || '';
    } else if (path.startsWith('/shorts/')) {
      ytId = path.split('/')[2] || '';
    } else if (path.startsWith('/embed/')) {
      ytId = path.split('/')[2] || '';
    } else {
      ytId = parsed.searchParams.get('v') || '';
    }
    if (ytId && /^[a-zA-Z0-9_-]{6,20}$/.test(ytId)) {
      return { kind: 'youtube', embedUrl: `https://www.youtube.com/embed/${ytId}` };
    }
  }

  if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(path)) {
    return { kind: 'mp4', directUrl: trimmed };
  }

  return { kind: 'external', directUrl: trimmed };
}

export function LandingPagesView({
  store,
  lang,
  products,
  landingPages,
  tableMissing = false,
  loading,
  onLandingPagesChange,
  onErrorToast,
}: LandingPagesViewProps) {
  const isBn = lang === 'bn';
  const { stepBack } = useBackNav();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedHeroImageRef = useRef<string>('');
  const sessionUploadedHeroUrlsRef = useRef<Set<string>>(new Set());

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);

  const [form, setForm] = useState<BuilderFormState>(() => buildStarterForm(store, lang));
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedPageId, setCopiedPageId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LandingPageRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Clean White Address-Style Product Picker Modal state
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [allStoreProducts, setAllStoreProducts] = useState<ProductRecord[]>(products);
  const [loadingPickerProducts, setLoadingPickerProducts] = useState(false);
  const [offlinePreviewProduct, setOfflinePreviewProduct] = useState<ProductRecord | null>(null);

  // Live ticking countdown clock for builder preview
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [durationElapsedSecs, setDurationElapsedSecs] = useState(0);
  const [expandedPkgDelivery, setExpandedPkgDelivery] = useState<Record<string, boolean>>({});
  const storeDeliveryDefaults = useMemo(() => {
    const cfg = getStorefrontSettings(store);
    return {
      inside: Math.max(0, Number(cfg.delivery_inside_dhaka ?? 60)),
      outside: Math.max(0, Number(cfg.delivery_outside_dhaka ?? 120)),
    };
  }, [store]);

  useEffect(() => {
    setAllStoreProducts(products);
  }, [products]);

  useEffect(() => {
    setDurationElapsedSecs(0);
  }, [form.countdown_mode, form.countdown_days, form.countdown_hours, form.countdown_minutes]);

  useEffect(() => {
    if (mode !== 'editor' || !form.show_countdown) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setDurationElapsedSecs((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, form.show_countdown]);

  // Keep untouched starter defaults aligned if seller switches language in the header while creating
  useEffect(() => {
    if (mode !== 'editor' || editingId) return;
    setForm((prev) => {
      const otherLang: Language = isBn ? 'en' : 'bn';
      const otherCta = isBn ? DEFAULT_CTA_EN : DEFAULT_CTA_BN;
      const nextCta = isBn ? DEFAULT_CTA_BN : DEFAULT_CTA_EN;
      const otherSub = isBn ? DEFAULT_SUBHEADLINE_EN : DEFAULT_SUBHEADLINE_BN;
      const nextSub = isBn ? DEFAULT_SUBHEADLINE_BN : DEFAULT_SUBHEADLINE_EN;
      const otherBenefits = isBn ? DEFAULT_STARTER_BENEFITS_EN : DEFAULT_STARTER_BENEFITS_BN;
      const nextBenefits = isBn ? DEFAULT_STARTER_BENEFITS_BN : DEFAULT_STARTER_BENEFITS_EN;

      const benefitsUntouched =
        prev.benefits.length === otherBenefits.length &&
        prev.benefits.every((b, idx) => b === otherBenefits[idx]);

      const otherFaqs = buildDefaultFaqs(otherLang);
      const nextFaqs = buildDefaultFaqs(lang);
      const faqsUntouched =
        prev.faqs.length === otherFaqs.length &&
        prev.faqs.every(
          (f, idx) =>
            f.question === otherFaqs[idx].question && f.answer === otherFaqs[idx].answer
        );

      const nextPackages = prev.packages.map((pkg, idx) => {
        if (idx === 0 && (pkg.name === '1 Piece Regular Pack' || pkg.name === '১ পিস রেগুলার প্যাক')) {
          return {
            ...pkg,
            name: isBn ? '১ পিস রেগুলার প্যাক' : '1 Piece Regular Pack',
            badge:
              pkg.badge === 'Most Popular' || pkg.badge === 'সেরা অফার'
                ? isBn
                  ? 'সেরা অফার'
                  : 'Most Popular'
                : pkg.badge,
          };
        }
        if (idx === 1 && (pkg.name === '2 Pieces Combo Offer' || pkg.name === '২ পিস কম্বো অফার')) {
          return {
            ...pkg,
            name: isBn ? '২ পিস কম্বো অফার' : '2 Pieces Combo Offer',
            badge:
              pkg.badge === 'Free Delivery' || pkg.badge === 'ফ্রি ডেলিভারি'
                ? isBn
                  ? 'ফ্রি ডেলিভারি'
                  : 'Free Delivery'
                : pkg.badge,
          };
        }
        return pkg;
      });

      return {
        ...prev,
        cta_text: prev.cta_text === otherCta ? nextCta : prev.cta_text,
        subheadline: prev.subheadline === otherSub ? nextSub : prev.subheadline,
        benefits: benefitsUntouched ? [...nextBenefits] : prev.benefits,
        faqs: faqsUntouched ? nextFaqs : prev.faqs,
        packages: nextPackages,
      };
    });
  }, [lang, isBn, mode, editingId]);

  // Browser back navigation layers (pushState / popstate)
  useBackLayer(
    mode === 'editor',
    () => {
      setMode('list');
      setEditingId(null);
      setProductPickerOpen(false);
      setOfflinePreviewProduct(null);
      setErrorMsg(null);
    },
    { landingPageEditorOpen: true }
  );
  useBackLayer(
    productPickerOpen,
    () => {
      setProductPickerOpen(false);
    },
    { productPickerOpen: true }
  );
  useBackLayer(
    Boolean(offlinePreviewProduct),
    () => {
      setOfflinePreviewProduct(null);
    },
    { modalKey: 'lp-offline-preview' }
  );
  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null), {
    modalKey: 'lp-delete',
  });

  const productById = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of allStoreProducts) map.set(p.id, p);
    for (const p of products) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return map;
  }, [allStoreProducts, products]);

  const filteredPickerProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return allStoreProducts;
    return allStoreProducts.filter((p) => {
      const titleMatch = p.title.toLowerCase().includes(q);
      const catMatch = (p.category || '').toLowerCase().includes(q);
      const skuMatch = (p.sku || '').toLowerCase().includes(q);
      return titleMatch || catMatch || skuMatch;
    });
  }, [allStoreProducts, productSearch]);

  const brandColor = store.primary_color || '#0F766E';
  const brandContrast = getContrastTextColor(brandColor);

  const openProductPickerModal = async () => {
    setProductSearch('');
    setProductPickerOpen(true);
    setLoadingPickerProducts(true);
    try {
      const freshAll = await fetchStoreProducts(store.id);
      if (freshAll.length > 0 || products.length === 0) {
        setAllStoreProducts(freshAll);
      }
    } catch {
      // Keep prop-provided store products if offline or transient error
    } finally {
      setLoadingPickerProducts(false);
    }
  };

  const isHeroUrlStillReferenced = (url: string, excludeLandingPageId?: string) => {
    const clean = url.trim();
    if (!clean) return false;
    const usedByProduct = products.some((p) => collectProductImageUrls(p).includes(clean));
    if (usedByProduct) return true;
    return landingPages.some(
      (lp) => lp.id !== excludeLandingPageId && (lp.hero_image || '').trim() === clean
    );
  };

  const openCreateBuilder = () => {
    savedHeroImageRef.current = '';
    sessionUploadedHeroUrlsRef.current.clear();
    setForm(buildStarterForm(store, lang));
    setEditingId(null);
    setSlugTouched(false);
    setErrorMsg(null);
    setSavedMsg(null);
    setMode('editor');
  };

  const openEditBuilder = (page: LandingPageRecord) => {
    savedHeroImageRef.current = (page.hero_image || '').trim();
    sessionUploadedHeroUrlsRef.current.clear();
    const fallbackBenefits = isBn
      ? [...DEFAULT_STARTER_BENEFITS_BN]
      : [...DEFAULT_STARTER_BENEFITS_EN];

    const cMode: LandingCountdownMode =
      page.countdown_mode === 'date' || Boolean(page.countdown_end_at)
        ? 'date'
        : 'duration';
    const localEnd = toDateTimeLocalValue(page.countdown_end_at) || defaultEndDateTimeLocal();

    setForm({
      product_id: page.product_id || '',
      title: page.title,
      slug: page.slug,
      headline: page.headline,
      subheadline: page.subheadline,
      hero_image: page.hero_image || '',
      video_url: page.video_url || '',
      accent_color: page.accent_color || brandColor,
      cta_text: page.cta_text || (isBn ? DEFAULT_CTA_BN : DEFAULT_CTA_EN),
      show_countdown: page.show_countdown,
      countdown_mode: cMode,
      countdown_end_at: localEnd,
      countdown_days: String(Math.max(0, Number(page.countdown_days ?? 0))),
      countdown_hours: String(Math.max(0, Number(page.countdown_hours ?? 0))),
      countdown_minutes: String(Math.max(0, Number(page.countdown_minutes ?? 30))),
      benefits: page.benefits.length > 0 ? [...page.benefits] : fallbackBenefits,
      packages:
        page.packages.length > 0
          ? page.packages.map((p) => ({ ...p }))
          : [
              {
                id: makeUid('pkg'),
                name: isBn ? '১ পিস রেগুলার প্যাক' : '1 Piece Regular Pack',
                quantity: 1,
                price:
                  Number(
                    (page.product_id ? productById.get(page.product_id)?.selling_price : 0) || 0
                  ) || 0,
                badge: '',
              },
            ],
      faqs: page.faqs.length > 0 ? page.faqs.map((f) => ({ ...f })) : buildDefaultFaqs(lang),
      fb_pixel_id: (page.fb_pixel_id || '').replace(/\D/g, ''),
      tiktok_pixel_id: page.tiktok_pixel_id || '',
      ga4_measurement_id: page.ga4_measurement_id || '',
      gtm_container_id: page.gtm_container_id || '',
      custom_pixel_code: page.custom_pixel_code || '',
      is_active: page.is_active,
    });
    setEditingId(page.id);
    setSlugTouched(true);
    setErrorMsg(null);
    setSavedMsg(null);
    setMode('editor');
  };

  const handleSelectProductFromPicker = (selected: ProductRecord) => {
    setForm((prev) => {
      const prevSelected = prev.product_id ? productById.get(prev.product_id) : undefined;
      const prevPrimaryImg = getPrimaryProductImage(prevSelected) || '';
      const prevBasePrice = Number(prevSelected?.selling_price ?? prevSelected?.price ?? 0);
      const prevAutoHeadlineBn = prevSelected
        ? `${prevSelected.title} — সীমিত সময়ের স্পেশাল অফার!`
        : '';
      const prevAutoHeadlineEn = prevSelected
        ? `${prevSelected.title} — Limited-Time Special Offer!`
        : '';

      const primaryImg = getPrimaryProductImage(selected) || '';
      const basePrice = Number(selected.selling_price ?? selected.price ?? 0);
      const rawBuyingCost = Number(
        selected.cost_price ??
          selected.buying_price ??
          selected.purchase_price ??
          selected.cost ??
          0
      );
      const cleanBuyingCost =
        Number.isFinite(rawBuyingCost) && rawBuyingCost >= 0 ? rawBuyingCost : 0;

      const shouldFillTitle =
        !prev.title.trim() ||
        (prevSelected ? prev.title.trim() === prevSelected.title.trim() : false);
      const nextTitle = shouldFillTitle ? selected.title : prev.title;

      const nextSlug = slugTouched
        ? prev.slug
        : sanitizeLandingPageSlug(nextTitle) || `offer-${selected.id.slice(0, 6)}`;

      const shouldFillHeroImage =
        !prev.hero_image.trim() ||
        (prevPrimaryImg !== '' && prev.hero_image.trim() === prevPrimaryImg);
      const nextHeroImage = shouldFillHeroImage ? primaryImg : prev.hero_image;

      const trimmedHeadline = prev.headline.trim();
      const shouldFillHeadline =
        !trimmedHeadline ||
        (prevAutoHeadlineBn !== '' && trimmedHeadline === prevAutoHeadlineBn) ||
        (prevAutoHeadlineEn !== '' && trimmedHeadline === prevAutoHeadlineEn);
      const nextHeadline = shouldFillHeadline
        ? isBn
          ? `${selected.title} — সীমিত সময়ের স্পেশাল অফার!`
          : `${selected.title} — Limited-Time Special Offer!`
        : prev.headline;

      const updatedPackages =
        prev.packages.length > 0
          ? prev.packages.map((pkg, idx) => {
              const snapshotFields = {
                product_id: selected.id,
                image_url: primaryImg || pkg.image_url || null,
                real_unit_price: basePrice > 0 ? basePrice : pkg.real_unit_price ?? null,
                buying_cost: cleanBuyingCost > 0 ? cleanBuyingCost : pkg.buying_cost ?? null,
              };
              if (idx === 0) {
                const isFirstPriceEmptyOrAuto =
                  Number(pkg.price || 0) <= 0 ||
                  (prevBasePrice > 0 && Number(pkg.price) === prevBasePrice);
                const isFirstNameEmptyOrAuto =
                  !pkg.name.trim() ||
                  pkg.name === '১ পিস রেগুলার প্যাক' ||
                  pkg.name === '1 Piece Regular Pack' ||
                  (prevSelected
                    ? pkg.name === `${prevSelected.title} (১টি)` ||
                      pkg.name === `${prevSelected.title} (1 Piece)`
                    : false);
                return {
                  ...pkg,
                  ...snapshotFields,
                  name: isFirstNameEmptyOrAuto
                    ? isBn
                      ? `${selected.title} (১টি)`
                      : `${selected.title} (1 Piece)`
                    : pkg.name,
                  price: isFirstPriceEmptyOrAuto && basePrice > 0 ? basePrice : pkg.price,
                };
              }
              if (idx === 1) {
                const prevComboPrice = prevBasePrice > 0 ? Math.round(prevBasePrice * 1.85) : 0;
                const isSecondPriceEmptyOrAuto =
                  Number(pkg.price || 0) <= 0 ||
                  (prevComboPrice > 0 && Number(pkg.price) === prevComboPrice);
                return {
                  ...pkg,
                  ...snapshotFields,
                  price:
                    isSecondPriceEmptyOrAuto && basePrice > 0
                      ? Math.round(basePrice * 1.85)
                      : pkg.price,
                };
              }
              return { ...pkg, ...snapshotFields };
            })
          : [
              {
                id: makeUid('pkg'),
                name: isBn ? `${selected.title} (১টি)` : `${selected.title} (1 Piece)`,
                quantity: 1,
                price: basePrice,
                badge: isBn ? 'সেরা অফার' : 'Most Popular',
                free_delivery: false,
                inside_dhaka_fee: null,
                outside_dhaka_fee: null,
                custom_zones: [],
                product_id: selected.id,
                image_url: primaryImg || null,
                real_unit_price: basePrice > 0 ? basePrice : null,
                buying_cost: cleanBuyingCost > 0 ? cleanBuyingCost : null,
              },
            ];

      return {
        ...prev,
        product_id: selected.id,
        title: nextTitle,
        slug: nextSlug,
        hero_image: nextHeroImage,
        headline: nextHeadline,
        packages: updatedPackages,
      };
    });

    setProductPickerOpen(false);
    setOfflinePreviewProduct(null);
  };

  const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 1000,
        maxHeight: 1000,
        targetMaxKB: 75,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'products');
      sessionUploadedHeroUrlsRef.current.add(uploaded.url);
      setForm((prev) => ({ ...prev, hero_image: uploaded.url }));
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanTitle = form.title.trim();
    const cleanHeadline = form.headline.trim();
    const cleanSlug =
      sanitizeLandingPageSlug(form.slug || cleanTitle) || `lp-${Date.now().toString(36)}`;

    if (!cleanTitle) {
      setErrorMsg(
        isBn ? 'অনুগ্রহ করে ল্যান্ডিং পেজের নাম লিখুন।' : 'Please enter a Landing Page Name.'
      );
      return;
    }
    if (!cleanHeadline) {
      setErrorMsg(
        isBn ? 'অনুগ্রহ করে বড় অফার শিরোনাম লিখুন।' : 'Please enter a Main Offer Title.'
      );
      return;
    }

    const videoPreview = parseVideoPreview(form.video_url);
    if (videoPreview.kind === 'invalid') {
      setErrorMsg(
        isBn
          ? 'ভিডিও লিংকটি সঠিক নয় — অনুগ্রহ করে https:// দিয়ে শুরু হওয়া লিংক দিন।'
          : 'The product video link is invalid — please enter a full URL starting with https://.'
      );
      return;
    }

    let countdownEndIso: string | null = null;
    const cDays = Math.max(0, Math.round(Number(form.countdown_days || 0)));
    const cHours = Math.max(0, Math.min(23, Math.round(Number(form.countdown_hours || 0))));
    const cMins = Math.max(0, Math.min(59, Math.round(Number(form.countdown_minutes || 0))));

    if (form.show_countdown) {
      if (form.countdown_mode === 'date') {
        const parsedDate = form.countdown_end_at ? new Date(form.countdown_end_at) : null;
        if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
          setErrorMsg(
            isBn
              ? 'অনুগ্রহ করে অফার শেষ হওয়ার সঠিক তারিখ ও সময় দিন।'
              : 'Please select a valid offer end date and time.'
          );
          return;
        }
        countdownEndIso = parsedDate.toISOString();
      } else {
        const totalDurationMins = cDays * 1440 + cHours * 60 + cMins;
        if (totalDurationMins < 1) {
          setErrorMsg(
            isBn
              ? 'অফার টাইমারের জন্য অন্তত ১ মিনিট সময় দিন।'
              : 'Please set at least 1 minute for the countdown timer.'
          );
          return;
        }
      }
    }

    const cleanBenefits = form.benefits.map((b) => b.trim()).filter(Boolean);
    const linkedProduct = form.product_id ? productById.get(form.product_id) : undefined;
    const linkedImageUrl = getPrimaryProductImage(linkedProduct) || form.hero_image.trim() || null;
    const linkedRealPrice = linkedProduct
      ? Number(linkedProduct.selling_price ?? linkedProduct.price ?? 0)
      : null;
    const linkedBuyingCost = linkedProduct
      ? Number(
          linkedProduct.cost_price ??
            linkedProduct.buying_price ??
            linkedProduct.purchase_price ??
            linkedProduct.cost ??
            0
        )
      : null;

    const cleanPackages: LandingPagePackage[] = form.packages
      .map((p) => {
        const cleanZones: LandingPackageCustomZone[] = (Array.isArray(p.custom_zones)
          ? p.custom_zones
          : []
        )
          .map((z) => ({
            id: z.id || makeUid('zone'),
            name: String(z.name || '').trim(),
            fee: Math.max(0, Number(z.fee || 0) || 0),
          }))
          .filter((z) => z.name.length > 0);
        const insideVal =
          p.inside_dhaka_fee === null || p.inside_dhaka_fee === undefined
            ? null
            : Math.max(0, Number(p.inside_dhaka_fee));
        const outsideVal =
          p.outside_dhaka_fee === null || p.outside_dhaka_fee === undefined
            ? null
            : Math.max(0, Number(p.outside_dhaka_fee));
        return {
          ...p,
          name: p.name.trim(),
          quantity: Math.max(1, Math.round(Number(p.quantity || 1))),
          price: Math.max(0, Number(p.price || 0)),
          badge: (p.badge || '').trim(),
          free_delivery: Boolean(p.free_delivery),
          inside_dhaka_fee: insideVal !== null && Number.isFinite(insideVal) ? insideVal : null,
          outside_dhaka_fee: outsideVal !== null && Number.isFinite(outsideVal) ? outsideVal : null,
          custom_zones: cleanZones,
          product_id: form.product_id || p.product_id || null,
          image_url: linkedImageUrl || p.image_url || null,
          real_unit_price:
            linkedRealPrice !== null && Number.isFinite(linkedRealPrice) && linkedRealPrice > 0
              ? linkedRealPrice
              : p.real_unit_price ?? null,
          buying_cost:
            linkedBuyingCost !== null && Number.isFinite(linkedBuyingCost) && linkedBuyingCost > 0
              ? linkedBuyingCost
              : p.buying_cost ?? null,
        };
      })
      .filter((p) => p.name.length > 0);
    const cleanFaqs = form.faqs
      .map((f) => ({
        ...f,
        question: f.question.trim(),
        answer: f.answer.trim(),
      }))
      .filter((f) => f.question.length > 0 && f.answer.length > 0);

    const cleanPixel = form.fb_pixel_id.replace(/\D/g, '').trim();
    const cleanTiktok = form.tiktok_pixel_id.trim();
    const cleanGa4 = form.ga4_measurement_id.trim();
    const cleanGtm = form.gtm_container_id.trim();
    const cleanCustomScript = form.custom_pixel_code.trim();

    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);

    try {
      const saved = await upsertStoreLandingPage(
        store.id,
        {
          product_id: form.product_id || null,
          slug: cleanSlug,
          title: cleanTitle,
          headline: cleanHeadline,
          subheadline: form.subheadline.trim(),
          hero_image: form.hero_image.trim() || null,
          video_url: form.video_url.trim() || null,
          accent_color: form.accent_color.trim() || brandColor,
          cta_text: form.cta_text.trim() || (isBn ? DEFAULT_CTA_BN : DEFAULT_CTA_EN),
          countdown_mode: form.countdown_mode,
          countdown_end_at: countdownEndIso,
          countdown_days: cDays,
          countdown_hours: cHours,
          countdown_minutes: cMins,
          show_countdown: form.show_countdown,
          benefits: cleanBenefits,
          packages: cleanPackages,
          faqs: cleanFaqs,
          fb_pixel_id: cleanPixel || null,
          tiktok_pixel_id: cleanTiktok || null,
          ga4_measurement_id: cleanGa4 || null,
          gtm_container_id: cleanGtm || null,
          custom_pixel_code: cleanCustomScript || null,
          is_active: form.is_active,
        },
        editingId || undefined
      );

      const nextHeroClean = (saved.hero_image || '').trim();
      const orphanCandidates = Array.from(
        new Set([savedHeroImageRef.current, ...Array.from(sessionUploadedHeroUrlsRef.current)])
      ).filter((u) => u && u !== nextHeroClean && !isHeroUrlStillReferenced(u, saved.id));
      if (orphanCandidates.length > 0) {
        void deleteStorageFilesByUrls(orphanCandidates).catch(() => {});
      }

      if (editingId) {
        onLandingPagesChange(landingPages.map((p) => (p.id === editingId ? saved : p)));
      } else {
        onLandingPagesChange([saved, ...landingPages.filter((p) => p.id !== saved.id)]);
      }

      setMode('list');
      setEditingId(null);
      setSavedMsg(
        isBn
          ? `"${saved.title}" ল্যান্ডিং পেজ সফলভাবে সেভ হয়েছে!`
          : `Landing page "${saved.title}" saved and published!`
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      if (onErrorToast) {
        onErrorToast(
          isBn ? 'ল্যান্ডিং পেজ সেভ করা যায়নি' : 'Could not save landing page',
          msg
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (page: LandingPageRecord) => {
    if (togglingId) return;
    const nextState = !page.is_active;
    setTogglingId(page.id);
    setErrorMsg(null);
    onLandingPagesChange(
      landingPages.map((p) => (p.id === page.id ? { ...p, is_active: nextState } : p))
    );
    try {
      const updated = await toggleLandingPageActive(store.id, page.id, nextState);
      onLandingPagesChange(landingPages.map((p) => (p.id === page.id ? updated : p)));
    } catch (err) {
      onLandingPagesChange(
        landingPages.map((p) => (p.id === page.id ? { ...p, is_active: page.is_active } : p))
      );
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setTogglingId(null);
    }
  };

  const copyTextWithFallback = async (url: string, pageId: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPageId(pageId);
      window.setTimeout(() => {
        setCopiedPageId((curr) => (curr === pageId ? null : curr));
      }, 2200);
    } catch {
      try {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopiedPageId(pageId);
        window.setTimeout(() => {
          setCopiedPageId((curr) => (curr === pageId ? null : curr));
        }, 2200);
      } catch {
        // Ignore restricted clipboard environment
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const heroUrl = (deleteTarget.hero_image || '').trim();
      await deleteStoreLandingPage(store.id, deleteTarget.id, {
        heroImageUrl: heroUrl || null,
        isSharedWithProduct: heroUrl
          ? isHeroUrlStillReferenced(heroUrl, deleteTarget.id)
          : true,
      });
      onLandingPagesChange(landingPages.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      if (onErrorToast) {
        onErrorToast(
          isBn ? 'ল্যান্ডিং পেজ মুছে ফেলা যায়নি' : 'Could not delete landing page',
          msg
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  // ============================================================================
  // BUILDER FORM VIEW (Create / Edit)
  // ============================================================================
  if (mode === 'editor') {
    const previewSlug = sanitizeLandingPageSlug(form.slug || form.title) || 'offer';
    const livePreviewUrl = getLandingPageUrl(store, previewSlug);
    const activeAccent = form.accent_color || brandColor;
    const activeAccentContrast = getContrastTextColor(activeAccent);
    const selectedProduct = form.product_id ? productById.get(form.product_id) : undefined;
    const selectedProductThumb = getPrimaryProductImage(selectedProduct) || undefined;
    const videoPreview = parseVideoPreview(form.video_url);

    // Compute live ticking countdown preview parts (DD : HH : MM : SS)
    let remainingTotalSecs = 0;
    let dateExpired = false;
    if (form.countdown_mode === 'date') {
      const targetMs = form.countdown_end_at ? new Date(form.countdown_end_at).getTime() : NaN;
      if (!Number.isNaN(targetMs)) {
        const diffSecs = Math.floor((targetMs - nowMs) / 1000);
        if (diffSecs <= 0) {
          dateExpired = true;
          remainingTotalSecs = 0;
        } else {
          remainingTotalSecs = diffSecs;
        }
      }
    } else {
      const d = Math.max(0, Math.round(Number(form.countdown_days || 0)));
      const h = Math.max(0, Math.min(23, Math.round(Number(form.countdown_hours || 0))));
      const m = Math.max(0, Math.min(59, Math.round(Number(form.countdown_minutes || 0))));
      const baseSecs = d * 86400 + h * 3600 + m * 60;
      if (baseSecs > 0) {
        remainingTotalSecs = baseSecs - (durationElapsedSecs % baseSecs);
      }
    }

    const previewDays = Math.floor(remainingTotalSecs / 86400);
    const previewHours = Math.floor((remainingTotalSecs % 86400) / 3600);
    const previewMins = Math.floor((remainingTotalSecs % 3600) / 60);
    const previewSecs = remainingTotalSecs % 60;

    return (
      <>
        <form onSubmit={handleSave} className="max-w-4xl space-y-5 pb-8">
          {/* Top Editor Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (!stepBack()) {
                    setMode('list');
                    setEditingId(null);
                  }
                }}
                aria-label={isBn ? 'তালিকায় ফিরুন' : 'Back to list'}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-300"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
                  {editingId
                    ? isBn
                      ? 'ল্যান্ডিং পেজ এডিট করুন'
                      : 'Edit Landing Page'
                    : isBn
                      ? 'নতুন ল্যান্ডিং পেজ তৈরি করুন'
                      : 'Create New Landing Page'}
                </h1>
                <p className="text-xs text-slate-500 font-mono truncate max-w-[260px] sm:max-w-md dark:text-slate-400">
                  {livePreviewUrl}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
              {editingId && (
                <>
                  <button
                    type="button"
                    onClick={() => copyTextWithFallback(livePreviewUrl, 'editor-copy')}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
                  >
                    {copiedPageId === 'editor-copy' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">
                          {isBn ? 'কপি হয়েছে!' : 'Copied!'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isBn ? 'লিংক কপি' : 'Copy Link'}</span>
                      </>
                    )}
                  </button>
                  <a
                    href={livePreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isBn ? 'প্রিভিউ' : 'Preview'}</span>
                  </a>
                </>
              )}

              <label className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[36px] rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                />
                <span>
                  {form.is_active
                    ? isBn
                      ? 'চালু আছে'
                      : 'Active (Live)'
                    : isBn
                      ? 'বন্ধ আছে'
                      : 'Draft (Hidden)'}
                </span>
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Choose Product & Page Name */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Package className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? '১. প্রোডাক্ট বাছাই ও পেজের নাম' : '1. Choose Product & Page Name'}
              </h2>
            </div>

            {/* Clean White Address-Style Product Picker Trigger */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'প্রোডাক্ট বাছাই করুন' : 'Choose a Product'}
              </label>

              <button
                type="button"
                onClick={openProductPickerModal}
                className="w-full min-h-[64px] p-3 bg-white hover:bg-slate-50/70 border border-slate-200 hover:border-slate-300 rounded-xl flex items-center justify-between gap-3 text-left shadow-2xs transition-all cursor-pointer dark:bg-slate-900 dark:hover:bg-slate-800/60 dark:border-slate-700 dark:hover:border-slate-600"
              >
                {selectedProduct ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 dark:bg-slate-800 dark:border-slate-700">
                        <ResilientProductImage
                          src={selectedProductThumb}
                          alt={selectedProduct.title}
                          iconClassName="w-5 h-5 text-slate-400"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 dark:text-slate-100">
                          {selectedProduct.title}
                        </p>
                        <p className="text-xs font-mono font-bold text-teal-700 mt-0.5 dark:text-teal-400">
                          {formatTaka(selectedProduct.selling_price, lang)}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold shrink-0 dark:bg-slate-800 dark:text-slate-300">
                      <span>{isBn ? 'পরিবর্তন' : 'Change'}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </span>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center shrink-0 dark:bg-slate-800 dark:border-slate-700">
                        <Package className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          {isBn ? 'প্রোডাক্ট বাছাই করুন' : 'Choose a Product'}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {isBn
                            ? 'আপনার দোকানের সব প্রোডাক্ট থেকে বেছে নিতে ট্যাপ করুন'
                            : 'Tap to pick from all products in your store'}
                        </p>
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="lp-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isBn ? 'ল্যান্ডিং পেজের নাম *' : 'Landing Page Name *'}
                </label>
                <input
                  id="lp-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => ({
                      ...f,
                      title: val,
                      slug: slugTouched ? f.slug : sanitizeLandingPageSlug(val),
                    }));
                  }}
                  placeholder={isBn ? 'যেমন: ঈদ কম্বো অফার' : 'e.g., Eid Combo Offer'}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'আপনার বোঝার সুবিধার জন্য এই পেজের একটি নাম দিন'
                    : 'Give this page a name you can easily recognize'}
                </p>
              </div>

              <div className="space-y-1">
                <label htmlFor="lp-slug" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isBn ? 'পেজের লিংক নাম' : 'Page Link Name'}
                </label>
                <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden focus-within:border-teal-600 bg-slate-50/50 dark:border-slate-700">
                  <span className="px-2.5 text-xs font-mono text-slate-500 bg-slate-100 border-r border-slate-200 min-h-[42px] flex items-center shrink-0 dark:text-slate-400 dark:bg-slate-800 dark:border-slate-700">
                    &lp=
                  </span>
                  <input
                    id="lp-slug"
                    type="text"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((f) => ({
                        ...f,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      }));
                    }}
                    placeholder="eid-offer"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white focus:outline-none dark:bg-slate-900"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'লিংকের জন্য ছোট ইংরেজি শব্দ লিখুন, যেমন: eid-offer'
                    : 'Short English words for the link, e.g., eid-offer'}
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Main Offer Title, Description, Media & Full Countdown Timer */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? '২. মূল অফার, ছবি ও সময়' : '2. Main Offer, Photos & Countdown'}
              </h2>
            </div>

            <div className="space-y-1">
              <label htmlFor="lp-headline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'বড় অফার শিরোনাম *' : 'Main Offer Title *'}
              </label>
              <input
                id="lp-headline"
                type="text"
                required
                value={form.headline}
                onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))}
                placeholder={
                  isBn
                    ? 'যেমন: মাত্র ৪৯০ টাকায় স্পেশাল কম্বো — আজই অর্ডার করুন!'
                    : 'e.g., Special Combo at ৳490 — Order Today!'
                }
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'কাস্টমার পেজে ঢুকেই সবার আগে যে আকর্ষণীয় লেখাটি দেখবে'
                  : 'The big catchy title customers see first'}
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor="lp-subheadline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'সংক্ষিপ্ত বিবরণ' : 'Short Offer Description'}
              </label>
              <textarea
                id="lp-subheadline"
                rows={2}
                value={form.subheadline}
                onChange={(e) => setForm((f) => ({ ...f, subheadline: e.target.value }))}
                placeholder={
                  isBn
                    ? 'পণ্যের মূল বিশেষত্ব এবং অফারের সংক্ষিপ্ত বিবরণ লিখুন...'
                    : 'Tell customers what makes this offer worth buying...'
                }
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'এই অফারটি কেন বিশেষ তা সংক্ষেপে লিখুন'
                  : 'Briefly explain why this offer is special'}
              </p>
            </div>

            {/* Main Banner Photo Upload + Link */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'মূল ব্যানার ছবি' : 'Main Banner Photo'}
              </label>
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                <div className="w-full sm:w-36 h-28 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800 dark:border-slate-700">
                  <ResilientProductImage
                    src={form.hero_image || undefined}
                    alt={form.title || (isBn ? 'ব্যানার ছবি' : 'Main banner photo')}
                    iconClassName="w-6 h-6 text-slate-400"
                  />
                </div>
                <div className="flex-1 w-full space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleHeroImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl cursor-pointer disabled:opacity-60 dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70"
                    >
                      {uploadingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingImage
                          ? isBn
                            ? 'ছবি আপলোড হচ্ছে...'
                            : 'Uploading...'
                          : isBn
                            ? 'ছবি আপলোড করুন'
                            : 'Upload Photo'}
                      </span>
                    </button>
                    {form.hero_image && (
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, hero_image: '' }))}
                        className="min-h-[38px] px-3 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer dark:bg-rose-950/40"
                      >
                        {isBn ? 'ছবি সরান' : 'Remove Photo'}
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={form.hero_image}
                    onChange={(e) => setForm((f) => ({ ...f, hero_image: e.target.value }))}
                    placeholder={
                      isBn
                        ? 'অথবা ছবির লিংক বসান (https://...)'
                        : 'Or paste a photo link (https://...)'
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="lp-video"
                  className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5 dark:text-slate-300"
                >
                  <Video className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {isBn ? 'ভিডিও লিংক (ঐচ্ছিক)' : 'Product Video Link (Optional)'}
                  </span>
                </label>
                <input
                  id="lp-video"
                  type="url"
                  value={form.video_url}
                  onChange={(e) => setForm((f) => ({ ...f, video_url: e.target.value }))}
                  placeholder="https://youtube.com/watch?v=... or .mp4"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                />
                {videoPreview.kind === 'invalid' && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {isBn
                      ? 'সঠিক লিংক দিন (https:// দিয়ে শুরু হতে হবে)'
                      : 'Enter a valid video link starting with https://'}
                  </p>
                )}
                {videoPreview.kind === 'youtube' && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-black aspect-video dark:border-slate-700">
                    <iframe
                      src={videoPreview.embedUrl}
                      title="YouTube video preview"
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}
                {videoPreview.kind === 'mp4' && (
                  <video
                    src={videoPreview.directUrl}
                    controls
                    preload="metadata"
                    className="w-full max-h-48 rounded-xl border border-slate-200 bg-black dark:border-slate-700"
                  />
                )}
                {videoPreview.kind === 'external' && (
                  <div className="px-3 py-2 rounded-xl border border-teal-200 bg-teal-50/70 flex items-center justify-between gap-2 text-xs dark:border-teal-800/70">
                    <span className="text-teal-800 font-medium truncate dark:text-teal-300">
                      {isBn ? 'ভিডিও লিংক যুক্ত হয়েছে' : 'Video link attached'}
                    </span>
                    <a
                      href={videoPreview.directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-teal-800 underline shrink-0 dark:text-teal-300"
                    >
                      <span>{isBn ? 'দেখুন' : 'Open'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lp-cta" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isBn ? 'অর্ডার বাটনের লেখা' : 'Order Button Text'}
                </label>
                <input
                  id="lp-cta"
                  type="text"
                  value={form.cta_text}
                  onChange={(e) => setForm((f) => ({ ...f, cta_text: e.target.value }))}
                  placeholder={isBn ? DEFAULT_CTA_BN : DEFAULT_CTA_EN}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                />
                <div className="pt-2 space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5 dark:text-slate-300">
                    <Palette className="w-3.5 h-3.5 text-slate-400" />
                    <span>{isBn ? 'পেজের মূল কালার' : 'Page Highlight Color'}</span>
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, accent_color: hex }))}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select color ${hex}`}
                        className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                          form.accent_color.toLowerCase() === hex.toLowerCase()
                            ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      value={
                        /^#[0-9A-Fa-f]{6}$/.test(form.accent_color) ? form.accent_color : '#0F766E'
                      }
                      onChange={(e) => setForm((f) => ({ ...f, accent_color: e.target.value }))}
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <span
                      style={{ backgroundColor: activeAccent, color: activeAccentContrast }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
                    >
                      {form.cta_text.trim() || (isBn ? DEFAULT_CTA_BN : DEFAULT_CTA_EN)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Full Countdown Timer Controls (End Date & Time OR Days + Hours + Minutes + Live Ticking Preview) */}
            <div className="pt-3 border-t border-slate-100 space-y-3.5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5 dark:text-slate-200">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>
                      {isBn
                        ? 'অফার শেষ হওয়ার টাইমার'
                        : 'Offer Countdown Timer'}
                    </span>
                  </label>
                  <p className="text-[11px] text-slate-500 mt-0.5 dark:text-slate-400">
                    {isBn
                      ? 'কাস্টমারকে দ্রুত অর্ডার করতে উৎসাহিত করার জন্য উল্টো গণনা টাইমার'
                      : 'Shows a ticking timer to encourage faster orders'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.show_countdown}
                  onClick={() => setForm((f) => ({ ...f, show_countdown: !f.show_countdown }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200${
                    form.show_countdown ? 'bg-teal-600' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                      form.show_countdown ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {form.show_countdown && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3.5 dark:border-slate-700 dark:bg-slate-800/40">
                  {/* Two Simple Mode Selector Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          countdown_mode: 'date',
                          countdown_end_at: f.countdown_end_at || defaultEndDateTimeLocal(),
                        }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer${
                        form.countdown_mode === 'date'
                          ? 'bg-white border-teal-600 text-teal-800 shadow-2xs ring-1 ring-teal-600 dark:bg-slate-900 dark:text-teal-300'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      <CalendarClock className="w-4 h-4 shrink-0" />
                      <span>
                        {isBn ? 'নির্দিষ্ট তারিখ ও সময়' : 'Specific Date & Time'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          countdown_mode: 'duration',
                        }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer${
                        form.countdown_mode === 'duration'
                          ? 'bg-white border-teal-600 text-teal-800 shadow-2xs ring-1 ring-teal-600 dark:bg-slate-900 dark:text-teal-300'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Timer className="w-4 h-4 shrink-0" />
                      <span>{isBn ? 'নির্দিষ্ট সময়কাল' : 'Custom Duration'}</span>
                    </button>
                  </div>

                  {/* Mode A: End Date & Time Picker */}
                  {form.countdown_mode === 'date' ? (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="lp-countdown-date"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {isBn ? 'অফার শেষ হওয়ার তারিখ ও সময়' : 'Offer End Date & Time'}
                      </label>
                      <input
                        id="lp-countdown-date"
                        type="datetime-local"
                        value={form.countdown_end_at}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, countdown_end_at: e.target.value }))
                        }
                        className="w-full sm:max-w-xs min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isBn
                          ? 'ক্যালেন্ডার থেকে অফার শেষ হওয়ার নির্দিষ্ট দিন ও ঘড়ির সময় বেছে নিন'
                          : 'Pick the exact calendar date and clock time when this offer ends'}
                      </p>
                      {dateExpired && (
                        <p className="text-[11px] font-semibold text-amber-700">
                          {isBn
                            ? 'নির্বাচিত সময়টি পার হয়ে গেছে — অনুগ্রহ করে ভবিষ্যতের তারিখ ও সময় দিন'
                            : 'Selected date & time is in the past — choose a future time'}
                        </p>
                      )}
                    </div>
                  ) : (
                    /* Mode B: Custom Duration (Days, Hours, Minutes) */
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="lp-cd-days"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {isBn ? 'দিন' : 'Days'}
                        </label>
                        <input
                          id="lp-cd-days"
                          type="number"
                          min={0}
                          max={365}
                          value={form.countdown_days}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              countdown_days: String(
                                Math.max(0, Math.min(365, Math.round(Number(e.target.value || 0))))
                              ),
                            }))
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="lp-cd-hours"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {isBn ? 'ঘণ্টা' : 'Hours'}
                        </label>
                        <input
                          id="lp-cd-hours"
                          type="number"
                          min={0}
                          max={23}
                          value={form.countdown_hours}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              countdown_hours: String(
                                Math.max(0, Math.min(23, Math.round(Number(e.target.value || 0))))
                              ),
                            }))
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="lp-cd-minutes"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {isBn ? 'মিনিট' : 'Minutes'}
                        </label>
                        <input
                          id="lp-cd-minutes"
                          type="number"
                          min={0}
                          max={59}
                          value={form.countdown_minutes}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              countdown_minutes: String(
                                Math.max(0, Math.min(59, Math.round(Number(e.target.value || 0))))
                              ),
                            }))
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                        />
                      </div>
                    </div>
                  )}

                  {/* Live Ticking Countdown Preview Box */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 dark:bg-slate-900 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {isBn ? 'লাইভ টাইমার প্রিভিউ' : 'Live Timer Preview'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>{isBn ? 'চলছে' : 'Live'}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center">
                      {[
                        { val: pad2(previewDays), label: isBn ? 'দিন' : 'Days' },
                        { val: pad2(previewHours), label: isBn ? 'ঘণ্টা' : 'Hrs' },
                        { val: pad2(previewMins), label: isBn ? 'মিনিট' : 'Mins' },
                        { val: pad2(previewSecs), label: isBn ? 'সেকেন্ড' : 'Secs' },
                      ].map((unit) => (
                        <div
                          key={unit.label}
                          className="rounded-lg border border-slate-200 bg-slate-50 py-2 px-1 dark:border-slate-700 dark:bg-slate-950"
                        >
                          <p
                            style={{ color: activeAccent }}
                            className="font-mono text-lg sm:text-xl font-bold tabular-nums leading-none"
                          >
                            {unit.val}
                          </p>
                          <p className="text-[10px] font-semibold text-slate-500 mt-1 dark:text-slate-400">
                            {unit.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Key Benefits (with Reorder Up/Down) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? '৩. কেন আমাদের থেকে কিনবেন' : '3. Why Buy From Us (Key Benefits)'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'ক্রেতাদের আস্থা অর্জনের মূল কারণগুলো সহজ ভাষায় লিখুন ও সাজান'
                      : 'Add, reorder, or edit trust points that help customers buy with confidence'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, benefits: [...f.benefits, ''] }))}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer shrink-0 dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'সুবিধা যোগ করুন' : 'Add Benefit'}</span>
              </button>
            </div>

            <div className="space-y-2">
              {form.benefits.map((benefit, idx) => (
                <div key={`benefit-${idx}`} className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 text-xs font-bold dark:bg-emerald-950/40">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={benefit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        benefits: f.benefits.map((b, i) => (i === idx ? val : b)),
                      }));
                    }}
                    placeholder={
                      isBn
                        ? 'যেমন: ৭ দিনের ইজি রিটার্ন সুবিধা'
                        : 'e.g., 7-day easy return guarantee'
                    }
                    className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        benefits: moveArrayItem(f.benefits, idx, idx - 1),
                      }))
                    }
                    aria-label={isBn ? 'উপরে নিন' : 'Move up'}
                    className="w-8 h-9 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default dark:hover:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === form.benefits.length - 1}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        benefits: moveArrayItem(f.benefits, idx, idx + 1),
                      }))
                    }
                    aria-label={isBn ? 'নিচে নিন' : 'Move down'}
                    className="w-8 h-9 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default dark:hover:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        benefits: f.benefits.filter((_, i) => i !== idx),
                      }))
                    }
                    aria-label={isBn ? 'মুছুন' : 'Remove'}
                    className="w-8 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: Offer Packages & Prices (with Reorder Up/Down) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-indigo-600" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? '৪. অফার প্যাকেজ ও দাম' : '4. Offer Packages & Prices'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'কাস্টমার ১ পিস, ২ পিস কম্বো বা পছন্দের প্যাকেজ বেছে নিয়ে অর্ডার করতে পারবে'
                      : 'Let shoppers pick between single units or combo deals (e.g., 1 Piece, 2 Pieces Combo)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const newId = makeUid('pkg');
                  setForm((f) => ({
                    ...f,
                    packages: [
                      ...f.packages,
                      {
                        id: newId,
                        name: '',
                        quantity: f.packages.length + 1,
                        price: 0,
                        badge: '',
                        free_delivery: false,
                        inside_dhaka_fee: null,
                        outside_dhaka_fee: null,
                        custom_zones: [],
                      },
                    ],
                  }));
                }}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer shrink-0 dark:text-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-800/70"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'প্যাকেজ যোগ' : 'Add Package'}</span>
              </button>
            </div>

            <div className="space-y-3">
              {form.packages.map((pkg, idx) => (
                <div
                  key={pkg.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5 dark:border-slate-700 dark:bg-slate-950/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {isBn ? `প্যাকেজ #${idx + 1}` : `Package #${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            packages: moveArrayItem(f.packages, idx, idx - 1),
                          }))
                        }
                        aria-label={isBn ? 'উপরে নিন' : 'Move up'}
                        className="w-7 h-7 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-default dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === form.packages.length - 1}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            packages: moveArrayItem(f.packages, idx, idx + 1),
                          }))
                        }
                        aria-label={isBn ? 'নিচে নিন' : 'Move down'}
                        className="w-7 h-7 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-default dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {form.packages.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              packages: f.packages.filter((p) => p.id !== pkg.id),
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        {isBn ? 'প্যাকেজের নাম' : 'Package Name'}
                      </label>
                      <input
                        type="text"
                        value={pkg.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((f) => ({
                            ...f,
                            packages: f.packages.map((p) =>
                              p.id === pkg.id ? { ...p, name: val } : p
                            ),
                          }));
                        }}
                        placeholder={isBn ? 'যেমন: ২ পিস কম্বো অফার' : 'e.g., 2 Pieces Combo'}
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        {isBn ? 'কয়টি পণ্য' : 'Quantity'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={pkg.quantity}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value || 1));
                          setForm((f) => ({
                            ...f,
                            packages: f.packages.map((p) =>
                              p.id === pkg.id ? { ...p, quantity: val } : p
                            ),
                          }));
                        }}
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        {isBn ? 'দাম (৳)' : 'Price (৳)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pkg.price}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value || 0));
                          setForm((f) => ({
                            ...f,
                            packages: f.packages.map((p) =>
                              p.id === pkg.id ? { ...p, price: val } : p
                            ),
                          }));
                        }}
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        {isBn ? 'ছোট ব্যাজ (ঐচ্ছিক)' : 'Tag (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={pkg.badge || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          const prevMatched = /free\s*delivery|ফ্রি\s*ডেলিভারি/i.test(
                            pkg.badge || ''
                          );
                          const nextMatched = /free\s*delivery|ফ্রি\s*ডেলিভারি/i.test(val);
                          setForm((f) => ({
                            ...f,
                            packages: f.packages.map((p) =>
                              p.id === pkg.id
                                ? {
                                    ...p,
                                    badge: val,
                                    ...(!prevMatched && nextMatched
                                      ? { free_delivery: true }
                                      : {}),
                                  }
                                : p
                            ),
                          }));
                        }}
                        placeholder={
                          isBn ? 'যেমন: ফ্রি ডেলিভারি / সেরা অফার' : 'e.g., Free Delivery / Best Value'
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                      />
                    </div>
                  </div>

                  {/* Collapsible Per-Package Delivery Charge Rules */}
                  {(() => {
                    const isDeliveryOpen = Boolean(expandedPkgDelivery[pkg.id]);
                    const isFree = Boolean(pkg.free_delivery);
                    const hasInside = pkg.inside_dhaka_fee !== null && pkg.inside_dhaka_fee !== undefined;
                    const hasOutside = pkg.outside_dhaka_fee !== null && pkg.outside_dhaka_fee !== undefined;
                    const zones = Array.isArray(pkg.custom_zones) ? pkg.custom_zones : [];
                    const hasCustomSummary = isFree || hasInside || hasOutside || zones.length > 0;
                    return (
                      <div
                        style={
                          isDeliveryOpen || hasCustomSummary
                            ? { borderColor: hexToRgba(brandColor, 0.3) }
                            : undefined
                        }
                        className="mt-2 rounded-xl border border-slate-200 bg-white overflow-hidden dark:bg-slate-900 dark:border-slate-700"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPkgDelivery((prev) => ({
                              ...prev,
                              [pkg.id]: !prev[pkg.id],
                            }))
                          }
                          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <Truck
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: isFree ? '#059669' : brandColor }}
                            />
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {isBn
                                ? 'এই প্যাকেজের ডেলিভারি চার্জ'
                                : 'Delivery Charge for This Package'}
                            </span>
                            {isFree ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                                {isBn ? 'ফ্রি ডেলিভারি' : 'Free Delivery'}
                              </span>
                            ) : hasInside || hasOutside ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                ৳{hasInside ? pkg.inside_dhaka_fee : storeDeliveryDefaults.inside} / ৳
                                {hasOutside ? pkg.outside_dhaka_fee : storeDeliveryDefaults.outside}
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-slate-400">
                                {isBn ? 'স্টোর ডিফল্ট' : 'Store default'}
                              </span>
                            )}
                            {zones.length > 0 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800">
                                +{zones.length} {isBn ? 'এলাকা' : zones.length === 1 ? 'zone' : 'zones'}
                              </span>
                            )}
                          </div>
                          {isDeliveryOpen ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                        </button>

                        {isDeliveryOpen && (
                          <div className="px-3 pb-3 pt-2.5 border-t border-slate-100 space-y-3 dark:border-slate-800">
                            {/* Free Delivery Toggle */}
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                  {isBn ? 'ফ্রি ডেলিভারি (Free Delivery)' : 'Free Delivery'}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {isBn
                                    ? 'চালু থাকলে এই প্যাকেজে ডেলিভারি চার্জ ৳০ হবে'
                                    : 'Overrides Dhaka & default delivery fees to ৳0 for this package'}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isFree}
                                onClick={() =>
                                  setForm((f) => ({
                                    ...f,
                                    packages: f.packages.map((p) =>
                                      p.id === pkg.id
                                        ? { ...p, free_delivery: !p.free_delivery }
                                        : p
                                    ),
                                  }))
                                }
                                style={isFree ? { backgroundColor: '#059669' } : undefined}
                                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                                  isFree ? '' : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                                    isFree ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Inside & Outside Dhaka Fees */}
                            <div
                              className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${
                                isFree ? 'opacity-50 pointer-events-none' : ''
                              }`}
                            >
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  {isBn ? 'ঢাকার ভেতরে (৳)' : 'Inside Dhaka (৳)'}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  inputMode="decimal"
                                  value={
                                    pkg.inside_dhaka_fee === null ||
                                    pkg.inside_dhaka_fee === undefined
                                      ? ''
                                      : String(pkg.inside_dhaka_fee)
                                  }
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const parsed =
                                      raw.trim() === ''
                                        ? null
                                        : Math.max(0, Number(raw) || 0);
                                    setForm((f) => ({
                                      ...f,
                                      packages: f.packages.map((p) =>
                                        p.id === pkg.id
                                          ? { ...p, inside_dhaka_fee: parsed }
                                          : p
                                      ),
                                    }));
                                  }}
                                  placeholder={
                                    isBn
                                      ? `ফাঁকা = ডিফল্ট (৳${storeDeliveryDefaults.inside})`
                                      : `Blank = default (৳${storeDeliveryDefaults.inside})`
                                  }
                                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  {isBn ? 'ঢাকার বাইরে (৳)' : 'Outside Dhaka (৳)'}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  inputMode="decimal"
                                  value={
                                    pkg.outside_dhaka_fee === null ||
                                    pkg.outside_dhaka_fee === undefined
                                      ? ''
                                      : String(pkg.outside_dhaka_fee)
                                  }
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const parsed =
                                      raw.trim() === ''
                                        ? null
                                        : Math.max(0, Number(raw) || 0);
                                    setForm((f) => ({
                                      ...f,
                                      packages: f.packages.map((p) =>
                                        p.id === pkg.id
                                          ? { ...p, outside_dhaka_fee: parsed }
                                          : p
                                      ),
                                    }));
                                  }}
                                  placeholder={
                                    isBn
                                      ? `ফাঁকা = ডিফল্ট (৳${storeDeliveryDefaults.outside})`
                                      : `Blank = default (৳${storeDeliveryDefaults.outside})`
                                  }
                                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700"
                                />
                              </div>
                            </div>

                            {/* Custom Areas / Zones */}
                            <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  {isBn ? 'কাস্টম এলাকা / জোন' : 'Custom Areas / Zones'}
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setForm((f) => ({
                                      ...f,
                                      packages: f.packages.map((p) =>
                                        p.id === pkg.id
                                          ? {
                                              ...p,
                                              custom_zones: [
                                                ...(Array.isArray(p.custom_zones)
                                                  ? p.custom_zones
                                                  : []),
                                                { id: makeUid('zone'), name: '', fee: 0 },
                                              ],
                                            }
                                          : p
                                      ),
                                    }))
                                  }
                                  style={{
                                    color: brandColor,
                                    borderColor: hexToRgba(brandColor, 0.35),
                                    backgroundColor: hexToRgba(brandColor, 0.08),
                                  }}
                                  className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:brightness-95"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>{isBn ? 'কাস্টম এলাকা যোগ' : 'Add Custom Area'}</span>
                                </button>
                              </div>

                              {zones.length === 0 ? (
                                <p className="text-[11px] text-slate-400">
                                  {isBn
                                    ? 'যেমন: "Hasanpur, Fulgazi Feni" → ৳০ বা "Chattogram City" → ৳৯০'
                                    : 'e.g., "Hasanpur, Fulgazi Feni" → ৳0 or "Chattogram City" → ৳90'}
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {zones.map((zone) => (
                                    <div
                                      key={zone.id}
                                      className="flex items-center gap-2"
                                    >
                                      <input
                                        type="text"
                                        value={zone.name}
                                        onChange={(e) => {
                                          const zName = e.target.value;
                                          setForm((f) => ({
                                            ...f,
                                            packages: f.packages.map((p) =>
                                              p.id === pkg.id
                                                ? {
                                                    ...p,
                                                    custom_zones: (p.custom_zones || []).map(
                                                      (z) =>
                                                        z.id === zone.id
                                                          ? { ...z, name: zName }
                                                          : z
                                                    ),
                                                  }
                                                : p
                                            ),
                                          }));
                                        }}
                                        placeholder={
                                          isBn
                                            ? 'যেমন: হাসানপুর, ফুলগাজী ফেনী'
                                            : 'e.g., Hasanpur, Fulgazi Feni'
                                        }
                                        className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700"
                                      />
                                      <div className="relative w-24 shrink-0">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                                          ৳
                                        </span>
                                        <input
                                          type="number"
                                          min={0}
                                          step="any"
                                          inputMode="decimal"
                                          value={zone.fee}
                                          onChange={(e) => {
                                            const zFee = Math.max(
                                              0,
                                              Number(e.target.value || 0) || 0
                                            );
                                            setForm((f) => ({
                                              ...f,
                                              packages: f.packages.map((p) =>
                                                p.id === pkg.id
                                                  ? {
                                                      ...p,
                                                      custom_zones: (
                                                        p.custom_zones || []
                                                      ).map((z) =>
                                                        z.id === zone.id
                                                          ? { ...z, fee: zFee }
                                                          : z
                                                      ),
                                                    }
                                                  : p
                                              ),
                                            }));
                                          }}
                                          className="w-full min-h-[36px] pl-6 pr-2 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700"
                                        />
                                      </div>
                                      <button
                                        type="button"
                                        aria-label={isBn ? 'এলাকা মুছুন' : 'Delete custom area'}
                                        onClick={() =>
                                          setForm((f) => ({
                                            ...f,
                                            packages: f.packages.map((p) =>
                                              p.id === pkg.id
                                                ? {
                                                    ...p,
                                                    custom_zones: (
                                                      p.custom_zones || []
                                                    ).filter((z) => z.id !== zone.id),
                                                  }
                                                : p
                                            ),
                                          }))
                                        }
                                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          </div>

          {/* Section 5: Common Questions & Answers (with Reorder Up/Down) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs dark:bg-slate-900 dark:border-slate-700">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-sky-600" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? '৫. সাধারণ প্রশ্ন ও উত্তর' : '5. Common Questions & Answers'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'ক্রেতারা অর্ডারের আগে যে প্রশ্নগুলো করে তার উত্তর আগে থেকেই লিখুন ও সাজান'
                      : 'Answer questions customers usually ask before ordering'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    faqs: [...f.faqs, { id: makeUid('faq'), question: '', answer: '' }],
                  }))
                }
                className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg cursor-pointer shrink-0 dark:text-sky-300 dark:bg-sky-950/40 dark:border-sky-800/70"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'প্রশ্ন যোগ করুন' : 'Add Question'}</span>
              </button>
            </div>

            <div className="space-y-3">
              {form.faqs.map((faq, idx) => (
                <div
                  key={faq.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 dark:border-slate-700 dark:bg-slate-950/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {isBn ? `প্রশ্ন #${idx + 1}` : `Question #${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            faqs: moveArrayItem(f.faqs, idx, idx - 1),
                          }))
                        }
                        aria-label={isBn ? 'উপরে নিন' : 'Move up'}
                        className="w-7 h-7 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-default dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === form.faqs.length - 1}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            faqs: moveArrayItem(f.faqs, idx, idx + 1),
                          }))
                        }
                        aria-label={isBn ? 'নিচে নিন' : 'Move down'}
                        className="w-7 h-7 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-default dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            faqs: f.faqs.filter((item) => item.id !== faq.id),
                          }))
                        }
                        className="px-2 py-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        {isBn ? 'মুছুন' : 'Remove'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={faq.question}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        faqs: f.faqs.map((item) =>
                          item.id === faq.id ? { ...item, question: val } : item
                        ),
                      }));
                    }}
                    placeholder={
                      isBn ? 'কাস্টমারের প্রশ্ন লিখুন...' : 'Type a customer question...'
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-sm font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                  <textarea
                    rows={2}
                    value={faq.answer}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        faqs: f.faqs.map((item) =>
                          item.id === faq.id ? { ...item, answer: val } : item
                        ),
                      }));
                    }}
                    placeholder={isBn ? 'উত্তর লিখুন...' : 'Type the answer...'}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Section 6: Multi-Platform Marketing Pixels & Tracking (Optional) */}
          <MarketingPixelsCard
            value={{
              fb_pixel_id: form.fb_pixel_id,
              tiktok_pixel_id: form.tiktok_pixel_id,
              ga4_measurement_id: form.ga4_measurement_id,
              gtm_container_id: form.gtm_container_id,
              custom_pixel_code: form.custom_pixel_code,
            }}
            onChange={(pixels) =>
              setForm((f) => ({
                ...f,
                fb_pixel_id: pixels.fb_pixel_id,
                tiktok_pixel_id: pixels.tiktok_pixel_id,
                ga4_measurement_id: pixels.ga4_measurement_id,
                gtm_container_id: pixels.gtm_container_id,
                custom_pixel_code: pixels.custom_pixel_code,
              }))
            }
            lang={lang}
            idPrefix="lp-pixel"
            title={
              isBn
                ? '৬. মার্কেটিং পিক্সেল ও ট্র্যাকিং (ঐচ্ছিক)'
                : '6. Marketing Pixels & Tracking (Optional)'
            }
            subtitle={
              isBn
                ? 'অ্যাড চালালে Meta, TikTok, GA4, GTM বা কাস্টম পিক্সেল কোড বসান; না থাকলে ফাঁকা রাখুন'
                : 'Connect Meta, TikTok, GA4, GTM, or custom tracking scripts for this page (leave blank if unused)'
            }
            placeholders={{
              fb_pixel_id:
                store.store_pixel_id || store.payment_config?.marketing?.fb_pixel_id || undefined,
              tiktok_pixel_id:
                store.tiktok_pixel_id || store.payment_config?.marketing?.tiktok_pixel_id || undefined,
              ga4_measurement_id:
                store.ga4_measurement_id ||
                store.payment_config?.marketing?.ga4_measurement_id ||
                undefined,
              gtm_container_id:
                store.gtm_container_id || store.payment_config?.marketing?.gtm_container_id || undefined,
            }}
          />

          {errorMsg && (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs sm:text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Submit Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                if (!stepBack()) {
                  setMode('list');
                  setEditingId(null);
                }
              }}
              className="min-h-[44px] px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: brandColor, color: brandContrast }}
              className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-xl hover:brightness-95 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>
                {saving
                  ? isBn
                    ? 'সেভ হচ্ছে...'
                    : 'Saving...'
                  : editingId
                    ? isBn
                      ? 'পরিবর্তন সেভ করুন'
                      : 'Save Changes'
                    : isBn
                      ? 'পেজ সেভ ও পাবলিশ করুন'
                      : 'Save & Publish Page'}
              </span>
            </button>
          </div>
        </form>

        {/* Clean White Address-Style Product Picker Modal / Bottom Sheet */}
        {productPickerOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setProductPickerOpen(false)}
          >
            <div
              className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col overflow-hidden dark:bg-slate-900 dark:border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile Drag Handle */}
              <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" />

              {/* Clean White Header */}
              <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!stepBack()) setProductPickerOpen(false);
                    }}
                    aria-label={isBn ? 'পেছনে যান' : 'Go back'}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900 truncate dark:text-slate-100">
                      {isBn
                        ? 'এই পেজের জন্য প্রোডাক্ট বাছাই করুন'
                        : 'Select a Product for This Page'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn
                        ? `সর্বমোট ${allStoreProducts.length}টি প্রোডাক্ট · ছবি বা নামে ট্যাপ করলে বিস্তারিত খুলবে`
                        : `${allStoreProducts.length} products total · Tap photo or title for full details`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProductPickerOpen(false)}
                  aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Quick Search Bar */}
              <div className="px-4 sm:px-5 py-3 bg-white border-b border-slate-100 shrink-0 dark:bg-slate-900 dark:border-slate-800">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={isBn ? 'আপনার প্রোডাক্ট খুঁজুন...' : 'Search your products...'}
                    className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700"
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch('')}
                      aria-label={isBn ? 'সার্চ মুছুন' : 'Clear search'}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 absolute right-2 cursor-pointer dark:hover:text-slate-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable White Product Card Rows */}
              <div className="flex-1 overflow-y-auto bg-slate-50/70 p-3 sm:p-4 space-y-2.5 dark:bg-slate-800/40">
                {loadingPickerProducts && allStoreProducts.length === 0 ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="h-[68px] bg-white border border-slate-200 rounded-xl animate-pulse dark:bg-slate-900 dark:border-slate-700"
                      />
                    ))}
                  </div>
                ) : filteredPickerProducts.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2 dark:bg-slate-900 dark:border-slate-700">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
                      <Package className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {allStoreProducts.length === 0
                        ? isBn
                          ? 'আপনার দোকানে এখনো কোনো প্রোডাক্ট যোগ করা হয়নি'
                          : 'No products added to your store yet'
                        : isBn
                          ? 'খুঁজে পাওয়া যায়নি'
                          : 'No products found'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {allStoreProducts.length === 0
                        ? isBn
                          ? 'প্রথমে প্রোডাক্ট মেনু থেকে প্রোডাক্ট যোগ করুন।'
                          : 'Add products first from the Products tab.'
                        : isBn
                          ? 'অন্য নাম লিখে আবার চেষ্টা করুন।'
                          : 'Try searching with a different product name.'}
                    </p>
                  </div>
                ) : (
                  filteredPickerProducts.map((prod) => {
                    const isSelected = form.product_id === prod.id;
                    const thumb = getPrimaryProductImage(prod) || undefined;
                    const productUrl = getStorefrontProductUrl(store, prod.id);

                    return (
                      <div
                        key={prod.id}
                        style={
                          isSelected
                            ? {
                                borderColor: brandColor,
                                boxShadow: `0 0 0 1px ${brandColor}`,
                              }
                            : undefined
                        }
                        className={`bg-white border rounded-xl p-3 flex items-center gap-3 shadow-2xs transition-all dark:bg-slate-900${
                          isSelected ? 'bg-white dark:bg-slate-900' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                        }`}
                      >
                        {/* Left + Middle: Clicking Photo, Title, or Price opens the actual storefront product page */}
                        <a
                          href={productUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                              e.preventDefault();
                              setOfflinePreviewProduct(prod);
                            }
                          }}
                          className="flex items-center gap-3 flex-1 min-w-0 group cursor-pointer"
                        >
                          {/* 44x44px Square Rounded Thumbnail */}
                          <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 dark:bg-slate-800 dark:border-slate-700">
                            <ResilientProductImage
                              src={thumb}
                              alt={prod.title}
                              iconClassName="w-5 h-5 text-slate-400"
                            />
                          </div>

                          {/* Middle: Full Title + Price + View Details hint */}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-sm font-semibold text-slate-900 group-hover:underline leading-snug break-words dark:text-slate-100">
                              {prod.title}
                            </p>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                                {formatTaka(prod.selling_price, lang)}
                              </span>
                              <span className="text-[11px] font-medium text-teal-700 group-hover:text-teal-800 dark:text-teal-400">
                                {isBn ? 'বিস্তারিত দেখুন ↗' : 'View Product Details ↗'}
                              </span>
                            </div>
                          </div>
                        </a>

                        {/* Right: Easy-to-Tap Circular Radio Button */}
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={
                            isBn ? `${prod.title} বাছাই করুন` : `Select ${prod.title}`
                          }
                          onClick={() => handleSelectProductFromPicker(prod)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 rounded-full hover:bg-slate-100 active:scale-95 transition-all cursor-pointer dark:hover:bg-slate-700"
                        >
                          {isSelected ? (
                            <span
                              style={{
                                borderColor: brandColor,
                                backgroundColor: brandColor,
                              }}
                              className="w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center shadow-2xs"
                            >
                              <span className="w-2.5 h-2.5 rounded-full bg-white dark:bg-slate-900" />
                            </span>
                          ) : (
                            <span className="w-[22px] h-[22px] rounded-full border-2 border-slate-300 bg-white block dark:border-slate-600 dark:bg-slate-900" />
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Offline Fallback Product Preview Sheet */}
        {offlinePreviewProduct && (
          <div
            className="fixed inset-0 z-60 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setOfflinePreviewProduct(null)}
          >
            <div
              className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[86vh] flex flex-col overflow-hidden dark:bg-slate-900 dark:border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 dark:border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!stepBack()) setOfflinePreviewProduct(null);
                    }}
                    aria-label={isBn ? 'পেছনে যান' : 'Go back'}
                    className="min-w-[34px] min-h-[34px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <p className="text-sm font-bold text-slate-900 truncate dark:text-slate-100">
                    {isBn ? 'প্রোডাক্ট প্রিভিউ' : 'Product Preview (Offline)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOfflinePreviewProduct(null)}
                  className="min-w-[34px] min-h-[34px] rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer dark:text-slate-400 dark:hover:bg-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="w-full h-56 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden dark:bg-slate-800 dark:border-slate-700">
                  <ResilientProductImage
                    src={getPrimaryProductImage(offlinePreviewProduct) || undefined}
                    alt={offlinePreviewProduct.title}
                    className="w-full h-full object-contain"
                    iconClassName="w-8 h-8 text-slate-400"
                  />
                </div>
                {offlinePreviewProduct.images && offlinePreviewProduct.images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {offlinePreviewProduct.images.map((imgUrl, idx) => (
                      <div
                        key={`${offlinePreviewProduct.id}-img-${idx}`}
                        className="w-14 h-14 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden shrink-0 dark:border-slate-700 dark:bg-slate-950"
                      >
                        <ResilientProductImage src={imgUrl} alt={offlinePreviewProduct.title} />
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {offlinePreviewProduct.title}
                  </h4>
                  <p className="text-base font-mono font-bold text-teal-700 mt-1 dark:text-teal-400">
                    {formatTaka(offlinePreviewProduct.selling_price, lang)}
                  </p>
                  {offlinePreviewProduct.category && (
                    <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
                      {isBn
                        ? `ক্যাটাগরি: ${offlinePreviewProduct.category} · স্টক: ${offlinePreviewProduct.stock}`
                        : `Category: ${offlinePreviewProduct.category} · Stock: ${offlinePreviewProduct.stock}`}
                    </p>
                  )}
                </div>
                {offlinePreviewProduct.description && (
                  <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 dark:text-slate-400 dark:bg-slate-950 dark:border-slate-800">
                    {offlinePreviewProduct.description}
                  </p>
                )}
              </div>

              <div className="p-4 border-t border-slate-100 flex items-center gap-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleSelectProductFromPicker(offlinePreviewProduct)}
                  style={{ backgroundColor: brandColor, color: brandContrast }}
                  className="flex-1 min-h-[42px] px-4 text-sm font-semibold rounded-xl cursor-pointer"
                >
                  {isBn ? 'এই প্রোডাক্টটি বাছাই করুন' : 'Select This Product'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // ============================================================================
  // LANDING PAGES LIST & MANAGEMENT VIEW
  // ============================================================================
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 dark:text-slate-100">
            <span className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center dark:text-teal-300">
              <LayoutTemplate className="w-5 h-5" />
            </span>
            <span>{isBn ? 'প্রোডাক্ট ল্যান্ডিং পেজ' : 'Product Landing Pages'}</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1 dark:text-slate-400">
            {isBn
              ? 'ফেসবুক অ্যাড ও দ্রুত অর্ডারের জন্য সহজ এক-পেজ অফার পেজ তৈরি ও শেয়ার করুন।'
              : 'Create simple one-page offer pages to boost sales from social ads and links.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateBuilder}
          style={{ backgroundColor: brandColor, color: brandContrast }}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl hover:brightness-95 active:scale-[0.97] transition-all shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isBn ? 'নতুন ল্যান্ডিং পেজ' : 'Create Landing Page'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between gap-2 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedMsg(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse dark:bg-slate-900 dark:border-slate-700" />
          ))}
        </div>
      ) : tableMissing ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3 dark:bg-slate-900 dark:border-slate-700">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto dark:bg-slate-800 dark:text-slate-400">
            <LayoutTemplate className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isBn ? 'ল্যান্ডিং পেজ বিল্ডার প্রস্তুত' : 'Landing Page Builder Ready'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto dark:text-slate-400">
            {isBn
              ? 'আপনার প্রথম প্রোডাক্ট ল্যান্ডিং পেজ তৈরি করতে নিচের বাটনে ক্লিক করুন।'
              : 'Click below to create your first product landing page.'}
          </p>
          <button
            type="button"
            onClick={openCreateBuilder}
            style={{ backgroundColor: brandColor, color: brandContrast }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'প্রথম পেজ তৈরি করুন' : 'Create First Page'}</span>
          </button>
        </div>
      ) : landingPages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3 dark:bg-slate-900 dark:border-slate-700">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto dark:bg-teal-950/40 dark:text-teal-400">
            <LayoutTemplate className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isBn ? 'এখনো কোনো ল্যান্ডিং পেজ নেই' : 'No landing pages yet'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto dark:text-slate-400">
            {isBn
              ? 'পণ্যের বিশেষত্ব, কম্বো প্যাকেজ ও অফার টাইমারসহ সুন্দর সেলস পেজ তৈরি করুন।'
              : 'Build an offer page with key benefits, combo packages, and a countdown timer.'}
          </p>
          <button
            type="button"
            onClick={openCreateBuilder}
            style={{ backgroundColor: brandColor, color: brandContrast }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'নতুন ল্যান্ডিং পেজ তৈরি করুন' : 'Create First Page'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {landingPages.map((page) => {
            const linkedProd = page.product_id ? productById.get(page.product_id) : undefined;
            const thumb = page.hero_image || getPrimaryProductImage(linkedProd) || undefined;
            const liveUrl = getLandingPageUrl(store, page.slug);
            const isCopied = copiedPageId === page.id;

            return (
              <div
                key={page.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4 dark:bg-slate-900 dark:border-slate-700"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800 dark:border-slate-700">
                    <ResilientProductImage
                      src={thumb}
                      alt={page.title}
                      iconClassName="w-6 h-6 text-slate-400"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate dark:text-slate-100">
                        {page.title}
                      </h2>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-full border${
                          page.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900/70'
                            : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {page.is_active
                          ? isBn
                            ? 'চালু আছে'
                            : 'Active'
                          : isBn
                            ? 'বন্ধ আছে'
                            : 'Draft'}
                      </span>
                    </div>

                    {linkedProd && (
                      <p className="text-xs text-slate-600 truncate dark:text-slate-400">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {isBn ? 'প্রোডাক্ট: ' : 'Product: '}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{linkedProd.title}</span>
                        {' · '}
                        <span className="font-mono">{formatTaka(linkedProd.selling_price, lang)}</span>
                      </p>
                    )}

                    <p className="text-[11px] font-mono text-slate-400 truncate">{liveUrl}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatDateTime(page.created_at, lang)} · {page.packages.length}{' '}
                      {isBn ? 'টি প্যাকেজ' : 'packages'}
                    </p>
                  </div>
                </div>

                {/* Controls: Active/Draft Toggle, Copy Link, Preview, Edit, Delete */}
                <div className="flex items-center gap-2 flex-wrap shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={page.is_active}
                    disabled={togglingId === page.id}
                    aria-label={
                      page.is_active
                        ? isBn
                          ? 'বন্ধ করুন'
                          : 'Set Draft'
                        : isBn
                          ? 'চালু করুন'
                          : 'Set Active'
                    }
                    onClick={() => handleToggleActive(page)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200${
                      page.is_active ? 'bg-emerald-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                        page.is_active ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => copyTextWithFallback(liveUrl, page.id)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">
                          {isBn ? 'কপি হয়েছে!' : 'Copied!'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isBn ? 'লিংক কপি' : 'Copy Link'}</span>
                      </>
                    )}
                  </button>

                  <a
                    href={liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isBn ? 'প্রিভিউ' : 'Preview'}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => openEditBuilder(page)}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isBn ? 'এডিট' : 'Edit'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(page)}
                    aria-label={isBn ? 'মুছুন' : 'Delete'}
                    className="min-w-[36px] min-h-[36px] rounded-xl text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center justify-center cursor-pointer dark:bg-rose-950/40 dark:border-rose-900/70"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={isBn ? 'ল্যান্ডিং পেজ মুছে ফেলবেন?' : 'Delete Landing Page?'}
        message={
          isBn
            ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.title}" ল্যান্ডিং পেজটি স্থায়ীভাবে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete "${deleteTarget?.title}"?`
        }
        confirmLabel={isBn ? 'মুছে ফেলুন' : 'Delete'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function buildDefaultFaqs(lang: Language): LandingPageFaq[] {
  if (lang === 'bn') {
    return [
      {
        id: makeUid('faq'),
        question: 'ডেলিভারি পেতে কত দিন সময় লাগবে?',
        answer: 'অর্ডার কনফার্ম করার পর সারা বাংলাদেশে দ্রুত কুরিয়ারের মাধ্যমে ডেলিভারি করা হয়।',
      },
      {
        id: makeUid('faq'),
        question: 'আগে থেকে কি কোনো টাকা দিতে হবে?',
        answer: 'না, পণ্য হাতে পেয়ে চেক করে সম্পূর্ণ টাকা ডেলিভারিম্যানের কাছে দিতে পারবেন।',
      },
    ];
  }
  return [
    {
      id: makeUid('faq'),
      question: 'Do I need to pay in advance?',
      answer: 'No, Cash on Delivery is available across Bangladesh — pay when your parcel arrives.',
    },
    {
      id: makeUid('faq'),
      question: 'How long will delivery take?',
      answer: 'Orders are dispatched quickly via courier right after confirmation.',
    },
  ];
}

function buildStarterForm(store: StoreRecord, lang: Language): BuilderFormState {
  const isBn = lang === 'bn';
  return {
    product_id: '',
    title: '',
    slug: '',
    headline: '',
    subheadline: isBn ? DEFAULT_SUBHEADLINE_BN : DEFAULT_SUBHEADLINE_EN,
    hero_image: '',
    video_url: '',
    accent_color: store.primary_color || '#0F766E',
    cta_text: isBn ? DEFAULT_CTA_BN : DEFAULT_CTA_EN,
    show_countdown: true,
    countdown_mode: 'duration',
    countdown_end_at: defaultEndDateTimeLocal(),
    countdown_days: '0',
    countdown_hours: '2',
    countdown_minutes: '30',
    benefits: isBn ? [...DEFAULT_STARTER_BENEFITS_BN] : [...DEFAULT_STARTER_BENEFITS_EN],
    packages: [
      {
        id: makeUid('pkg'),
        name: isBn ? '১ পিস রেগুলার প্যাক' : '1 Piece Regular Pack',
        quantity: 1,
        price: 0,
        badge: isBn ? 'সেরা অফার' : 'Most Popular',
      },
      {
        id: makeUid('pkg'),
        name: isBn ? '২ পিস কম্বো অফার' : '2 Pieces Combo Offer',
        quantity: 2,
        price: 0,
        badge: isBn ? 'ফ্রি ডেলিভারি' : 'Free Delivery',
      },
    ],
    faqs: buildDefaultFaqs(lang),
    fb_pixel_id: (store.store_pixel_id || store.payment_config?.marketing?.fb_pixel_id || '').replace(
      /\D/g,
      ''
    ),
    tiktok_pixel_id: store.tiktok_pixel_id || store.payment_config?.marketing?.tiktok_pixel_id || '',
    ga4_measurement_id:
      store.ga4_measurement_id || store.payment_config?.marketing?.ga4_measurement_id || '',
    gtm_container_id:
      store.gtm_container_id || store.payment_config?.marketing?.gtm_container_id || '',
    custom_pixel_code:
      store.custom_pixel_code || store.payment_config?.marketing?.custom_pixel_code || '',
    is_active: true,
  };
}
