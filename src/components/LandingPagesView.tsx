import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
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
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor } from '../lib/colorUtils';
import { formatDateTime, formatTaka } from '../lib/i18n';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  getLandingPageUrl,
  sanitizeLandingPageSlug,
} from '../lib/storeUrl';
import {
  deleteStoreLandingPage,
  formatSupabaseError,
  toggleLandingPageActive,
  upsertStoreLandingPage,
} from '../lib/supabase';
import {
  getPrimaryProductImage,
  LandingPageFaq,
  LandingPagePackage,
  LandingPageRecord,
  Language,
  ProductRecord,
  StoreRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';
import { ResilientProductImage } from './ResilientProductImage';

interface LandingPagesViewProps {
  store: StoreRecord;
  lang: Language;
  products: ProductRecord[];
  landingPages: LandingPageRecord[];
  tableMissing?: boolean;
  loading: boolean;
  onLandingPagesChange: (next: LandingPageRecord[]) => void;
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

const DEFAULT_STARTER_BENEFITS = [
  '১০০% অরিজিনাল প্রোডাক্টের নিশ্চয়তা',
  'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি',
  'পণ্য হাতে পেয়ে চেক করে নেওয়ার সুবিধা',
];

const DEFAULT_STARTER_BENEFITS_EN = [
  '100% Authentic & Quality Checked Product',
  'Fast Cash on Delivery Across Bangladesh',
  'Inspect Your Parcel Before Final Payment',
];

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
  countdown_minutes: string;
  benefits: string[];
  packages: LandingPagePackage[];
  faqs: LandingPageFaq[];
  fb_pixel_id: string;
  is_active: boolean;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function LandingPagesView({
  store,
  lang,
  products,
  landingPages,
  tableMissing = false,
  loading,
  onLandingPagesChange,
}: LandingPagesViewProps) {
  const { stepBack } = useBackNav();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);

  const [form, setForm] = useState<BuilderFormState>(() => buildStarterForm(null, store, lang));
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedPageId, setCopiedPageId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LandingPageRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useBackLayer(mode === 'editor', () => {
    setMode('list');
    setEditingId(null);
    setErrorMsg(null);
  });
  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null));

  const productById = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const brandColor = store.primary_color || '#0F766E';
  const brandContrast = getContrastTextColor(brandColor);

  const openCreateBuilder = () => {
    const defaultProduct = products[0] ?? null;
    setForm(buildStarterForm(defaultProduct, store, lang));
    setEditingId(null);
    setSlugTouched(false);
    setErrorMsg(null);
    setSavedMsg(null);
    setMode('editor');
  };

  const openEditBuilder = (page: LandingPageRecord) => {
    setForm({
      product_id: page.product_id || '',
      title: page.title,
      slug: page.slug,
      headline: page.headline,
      subheadline: page.subheadline,
      hero_image: page.hero_image || '',
      video_url: page.video_url || '',
      accent_color: page.accent_color || brandColor,
      cta_text: page.cta_text || 'অর্ডার করতে চাই',
      show_countdown: page.show_countdown,
      countdown_minutes: String(page.countdown_minutes || 30),
      benefits:
        page.benefits.length > 0
          ? [...page.benefits]
          : lang === 'bn'
            ? [...DEFAULT_STARTER_BENEFITS]
            : [...DEFAULT_STARTER_BENEFITS_EN],
      packages:
        page.packages.length > 0
          ? page.packages.map((p) => ({ ...p }))
          : [
              {
                id: makeUid('pkg'),
                name: lang === 'bn' ? '১ পিস রেগুলার অফার' : '1 Unit Standard Pack',
                quantity: 1,
                price:
                  Number(
                    (page.product_id ? productById.get(page.product_id)?.selling_price : 0) || 990
                  ) || 990,
                badge: '',
              },
            ],
      faqs:
        page.faqs.length > 0
          ? page.faqs.map((f) => ({ ...f }))
          : buildDefaultFaqs(lang),
      fb_pixel_id: page.fb_pixel_id || '',
      is_active: page.is_active,
    });
    setEditingId(page.id);
    setSlugTouched(true);
    setErrorMsg(null);
    setSavedMsg(null);
    setMode('editor');
  };

  const handleSelectProduct = (productId: string) => {
    const selected = productById.get(productId);
    setForm((prev) => {
      if (!selected) {
        return { ...prev, product_id: '' };
      }
      const primaryImg = getPrimaryProductImage(selected) || '';
      const basePrice = Number(selected.selling_price || 0);
      const nextTitle = prev.title.trim() ? prev.title : selected.title;
      const nextSlug = slugTouched
        ? prev.slug
        : sanitizeLandingPageSlug(nextTitle) || `offer-${selected.id.slice(0, 6)}`;

      const updatedPackages =
        prev.packages.length > 0
          ? prev.packages.map((pkg, idx) =>
              idx === 0 && basePrice > 0
                ? {
                    ...pkg,
                    name: pkg.name || `${selected.title} (1x)`,
                    price: basePrice,
                  }
                : pkg
            )
          : [
              {
                id: makeUid('pkg'),
                name: lang === 'bn' ? `${selected.title} — ১টি` : `${selected.title} (1 Unit)`,
                quantity: 1,
                price: basePrice,
                badge: 'Most Popular',
              },
            ];

      return {
        ...prev,
        product_id: selected.id,
        title: nextTitle,
        slug: nextSlug,
        hero_image: primaryImg || prev.hero_image,
        headline: prev.headline.trim()
          ? prev.headline
          : lang === 'bn'
            ? `${selected.title} — সীমিত সময়ের স্পেশাল অফার!`
            : `${selected.title} — Limited-Time Special Offer!`,
        packages: updatedPackages,
      };
    });
  };

  const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 1280,
        maxHeight: 1280,
        targetMaxKB: 95,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'products');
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
      sanitizeLandingPageSlug(form.slug || cleanTitle) ||
      `lp-${Date.now().toString(36)}`;

    if (!cleanTitle) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে ল্যান্ডিং পেজের একটি শিরোনাম লিখুন।'
          : 'Please enter a Landing Page Title.'
      );
      return;
    }
    if (!cleanHeadline) {
      setErrorMsg(
        lang === 'bn'
          ? 'হিরো সেকশনের জন্য একটি আকর্ষণীয় হেডলাইন লিখুন।'
          : 'Please enter a Hero Headline.'
      );
      return;
    }

    const cleanBenefits = form.benefits.map((b) => b.trim()).filter(Boolean);
    const cleanPackages = form.packages
      .map((p) => ({
        ...p,
        name: p.name.trim(),
        quantity: Math.max(1, Math.round(Number(p.quantity || 1))),
        price: Math.max(0, Number(p.price || 0)),
        badge: (p.badge || '').trim(),
      }))
      .filter((p) => p.name.length > 0);
    const cleanFaqs = form.faqs
      .map((f) => ({
        ...f,
        question: f.question.trim(),
        answer: f.answer.trim(),
      }))
      .filter((f) => f.question.length > 0 && f.answer.length > 0);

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
          cta_text: form.cta_text.trim() || 'অর্ডার করতে চাই',
          countdown_minutes: Math.max(1, Math.round(Number(form.countdown_minutes || 30))),
          show_countdown: form.show_countdown,
          benefits: cleanBenefits,
          packages: cleanPackages,
          faqs: cleanFaqs,
          fb_pixel_id: form.fb_pixel_id.trim() || null,
          is_active: form.is_active,
        },
        editingId || undefined
      );

      if (editingId) {
        onLandingPagesChange(
          landingPages.map((p) => (p.id === editingId ? saved : p))
        );
      } else {
        onLandingPagesChange([
          saved,
          ...landingPages.filter((p) => p.id !== saved.id),
        ]);
      }

      setMode('list');
      setEditingId(null);
      setSavedMsg(
        lang === 'bn'
          ? `"${saved.title}" ল্যান্ডিং পেজ সফলভাবে সেভ হয়েছে!`
          : `Landing page "${saved.title}" saved successfully!`
      );
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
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
      onLandingPagesChange(
        landingPages.map((p) => (p.id === page.id ? updated : p))
      );
    } catch (err) {
      // Revert optimistic toggle on error
      onLandingPagesChange(
        landingPages.map((p) => (p.id === page.id ? { ...p, is_active: page.is_active } : p))
      );
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setTogglingId(null);
    }
  };

  const handleCopyLink = async (page: LandingPageRecord) => {
    const url = getLandingPageUrl(store, page.slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPageId(page.id);
      window.setTimeout(() => {
        setCopiedPageId((curr) => (curr === page.id ? null : curr));
      }, 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteStoreLandingPage(store.id, deleteTarget.id);
      onLandingPagesChange(landingPages.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setDeleting(false);
    }
  };

  // ============================================================================
  // BUILDER FORM VIEW (Create / Edit)
  // ============================================================================
  if (mode === 'editor') {
    const previewSlug =
      sanitizeLandingPageSlug(form.slug || form.title) || 'offer';
    const livePreviewUrl = getLandingPageUrl(store, previewSlug);
    const activeAccent = form.accent_color || brandColor;
    const activeAccentContrast = getContrastTextColor(activeAccent);

    return (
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
              aria-label={lang === 'bn' ? 'তালিকায় ফিরুন' : 'Back to list'}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {editingId
                  ? lang === 'bn'
                    ? 'ল্যান্ডিং পেজ এডিট করুন'
                    : 'Edit Landing Page'
                  : lang === 'bn'
                    ? 'নতুন ল্যান্ডিং পেজ তৈরি করুন'
                    : 'Create New Landing Page'}
              </h1>
              <p className="text-xs text-slate-500 font-mono truncate max-w-[280px] sm:max-w-md">
                {livePreviewUrl}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
              />
              <span>
                {form.is_active
                  ? lang === 'bn'
                    ? 'লাইভ (Active)'
                    : 'Active (Live)'
                  : lang === 'bn'
                    ? 'ড্রাফট (Draft)'
                    : 'Draft'}
              </span>
            </label>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Section 1: Linked Product & Page URL */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Package className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              {lang === 'bn'
                ? '১. প্রোডাক্ট ও পেজ লিংক সেটআপ'
                : '1. Linked Product & Page URL'}
            </h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lp-product" className="block text-xs font-semibold text-slate-700">
              {lang === 'bn' ? 'প্রোডাক্ট নির্বাচন করুন' : 'Select Linked Product'}
            </label>
            <select
              id="lp-product"
              value={form.product_id}
              onChange={(e) => handleSelectProduct(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
            >
              <option value="">
                {lang === 'bn'
                  ? '-- প্রোডাক্ট সিলেক্ট করুন (অটো-ফিল হবে) --'
                  : '-- Choose a product (auto-fills image & price) --'}
              </option>
              {products.map((prod) => (
                <option key={prod.id} value={prod.id}>
                  {prod.title} — {formatTaka(prod.selling_price, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="lp-title" className="block text-xs font-semibold text-slate-700">
                {lang === 'bn' ? 'পেজের শিরোনাম (Page Title) *' : 'Page Title *'}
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
                placeholder={
                  lang === 'bn' ? 'যেমন: প্রিমিয়াম স্মার্টওয়াচ অফার' : 'e.g., Premium Smartwatch Offer'
                }
                className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lp-slug" className="block text-xs font-semibold text-slate-700">
                {lang === 'bn' ? 'URL স্লাগ (Slug)' : 'URL Slug'}
              </label>
              <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden focus-within:border-teal-600 bg-slate-50/50">
                <span className="px-2.5 text-xs font-mono text-slate-500 bg-slate-100 border-r border-slate-200 min-h-[42px] flex items-center shrink-0">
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
                  placeholder="smartwatch-offer"
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Hero Banner, Headline, Video, Color, Countdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Sparkles className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">
              {lang === 'bn'
                ? '২. হিরো সেকশন ও কাউন্টডাউন অফার'
                : '2. Hero Section, CTA & Countdown Timer'}
            </h2>
          </div>

          <div className="space-y-1">
            <label htmlFor="lp-headline" className="block text-xs font-semibold text-slate-700">
              {lang === 'bn' ? 'আকর্ষণীয় হেডলাইন (Headline) *' : 'Catchy Headline *'}
            </label>
            <input
              id="lp-headline"
              type="text"
              required
              value={form.headline}
              onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: মাত্র ৪৯০ টাকায় প্রিমিয়াম কম্বো — আজই অর্ডার করুন!'
                  : 'e.g., Grab Our Best-Selling Bundle at 40% Off Today!'
              }
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="lp-subheadline" className="block text-xs font-semibold text-slate-700">
              {lang === 'bn' ? 'সাব-হেডলাইন (Subheadline)' : 'Subheadline'}
            </label>
            <textarea
              id="lp-subheadline"
              rows={2}
              value={form.subheadline}
              onChange={(e) => setForm((f) => ({ ...f, subheadline: e.target.value }))}
              placeholder={
                lang === 'bn'
                  ? 'পণ্যের মূল বিশেষত্ব এবং অফারের সংক্ষিপ্ত বিবরণ লিখুন...'
                  : 'Briefly explain the offer and why shoppers should act now...'
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
            />
          </div>

          {/* Hero Banner Image Upload + URL */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              {lang === 'bn'
                ? 'হিরো ব্যানার ছবি (আপলোড বা URL)'
                : 'Hero Banner Image (Upload or URL)'}
            </label>
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              <div className="w-full sm:w-36 h-28 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                <ResilientProductImage
                  src={form.hero_image || undefined}
                  alt={form.title || 'Hero banner'}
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
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {uploadingImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {uploadingImage
                        ? lang === 'bn'
                          ? 'আপলোড হচ্ছে...'
                          : 'Uploading...'
                        : lang === 'bn'
                          ? 'ব্যানার আপলোড করুন'
                          : 'Upload Banner'}
                    </span>
                  </button>
                  {form.hero_image && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, hero_image: '' }))}
                      className="min-h-[38px] px-3 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer"
                    >
                      {lang === 'bn' ? 'ছবি সরান' : 'Remove'}
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={form.hero_image}
                  onChange={(e) => setForm((f) => ({ ...f, hero_image: e.target.value }))}
                  placeholder="https://..."
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="lp-video" className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {lang === 'bn' ? 'ভিডিও লিংক (YouTube / Facebook)' : 'Optional Video URL'}
                </span>
              </label>
              <input
                id="lp-video"
                type="url"
                value={form.video_url}
                onChange={(e) => setForm((f) => ({ ...f, video_url: e.target.value }))}
                placeholder="https://youtube.com/watch?v=..."
                className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lp-cta" className="block text-xs font-semibold text-slate-700">
                {lang === 'bn' ? 'অর্ডার বাটনের লেখা (CTA Text)' : 'CTA Button Text'}
              </label>
              <input
                id="lp-cta"
                type="text"
                value={form.cta_text}
                onChange={(e) => setForm((f) => ({ ...f, cta_text: e.target.value }))}
                placeholder="অর্ডার করতে চাই"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {/* Accent Color Picker & Countdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-slate-400" />
                <span>{lang === 'bn' ? 'থিম অ্যাক্সেন্ট কালার' : 'Accent Color'}</span>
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
                  value={/^#[0-9A-Fa-f]{6}$/.test(form.accent_color) ? form.accent_color : '#0F766E'}
                  onChange={(e) => setForm((f) => ({ ...f, accent_color: e.target.value }))}
                  className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer bg-white p-0.5"
                />
                <span
                  style={{ backgroundColor: activeAccent, color: activeAccentContrast }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
                >
                  {form.cta_text.trim() || 'অর্ডার করতে চাই'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {lang === 'bn' ? 'কাউন্টডাউন টাইমার দেখান' : 'Show Countdown Timer'}
                  </span>
                </label>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.show_countdown}
                  onClick={() => setForm((f) => ({ ...f, show_countdown: !f.show_countdown }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    form.show_countdown ? 'bg-teal-600' : 'bg-slate-200'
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
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={form.countdown_minutes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, countdown_minutes: e.target.value }))
                    }
                    className="w-24 min-h-[38px] px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                  <span className="text-xs text-slate-500">
                    {lang === 'bn' ? 'মিনিটের অফার টাইমার' : 'minutes countdown duration'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 3: Why Buy From Us (Benefits List) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === 'bn'
                    ? '৩. কেন আমাদের থেকে কিনবেন? (Benefits)'
                    : '3. Why Buy From Us (Benefits List)'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {lang === 'bn'
                    ? 'ক্রেতাদের আস্থা অর্জনের মূল কারণগুলো যোগ বা এডিট করুন'
                    : 'Highlight trust guarantees and reasons buyers choose your store'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, benefits: [...f.benefits, ''] }))}
              className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সুবিধা যোগ' : 'Add Benefit'}</span>
            </button>
          </div>

          <div className="space-y-2">
            {form.benefits.map((benefit, idx) => (
              <div key={`benefit-${idx}`} className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 text-xs font-bold">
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
                    lang === 'bn'
                      ? 'যেমন: ৭ দিনের ইজি রিটার্ন সুবিধা'
                      : 'e.g., Fast nationwide delivery'
                  }
                  className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      benefits: f.benefits.filter((_, i) => i !== idx),
                    }))
                  }
                  aria-label="Remove benefit"
                  className="w-9 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4: Offer Packages / Pricing Tiers */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-indigo-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === 'bn'
                    ? '৪. অফার প্যাকেজ ও প্রাইস টিয়ার (Packages)'
                    : '4. Offer Packages / Pricing Tiers'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {lang === 'bn'
                    ? 'কাস্টমার ১টি, ২টি বা কম্বো প্যাকেজ সিলেক্ট করে অর্ডার করতে পারবে'
                    : 'Let shoppers choose between single units, combos, or free-delivery tiers'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  packages: [
                    ...f.packages,
                    {
                      id: makeUid('pkg'),
                      name: '',
                      quantity: f.packages.length + 1,
                      price: 0,
                      badge: '',
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্যাকেজ যোগ' : 'Add Package'}</span>
            </button>
          </div>

          <div className="space-y-3">
            {form.packages.map((pkg, idx) => (
              <div
                key={pkg.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    {lang === 'bn' ? `প্যাকেজ #${idx + 1}` : `Package #${idx + 1}`}
                  </span>
                  {form.packages.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          packages: f.packages.filter((p) => p.id !== pkg.id),
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'মুছুন' : 'Remove'}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5 space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600">
                      {lang === 'bn' ? 'প্যাকেজের নাম' : 'Package Name'}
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
                      placeholder={lang === 'bn' ? 'যেমন: ২ পিস কম্বো অফার' : 'e.g., 2 Pcs Combo Pack'}
                      className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600">
                      {lang === 'bn' ? 'পরিমাণ' : 'Qty'}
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
                      className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600">
                      {lang === 'bn' ? 'মূল্য (৳)' : 'Price (৳)'}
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
                      className="w-full min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600">
                      {lang === 'bn' ? 'ব্যাজ (ঐচ্ছিক)' : 'Badge (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={pkg.badge || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((f) => ({
                          ...f,
                          packages: f.packages.map((p) =>
                            p.id === pkg.id ? { ...p, badge: val } : p
                          ),
                        }));
                      }}
                      placeholder="Most Popular / Free Delivery"
                      className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 5: FAQ Builder */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-sky-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === 'bn' ? '৫. সাধারণ প্রশ্ন ও উত্তর (FAQ)' : '5. Frequently Asked Questions (FAQ)'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {lang === 'bn'
                    ? 'ক্রেতাদের সাধারণ প্রশ্নের উত্তর আগে থেকেই দিয়ে রাখুন'
                    : 'Answer common buyer questions right on the landing page'}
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
              className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'FAQ যোগ' : 'Add FAQ'}</span>
            </button>
          </div>

          <div className="space-y-3">
            {form.faqs.map((faq, idx) => (
              <div
                key={faq.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">FAQ #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        faqs: f.faqs.filter((item) => item.id !== faq.id),
                      }))
                    }
                    className="text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                  >
                    {lang === 'bn' ? 'মুছুন' : 'Remove'}
                  </button>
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
                  placeholder={lang === 'bn' ? 'প্রশ্ন লিখুন...' : 'Question...'}
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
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
                  placeholder={lang === 'bn' ? 'উত্তর লিখুন...' : 'Answer...'}
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Section 6: Optional Facebook Pixel ID */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {lang === 'bn'
                ? '৬. মার্কেটিং পিক্সেল (ঐচ্ছিক)'
                : '6. Marketing Pixel (Optional)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'এই নির্দিষ্ট ল্যান্ডিং পেজের অ্যাড কনভার্সন ট্র্যাক করতে Facebook Pixel ID দিন।'
                : 'Track ad conversions specifically for this landing page with a Facebook Pixel ID.'}
            </p>
          </div>
          <input
            type="text"
            value={form.fb_pixel_id}
            onChange={(e) => setForm((f) => ({ ...f, fb_pixel_id: e.target.value }))}
            placeholder={
              store.payment_config?.marketing?.fb_pixel_id || 'e.g., 123456789012345'
            }
            className="w-full sm:max-w-sm min-h-[42px] px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
          />
        </div>

        {/* Submit Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              setMode('list');
              setEditingId(null);
            }}
            className="min-h-[44px] px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            {lang === 'bn' ? 'বাতিল' : 'Cancel'}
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
                ? lang === 'bn'
                  ? 'সেভ হচ্ছে...'
                  : 'Saving...'
                : editingId
                  ? lang === 'bn'
                    ? 'আপডেট সেভ করুন'
                    : 'Save Changes'
                  : lang === 'bn'
                    ? 'ল্যান্ডিং পেজ পাবলিশ করুন'
                    : 'Publish Landing Page'}
            </span>
          </button>
        </div>
      </form>
    );
  }

  // ============================================================================
  // LANDING PAGES LIST & MANAGEMENT VIEW
  // ============================================================================
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center">
              <LayoutTemplate className="w-5 h-5" />
            </span>
            <span>
              {lang === 'bn' ? 'প্রোডাক্ট ল্যান্ডিং পেজ বিল্ডার' : 'Product Landing Page Builder'}
            </span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {lang === 'bn'
              ? 'ফেসবুক অ্যাড ও হাই-কনভার্সন সেলসের জন্য এক-পেজ প্রোডাক্ট অফার পেজ তৈরি ও শেয়ার করুন।'
              : 'Build high-converting single-product offer pages for your social ads and campaigns.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateBuilder}
          style={{ backgroundColor: brandColor, color: brandContrast }}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl hover:brightness-95 active:scale-[0.97] transition-all shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'bn' ? 'নতুন ল্যান্ডিং পেজ' : 'Create Landing Page'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between gap-2">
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
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : tableMissing ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <LayoutTemplate className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900">
            {lang === 'bn' ? 'ল্যান্ডিং পেজ বিল্ডার প্রস্তুত' : 'Landing Page Builder Ready'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {lang === 'bn'
              ? 'আপনার প্রথম প্রোডাক্ট ল্যান্ডিং পেজ তৈরি করতে নিচের বাটনে ক্লিক করুন।'
              : 'Click below to create your first high-converting product landing page.'}
          </p>
          <button
            type="button"
            onClick={openCreateBuilder}
            style={{ backgroundColor: brandColor, color: brandContrast }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'bn' ? 'প্রথম পেজ তৈরি করুন' : 'Create First Page'}</span>
          </button>
        </div>
      ) : landingPages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
            <LayoutTemplate className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900">
            {lang === 'bn' ? 'এখনো কোনো ল্যান্ডিং পেজ নেই' : 'No landing pages created yet'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {lang === 'bn'
              ? 'ক্রেতাদের জন্য আকর্ষণীয় হেডলাইন, প্যাকেজ অফার ও কাউন্টডাউন টাইমারসহ এক-পেজ সেলস পেজ তৈরি করুন।'
              : 'Build a dedicated offer page with countdown timer, trust points, combo packages, and FAQ for your ads.'}
          </p>
          <button
            type="button"
            onClick={openCreateBuilder}
            style={{ backgroundColor: brandColor, color: brandContrast }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'bn' ? 'নতুন ল্যান্ডিং পেজ তৈরি করুন' : 'Create Landing Page'}</span>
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
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                    <ResilientProductImage
                      src={thumb}
                      alt={page.title}
                      iconClassName="w-6 h-6 text-slate-400"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                        {page.title}
                      </h2>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                          page.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {page.is_active
                          ? lang === 'bn'
                            ? 'লাইভ'
                            : 'Active'
                          : lang === 'bn'
                            ? 'ড্রাফট'
                            : 'Draft'}
                      </span>
                    </div>

                    {linkedProd && (
                      <p className="text-xs text-slate-600 truncate">
                        <span className="font-medium text-slate-500">
                          {lang === 'bn' ? 'প্রোডাক্ট: ' : 'Product: '}
                        </span>
                        <span className="font-semibold text-slate-800">{linkedProd.title}</span>
                        {' · '}
                        <span className="font-mono">{formatTaka(linkedProd.selling_price, lang)}</span>
                      </p>
                    )}

                    <p className="text-[11px] font-mono text-slate-400 truncate">
                      {liveUrl}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatDateTime(page.created_at, lang)} · {page.packages.length}{' '}
                      {lang === 'bn' ? 'প্যাকেজ' : 'packages'}
                    </p>
                  </div>
                </div>

                {/* Controls: Active/Draft Toggle, Copy Link, Preview, Edit, Delete */}
                <div className="flex items-center gap-2 flex-wrap shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={page.is_active}
                    disabled={togglingId === page.id}
                    aria-label={page.is_active ? 'Set Draft' : 'Set Active'}
                    onClick={() => handleToggleActive(page)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      page.is_active ? 'bg-emerald-600' : 'bg-slate-200'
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
                    onClick={() => handleCopyLink(page)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">
                          {lang === 'bn' ? 'কপি হয়েছে!' : 'Copied!'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'লিংক কপি' : 'Copy Link'}</span>
                      </>
                    )}
                  </button>

                  <a
                    href={liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'প্রিভিউ' : 'Preview'}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => openEditBuilder(page)}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(page)}
                    aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                    className="min-w-[36px] min-h-[36px] rounded-xl text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center justify-center cursor-pointer"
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
        title={lang === 'bn' ? 'ল্যান্ডিং পেজ মুছে ফেলবেন?' : 'Delete Landing Page?'}
        message={
          lang === 'bn'
            ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.title}" ল্যান্ডিং পেজটি স্থায়ীভাবে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete "${deleteTarget?.title}"?`
        }
        confirmLabel={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
        cancelLabel={lang === 'bn' ? 'বাতিল' : 'Cancel'}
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
      answer: 'No, Cash on Delivery is available across Bangladesh — pay after receiving your parcel.',
    },
    {
      id: makeUid('faq'),
      question: 'Is the product 100% original?',
      answer: 'Yes, every item is quality-checked before dispatch for your complete peace of mind.',
    },
  ];
}

function buildStarterForm(
  defaultProduct: ProductRecord | null,
  store: StoreRecord,
  lang: Language
): BuilderFormState {
  const basePrice = Number(defaultProduct?.selling_price || 990) || 990;
  const heroImg = getPrimaryProductImage(defaultProduct) || '';
  const defaultTitle = defaultProduct
    ? defaultProduct.title
    : lang === 'bn'
      ? 'স্পেশাল অফার ল্যান্ডিং পেজ'
      : 'Special Offer Landing Page';

  return {
    product_id: defaultProduct?.id || '',
    title: defaultTitle,
    slug: sanitizeLandingPageSlug(defaultTitle) || 'special-offer',
    headline: defaultProduct
      ? lang === 'bn'
        ? `${defaultProduct.title} — সীমিত সময়ের স্পেশাল অফার!`
        : `${defaultProduct.title} — Limited-Time Special Offer!`
      : lang === 'bn'
        ? 'সেরা মানের প্রোডাক্ট এখন স্পেশাল ডিসকাউন্টে!'
        : 'Get Our Best-Selling Product at an Exclusive Offer!',
    subheadline:
      lang === 'bn'
        ? 'স্টক শেষ হওয়ার আগেই আপনার পছন্দের প্যাকেজটি অর্ডার করুন — ক্যাশ অন ডেলিভারি সুবিধা।'
        : 'Order your favorite package before stock runs out — fast Cash on Delivery nationwide.',
    hero_image: heroImg,
    video_url: '',
    accent_color: store.primary_color || '#0F766E',
    cta_text: 'অর্ডার করতে চাই',
    show_countdown: true,
    countdown_minutes: '30',
    benefits:
      lang === 'bn' ? [...DEFAULT_STARTER_BENEFITS] : [...DEFAULT_STARTER_BENEFITS_EN],
    packages: [
      {
        id: makeUid('pkg'),
        name: defaultProduct
          ? lang === 'bn'
            ? `${defaultProduct.title} (১টি)`
            : `${defaultProduct.title} (1 Unit)`
          : lang === 'bn'
            ? '১ পিস রেগুলার প্যাক'
            : '1 Unit Standard Pack',
        quantity: 1,
        price: basePrice,
        badge: 'Most Popular',
      },
      {
        id: makeUid('pkg'),
        name: lang === 'bn' ? '২ পিস কম্বো অফার' : '2 Units Value Combo',
        quantity: 2,
        price: Math.round(basePrice * 1.85),
        badge: 'Free Delivery',
      },
    ],
    faqs: buildDefaultFaqs(lang),
    fb_pixel_id: store.payment_config?.marketing?.fb_pixel_id || '',
    is_active: true,
  };
}
