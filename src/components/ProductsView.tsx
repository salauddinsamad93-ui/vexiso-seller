import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronDown,
  Copy,
  ImagePlus,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { hexToRgba } from '../lib/colorUtils';
import {
  COPY,
  formatDateTime,
  formatTaka,
  getCategoryLabel,
  getSubCategoriesForMainCategories,
  parseStoreCategories,
} from '../lib/i18n';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  collectProductImageUrls,
  deleteStorageFilesByUrls,
  deleteStoreProduct,
  formatSupabaseError,
  upsertStoreProduct,
} from '../lib/supabase';
import {
  getProductImages,
  getProductVideoUrl,
  Language,
  normalizeExtraDetails,
  normalizeVariantsTree,
  ProductExtraDetail,
  ProductRecord,
  ProductStatus,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';
import {
  createEmptyVariantsDraft,
  draftToTree,
  ProductVariantsBuilder,
  ProductVariantsTreeDraft,
  treeToDraft,
} from './ProductVariantsBuilder';
import { ResilientProductImage } from './ResilientProductImage';
import { SubCategorySelect } from './SubCategorySelect';

interface ProductsViewProps {
  storeId: string;
  storeCategory: string;
  primaryColor?: string | null;
  lang: Language;
  products: ProductRecord[];
  loading: boolean;
  onProductsChange: (next: ProductRecord[]) => void;
  onProductCascadeDeleted?: (
    productId: string,
    cascade: { deletedLandingPageIds: string[]; deletedReviewIds: string[] }
  ) => void;
  onManageStoreCategories: () => void;
  onErrorToast?: (title: string, message: string) => void;
}

const MAX_PRODUCT_IMAGES = 6;

interface ProductFormState {
  title: string;
  category: string;
  selling_price: string;
  original_price: string;
  stock: string;
  images: string[];
  video_url: string;
  description: string;
  is_flash_sale: boolean;
  status: ProductStatus;
  sku: string;
  warranty: string;
  sold_count: string;
  variants_tree: ProductVariantsTreeDraft;
  extra_details: ProductExtraDetail[];
  buying_price: string;
  min_price: string;
}

function parseExtraDetailsFromProduct(product: ProductRecord): ProductExtraDetail[] {
  const rows = normalizeExtraDetails(
    product.extra_details,
    product.specs,
    product.variants?._extra_details
  );
  return rows.length > 0 ? rows : [{ label: '', value: '' }];
}

export function ProductsView({
  storeId,
  storeCategory,
  primaryColor,
  lang,
  products,
  loading,
  onProductsChange,
  onProductCascadeDeleted,
  onManageStoreCategories,
  onErrorToast,
}: ProductsViewProps) {
  const t = COPY[lang];
  const themeColor = primaryColor || '#F85606';

  const defaultSubCategory = useMemo(() => {
    const groups = getSubCategoriesForMainCategories(parseStoreCategories(storeCategory));
    return groups[0]?.subCategories[0]?.value || 'Daily Essentials';
  }, [storeCategory]);

  const makeEmptyForm = (): ProductFormState => ({
    title: '',
    category: defaultSubCategory,
    selling_price: '',
    original_price: '',
    stock: '10',
    images: [],
    video_url: '',
    description: '',
    is_flash_sale: false,
    status: 'active',
    sku: '',
    warranty: '',
    sold_count: '',
    variants_tree: createEmptyVariantsDraft(),
    extra_details: [{ label: '', value: '' }],
    buying_price: '',
    min_price: '',
  });

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSessionKey, setModalSessionKey] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => makeEmptyForm());
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [compressionSummary, setCompressionSummary] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reportError = (msg: string, actionLabel?: string) => {
    setErrorMsg(msg);
    if (onErrorToast) {
      onErrorToast(
        actionLabel || (lang === 'bn' ? 'পণ্য সেভ করা যায়নি' : 'Could not save product'),
        msg
      );
    }
  };

  const { stepBack } = useBackNav();
  const [deleteTarget, setDeleteTarget] = useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedProductImagesRef = useRef<string[]>([]);
  const sessionUploadedUrlsRef = useRef<Set<string>>(new Set());

  useBackLayer(modalOpen, () => setModalOpen(false), { productEditorOpen: true });
  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null), {
    modalKey: 'delete-product',
  });

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        getCategoryLabel(p.category || '', lang).toLowerCase().includes(q)
    );
  }, [products, search, lang]);

  const openAddModal = () => {
    setEditingId(null);
    savedProductImagesRef.current = [];
    sessionUploadedUrlsRef.current.clear();
    setForm(makeEmptyForm());
    setMoreOptionsOpen(false);
    setCompressionSummary(null);
    setErrorMsg(null);
    setModalSessionKey((k) => k + 1);
    setModalOpen(true);
  };

  const openEditModal = (product: ProductRecord) => {
    const parsedDetails = parseExtraDetailsFromProduct(product);
    const resolvedTree = normalizeVariantsTree(product.variants_tree, product.variants);
    const resolvedCost =
      product.cost_price ?? product.buying_price ?? product.purchase_price ?? product.cost ?? null;

    savedProductImagesRef.current = collectProductImageUrls(product);
    sessionUploadedUrlsRef.current.clear();

    const hasAdvancedFilled = Boolean(
      getProductVideoUrl(product) ||
        product.is_flash_sale ||
        product.sku ||
        product.warranty ||
        (product.sold_count != null && product.sold_count > 0) ||
        (resolvedTree && resolvedTree.options.length > 0) ||
        product.variants?.colors?.length ||
        product.variants?.sizes?.length ||
        parsedDetails.some((s) => s.label || s.value) ||
        product.min_price != null
    );

    setEditingId(product.id);
    setForm({
      title: product.title || '',
      category: product.category || defaultSubCategory,
      selling_price: String(product.selling_price ?? ''),
      original_price: product.original_price != null ? String(product.original_price) : '',
      stock: String(product.stock ?? 10),
      images: getProductImages(product),
      video_url: getProductVideoUrl(product),
      description: product.description || '',
      is_flash_sale: Boolean(product.is_flash_sale),
      status: product.status === 'draft' ? 'draft' : 'active',
      sku: product.sku || '',
      warranty: product.warranty || '',
      sold_count:
        product.sold_count != null && product.sold_count > 0 ? String(product.sold_count) : '',
      variants_tree: treeToDraft(resolvedTree),
      extra_details: parsedDetails,
      buying_price: resolvedCost != null ? String(resolvedCost) : '',
      min_price: product.min_price != null ? String(product.min_price) : '',
    });
    setMoreOptionsOpen(hasAdvancedFilled);
    setCompressionSummary(null);
    setErrorMsg(null);
    setModalSessionKey((k) => k + 1);
    setModalOpen(true);
  };

  const handleCloneProduct = async (product: ProductRecord) => {
    if (cloningId) return;
    setCloningId(product.id);
    setErrorMsg(null);
    try {
      const gallery = getProductImages(product);
      const videoUrl = getProductVideoUrl(product) || null;
      const clonedDetails = normalizeExtraDetails(
        product.extra_details,
        product.specs,
        product.variants?._extra_details
      );
      const resolvedCost =
        product.cost_price ?? product.buying_price ?? product.purchase_price ?? product.cost ?? null;
      const resolvedTree = normalizeVariantsTree(product.variants_tree, product.variants);

      const cloned = await upsertStoreProduct(storeId, {
        title: `${product.title} (${lang === 'bn' ? 'কপি' : 'Copy'})`,
        category: product.category || defaultSubCategory,
        selling_price: Number(product.selling_price || 0),
        original_price: product.original_price ?? null,
        stock: Number(product.stock ?? 10),
        image_url: gallery[0] || null,
        image: gallery[0] || null,
        images: gallery,
        video_url: videoUrl,
        fb_video_url: videoUrl,
        is_flash_sale: Boolean(product.is_flash_sale),
        status: product.status === 'draft' ? 'draft' : 'active',
        sku: product.sku ? `${product.sku}-COPY` : null,
        warranty: product.warranty || null,
        sold_count: Number(product.sold_count || 0),
        variants_tree: resolvedTree,
        variants: {
          colors: product.variants?.colors || [],
          sizes: product.variants?.sizes || [],
          _gallery: gallery,
          _status: product.status === 'draft' ? 'draft' : 'active',
          _sku: product.sku ? `${product.sku}-COPY` : undefined,
          _warranty: product.warranty || undefined,
          _sold_count: Number(product.sold_count || 0),
          _variants_tree: resolvedTree,
        },
        extra_details: clonedDetails,
        specs: clonedDetails.map((d) => ({ key: d.label, value: d.value })),
        buying_price: resolvedCost,
        cost_price: resolvedCost,
        min_price: product.min_price ?? null,
        description: product.description || null,
      });
      onProductsChange([cloned, ...products]);
    } catch (err) {
      reportError(
        formatSupabaseError(err, lang),
        lang === 'bn' ? 'পণ্য ক্লোন করা যায়নি' : 'Could not clone product'
      );
    } finally {
      setCloningId(null);
    }
  };

  const handlePhotosUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - form.images.length;
    if (remainingSlots <= 0) {
      setErrorMsg(
        lang === 'bn'
          ? `সর্বোচ্চ ${MAX_PRODUCT_IMAGES}টি ছবি আপলোড করা যাবে।`
          : `You can upload up to ${MAX_PRODUCT_IMAGES} photos per product.`
      );
      return;
    }

    const batch = files.slice(0, remainingSlots);
    setCompressing(true);
    setErrorMsg(null);

    try {
      const uploadedUrls: string[] = [];
      let totalOrigKB = 0;
      let totalOutKB = 0;

      for (const file of batch) {
        const compressed = await compressImageToWebP(file, {
          maxWidth: 1000,
          maxHeight: 1000,
          targetMaxKB: 75,
        });
        const uploaded = await uploadOrEncodeWebP(compressed, storeId, 'products');
        uploadedUrls.push(uploaded.url);
        sessionUploadedUrlsRef.current.add(uploaded.url);
        totalOrigKB += compressed.originalSizeKB;
        totalOutKB += compressed.sizeKB;
      }

      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploadedUrls].slice(0, MAX_PRODUCT_IMAGES),
      }));
      setCompressionSummary(
        `${batch.length} ${lang === 'bn' ? 'টি ছবি' : batch.length > 1 ? 'photos' : 'photo'}: ${totalOrigKB} KB → ${totalOutKB} KB WebP`
      );
    } catch (err) {
      reportError(
        formatSupabaseError(err, lang),
        lang === 'bn' ? 'ছবি আপলোড ব্যর্থ হয়েছে' : 'Photo upload failed'
      );
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeImageAt = (index: number) => {
    const removedUrl = form.images[index];
    if (
      removedUrl &&
      sessionUploadedUrlsRef.current.has(removedUrl) &&
      !savedProductImagesRef.current.includes(removedUrl)
    ) {
      const usedElsewhere = products.some(
        (p) => p.id !== editingId && collectProductImageUrls(p).includes(removedUrl)
      );
      if (!usedElsewhere) {
        sessionUploadedUrlsRef.current.delete(removedUrl);
        void deleteStorageFilesByUrls([removedUrl]).catch(() => {});
      }
    }

    setForm((prev) => {
      const nextRemovedUrl = prev.images[index];
      const nextImages = prev.images.filter((_, i) => i !== index);
      const clearRemoved = (img: string | null) => (img === nextRemovedUrl ? null : img);
      return {
        ...prev,
        images: nextImages,
        variants_tree: {
          ...prev.variants_tree,
          options: prev.variants_tree.options.map((opt) => ({
            ...opt,
            image: clearRemoved(opt.image),
            sub_options: opt.sub_options.map((l2) => ({
              ...l2,
              image: clearRemoved(l2.image),
              sub_options: l2.sub_options.map((l3) => ({
                ...l3,
                image: clearRemoved(l3.image),
              })),
            })),
          })),
        },
      };
    });
  };

  const makePrimaryImage = (index: number) => {
    setForm((prev) => {
      if (index === 0 || index >= prev.images.length) return prev;
      const target = prev.images[index];
      const others = prev.images.filter((_, i) => i !== index);
      return { ...prev, images: [target, ...others] };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const sellingPrice = Number(form.selling_price);
    const originalPrice = form.original_price.trim() ? Number(form.original_price) : null;
    const rawStock = form.stock.trim();
    const parsedStock = rawStock === '' ? NaN : Math.floor(Number(rawStock));
    const rawBuying = form.buying_price.trim();
    const buyingPrice = rawBuying === '' ? NaN : Number(rawBuying);
    const minPrice = form.min_price.trim() ? Number(form.min_price) : null;

    if (form.images.length === 0) {
      reportError(
        lang === 'bn' ? 'কমপক্ষে ১টি পণ্যের ছবি যোগ করুন।' : 'Please add at least 1 product photo.'
      );
      return;
    }
    if (!form.title.trim()) {
      reportError(lang === 'bn' ? 'পণ্যের নাম লিখুন।' : 'Please enter a product title.');
      return;
    }
    if (rawBuying === '' || !Number.isFinite(buyingPrice) || buyingPrice < 0) {
      reportError(
        lang === 'bn'
          ? 'নিট লাভ হিসাবের জন্য কেনা / উৎপাদন খরচ (৳) লিখুন।'
          : 'Please enter the buying / cost price (৳) for accurate profit tracking.'
      );
      return;
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      reportError(
        lang === 'bn' ? 'সঠিক বিক্রয় মূল্য (৳) লিখুন।' : 'Please enter a valid selling price (৳).'
      );
      return;
    }
    if (rawStock === '' || !Number.isFinite(parsedStock) || parsedStock < 0) {
      reportError(
        lang === 'bn' ? 'পণ্যের স্টক সংখ্যা লিখুন।' : 'Please enter the stock quantity.'
      );
      return;
    }
    if (!form.description.trim()) {
      reportError(
        lang === 'bn' ? 'পণ্যের বিবরণ লিখুন।' : 'Please enter a product description.'
      );
      return;
    }
    const stock = parsedStock;

    const cleanExtraDetails = form.extra_details
      .map((row) => ({ label: row.label.trim(), value: row.value.trim() }))
      .filter((row) => row.label && row.value);
    const cleanSpecs = cleanExtraDetails.map((row) => ({ key: row.label, value: row.value }));

    const cleanVariantsTree = draftToTree(form.variants_tree, form.images);

    const soldCount = form.sold_count.trim()
      ? Math.max(0, Math.floor(Number(form.sold_count)))
      : 0;
    const cleanSku = form.sku.trim() || null;
    const cleanWarranty = form.warranty.trim() || null;
    const resolvedCostPrice = Number.isFinite(buyingPrice) && buyingPrice >= 0 ? buyingPrice : null;

    setSaving(true);
    try {
      const saved = await upsertStoreProduct(
        storeId,
        {
          title: form.title.trim(),
          category: form.category || defaultSubCategory,
          selling_price: sellingPrice,
          original_price:
            originalPrice !== null && Number.isFinite(originalPrice) && originalPrice >= 0
              ? originalPrice
              : null,
          stock: Number.isFinite(stock) ? stock : 10,
          image_url: form.images[0] || null,
          image: form.images[0] || null,
          images: form.images,
          video_url: form.video_url.trim() || null,
          fb_video_url: form.video_url.trim() || null,
          is_flash_sale: form.is_flash_sale,
          status: form.status,
          sku: cleanSku,
          warranty: cleanWarranty,
          sold_count: Number.isFinite(soldCount) ? soldCount : 0,
          variants_tree: cleanVariantsTree,
          variants: {
            colors: [],
            sizes: [],
            _gallery: form.images,
            _status: form.status,
            _sku: cleanSku || undefined,
            _warranty: cleanWarranty || undefined,
            _sold_count: Number.isFinite(soldCount) ? soldCount : 0,
            _variants_tree: cleanVariantsTree,
          },
          extra_details: cleanExtraDetails,
          specs: cleanSpecs,
          buying_price: resolvedCostPrice,
          cost_price: resolvedCostPrice,
          min_price:
            minPrice !== null && Number.isFinite(minPrice) && minPrice >= 0 ? minPrice : null,
          description: form.description.trim() || null,
        },
        editingId || undefined
      );

      const savedUrls = new Set(collectProductImageUrls(saved));
      const otherProductUrls = new Set(
        products
          .filter((p) => p.id !== saved.id)
          .flatMap((p) => collectProductImageUrls(p))
      );
      const candidateOrphans = [
        ...savedProductImagesRef.current,
        ...Array.from(sessionUploadedUrlsRef.current),
      ];
      const orphanUrls = Array.from(new Set(candidateOrphans)).filter(
        (u) => !savedUrls.has(u) && !otherProductUrls.has(u)
      );
      if (orphanUrls.length > 0) {
        void deleteStorageFilesByUrls(orphanUrls).catch(() => {});
      }

      if (editingId) {
        onProductsChange(products.map((p) => (p.id === editingId ? saved : p)));
      } else {
        onProductsChange([saved, ...products]);
      }
      setModalOpen(false);
    } catch (err) {
      reportError(formatSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const target = deleteTarget;
      const cascadeRes = await deleteStoreProduct(storeId, target.id, {
        product: target,
        otherProducts: products.filter((p) => p.id !== target.id),
      });
      onProductsChange(products.filter((p) => p.id !== target.id));
      onProductCascadeDeleted?.(target.id, cascadeRes);
      setDeleteTarget(null);
    } catch (err) {
      reportError(
        formatSupabaseError(err, lang),
        lang === 'bn' ? 'পণ্য মুছে ফেলা যায়নি' : 'Could not delete product'
      );
    } finally {
      setDeleting(false);
    }
  };

  const estimatedProfit = (() => {
    const sell = Number(form.selling_price);
    const buy = Number(form.buying_price);
    if (
      form.buying_price.trim() === '' ||
      form.selling_price.trim() === '' ||
      !Number.isFinite(sell) ||
      !Number.isFinite(buy) ||
      sell <= 0 ||
      buy < 0
    ) {
      return null;
    }
    const diff = sell - buy;
    const pct = Math.round((diff / sell) * 100);
    return { diff, pct };
  })();

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
            {t.products.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 dark:text-slate-400">{t.products.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          style={{
            backgroundColor: themeColor,
            color: '#FFFFFF',
            boxShadow: `0 2px 10px ${hexToRgba(themeColor, 0.28)}`,
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-95 rounded-lg active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.products.addProduct}</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.products.searchPlaceholder}
          className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
        />
      </div>

      {errorMsg && !modalOpen && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Product List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-lg animate-pulse dark:bg-slate-800" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
              <Package className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{t.products.emptyTitle}</p>
              <p className="text-sm text-slate-500 max-w-sm mx-auto dark:text-slate-400">{t.products.emptyDesc}</p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              style={{
                backgroundColor: themeColor,
                color: '#FFFFFF',
                boxShadow: `0 2px 10px ${hexToRgba(themeColor, 0.25)}`,
              }}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white hover:brightness-95 rounded-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.products.addProduct}</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProducts.map((product) => {
              const gallery = getProductImages(product);
              const cover = gallery[0];
              const isLowStock = Number(product.stock || 0) <= 5;
              return (
                <div
                  key={product.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors dark:hover:bg-slate-800/60"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="relative w-14 h-14 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800 dark:border-slate-700">
                      <ResilientProductImage
                        src={cover}
                        alt={product.title}
                        iconClassName="w-5 h-5 text-slate-400"
                      />
                      {gallery.length > 1 && (
                        <span className="absolute bottom-0.5 right-0.5 px-1 text-[10px] font-mono font-semibold bg-slate-900/80 text-white rounded-xs">
                          +{gallery.length - 1}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm text-slate-900 truncate dark:text-slate-100">
                          {product.title}
                        </p>
                        {product.status === 'draft' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-amber-100 text-amber-800 border border-amber-200 dark:text-amber-300 dark:border-amber-900/70">
                            {lang === 'bn' ? 'ড্রাফট' : 'Draft'}
                          </span>
                        )}
                        {product.is_flash_sale && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <Zap className="w-3 h-3" />
                            {t.products.flashSaleTag}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap dark:text-slate-400">
                        <span>{getCategoryLabel(product.category, lang)}</span>
                        {product.sku && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                              SKU: {product.sku}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={`tabular-nums font-medium ${
                            product.stock === 0
                              ? 'text-rose-600'
                              : isLowStock
                                ? 'text-amber-700'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {product.stock > 0
                            ? `${product.stock} ${t.products.inStock}`
                            : t.products.outOfStock}
                        </span>
                        {product.buying_price != null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-slate-500 font-mono tabular-nums dark:text-slate-400">
                              <Lock className="w-3 h-3" />
                              {lang === 'bn' ? 'কেনা' : 'Cost'} {formatTaka(product.buying_price, lang)}
                            </span>
                          </>
                        )}
                      </div>

                      {product.created_at && (
                        <p className="text-[11px] text-slate-400 inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          <span>{formatDateTime(product.created_at, lang)}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="font-mono font-bold text-sm text-slate-900 tabular-nums dark:text-slate-100">
                        {formatTaka(product.selling_price, lang)}
                      </p>
                      {product.original_price && product.original_price > product.selling_price && (
                        <p className="font-mono text-xs text-slate-400 line-through tabular-nums">
                          {formatTaka(product.original_price, lang)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={cloningId === product.id}
                        onClick={() => handleCloneProduct(product)}
                        title={lang === 'bn' ? 'ক্লোন (ডুপ্লিকেট) করুন' : 'Clone Product'}
                        aria-label={`Clone ${product.title}`}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer disabled:opacity-50 dark:text-slate-400"
                      >
                        {cloningId === product.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        title={lang === 'bn' ? 'এডিট করুন' : 'Edit Product'}
                        aria-label={`Edit ${product.title}`}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer dark:text-slate-400"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(product)}
                        title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Product'}
                        aria-label={`Delete ${product.title}`}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer dark:text-slate-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Simplified Beginner-Friendly Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-xl max-h-[92vh] bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 flex flex-col overflow-hidden dark:bg-slate-900 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 dark:border-slate-700">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!stepBack()) setModalOpen(false);
                  }}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate dark:text-slate-100">
                    {editingId ? t.products.editProduct : t.products.addProduct}
                  </h2>
                  <p className="text-xs text-slate-500 truncate dark:text-slate-400">
                    {lang === 'bn'
                      ? 'ছবি, নাম ও দাম দিয়েই সাথে সাথে পণ্য পাবলিশ করতে পারবেন'
                      : 'Just add photos, a name, and price to publish right away'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg shrink-0 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSave} noValidate className="flex-1 overflow-y-auto p-5 space-y-5">
              {errorMsg && (
                <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* 1. Product Photos */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.products.photoLabel} <span className="text-rose-600">*</span>
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {form.images.length}/{MAX_PRODUCT_IMAGES}
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotosUpload}
                  className="hidden"
                />

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {form.images.map((url, idx) => (
                    <div
                      key={`${idx}-${url.slice(-16)}`}
                      className={`relative aspect-square rounded-xl border overflow-hidden group bg-slate-50 dark:bg-slate-950${
                        idx === 0 ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <ResilientProductImage
                        src={url}
                        alt={`Product photo ${idx + 1}`}
                        iconClassName="w-5 h-5 text-slate-400"
                      />
                      {idx === 0 ? (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[10px] font-semibold bg-teal-700 text-white rounded-xs">
                          {lang === 'bn' ? 'কভার' : 'Cover'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => makePrimaryImage(idx)}
                          title={lang === 'bn' ? 'কভার ছবি করুন' : 'Set as cover photo'}
                          className="absolute bottom-1 left-1 w-6 h-6 rounded bg-slate-900/75 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Star className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImageAt(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {form.images.length < MAX_PRODUCT_IMAGES && (
                    <button
                      type="button"
                      disabled={compressing}
                      onClick={() => fileInputRef.current?.click()}
                      className="aspect-square rounded-xl border-2 border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/40 text-slate-500 hover:text-teal-700 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50 dark:border-slate-600 dark:text-slate-400"
                    >
                      <ImagePlus className="w-5 h-5" />
                      <span className="text-[11px] font-medium text-center px-1">
                        {compressing
                          ? '...'
                          : lang === 'bn'
                            ? 'ছবি যোগ'
                            : 'Add Photo'}
                      </span>
                    </button>
                  )}
                </div>

                {compressionSummary && (
                  <p className="text-xs font-mono text-emerald-700">
                    {t.products.compressedStats}: {compressionSummary}
                  </p>
                )}
              </div>

              {/* 2. Product Name */}
              <div className="space-y-1.5">
                <label htmlFor="prod-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t.products.titleLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  id="prod-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder={
                    lang === 'bn'
                      ? 'যেমন: অরিজিনাল TWS ইয়ারবাড প্রো'
                      : 'e.g., Wireless ANC Earbuds Pro'
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:border-slate-700"
                />
              </div>

              {/* 3. Pricing Row: Buying/Cost Price (*) + Selling Price (*) + Regular/Old Price (Optional) */}
              <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/90">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="prod-buying"
                      className="flex items-center gap-1 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      <Lock className="w-3 h-3 text-slate-500 shrink-0 dark:text-slate-400" />
                      <span className="truncate">
                        {lang === 'bn' ? 'কেনা দাম (৳)' : 'Buying Price (৳)'}
                      </span>{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="prod-buying"
                      type="number"
                      min={0}
                      required
                      value={form.buying_price}
                      onChange={(e) => setForm((f) => ({ ...f, buying_price: e.target.value }))}
                      placeholder="950"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="prod-sell"
                      className="block text-xs sm:text-sm font-medium text-slate-700 truncate dark:text-slate-300"
                    >
                      {lang === 'bn' ? 'বিক্রয় মূল্য (৳)' : 'Selling Price (৳)'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="prod-sell"
                      type="number"
                      min={1}
                      required
                      value={form.selling_price}
                      onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
                      placeholder="1450"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 space-y-1.5">
                    <label
                      htmlFor="prod-orig"
                      className="block text-xs sm:text-sm font-medium text-slate-700 truncate dark:text-slate-300"
                    >
                      {lang === 'bn' ? 'পূর্বের দাম (৳)' : 'Regular / Old Price'}{' '}
                      <span className="text-[11px] text-slate-400 font-normal">
                        ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                      </span>
                    </label>
                    <input
                      id="prod-orig"
                      type="number"
                      min={0}
                      value={form.original_price}
                      onChange={(e) => setForm((f) => ({ ...f, original_price: e.target.value }))}
                      placeholder="1890"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                    />
                  </div>
                </div>

                {/* Instant Live Unit Profit & Margin Badge */}
                {estimatedProfit ? (
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold font-mono tabular-nums border${
                      estimatedProfit.diff >= 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/70'
                        : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/70'
                    }`}
                  >
                    <span>
                      {estimatedProfit.diff >= 0
                        ? lang === 'bn'
                          ? `প্রতি পিসে আনুমানিক লাভ: ${formatTaka(estimatedProfit.diff, lang)} (${estimatedProfit.pct}% মার্জিন)`
                          : `Est. Profit per unit: ${formatTaka(estimatedProfit.diff, lang)} (${estimatedProfit.pct}% margin)`
                        : lang === 'bn'
                          ? `প্রতি পিসে ক্ষতি: ${formatTaka(estimatedProfit.diff, lang)} (${estimatedProfit.pct}%)`
                          : `Loss per unit: ${formatTaka(estimatedProfit.diff, lang)} (${estimatedProfit.pct}%)`}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5 dark:text-slate-400">
                    <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? 'কেনা দাম শুধু আপনার লাভ হিসাবের জন্য — ক্রেতারা দেখতে পাবে না।'
                        : 'Buying price stays private for your profit reports — never shown to customers.'}
                    </span>
                  </p>
                )}
              </div>

              {/* 4. Stock Quantity (*) + Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="prod-stock" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'bn' ? 'স্টক পরিমাণ' : 'Stock Quantity'}{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    required
                    value={form.stock}
                    onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                    placeholder="10"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:border-slate-700"
                  />
                </div>

                <SubCategorySelect
                  storeCategory={storeCategory}
                  value={form.category}
                  onChange={(val) => setForm((f) => ({ ...f, category: val }))}
                  lang={lang}
                  onManageStoreCategories={() => {
                    setModalOpen(false);
                    onManageStoreCategories();
                  }}
                />
              </div>

              {/* Product Status Toggle (Active / Draft) */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-slate-950 dark:border-slate-700">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'পণ্যের স্ট্যাটাস' : 'Product Visibility'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {form.status === 'active'
                      ? lang === 'bn'
                        ? 'দোকানে কাস্টমারদের কাছে দেখাবে'
                        : 'Live & visible in your storefront'
                      : lang === 'bn'
                        ? 'ড্রাফট — দোকান থেকে লুকানো থাকবে'
                        : 'Draft — hidden from storefront until ready'}
                  </p>
                </div>
                <div className="inline-flex p-1 bg-white border border-slate-200 rounded-lg shrink-0 dark:bg-slate-900 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: 'active' }))}
                    className={`min-h-[32px] px-3 text-xs font-semibold rounded-md active:scale-[0.96] transition-all duration-150 cursor-pointer${
                      form.status === 'active'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? 'অ্যাক্টিভ' : 'Active'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: 'draft' }))}
                    className={`min-h-[32px] px-3 text-xs font-semibold rounded-md active:scale-[0.96] transition-all duration-150 cursor-pointer${
                      form.status === 'draft'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? 'ড্রাফট' : 'Draft'}
                  </button>
                </div>
              </div>

              {/* 5. Product Description (*) */}
              <div className="space-y-1.5">
                <label htmlFor="prod-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Product Description'}{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder={
                    lang === 'bn'
                      ? 'পণ্যের মান, ব্যবহারের নিয়ম বা ওয়ারেন্টি সম্পর্কে সহজ ভাষায় লিখুন...'
                      : 'Write a clear, helpful description of your product...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:border-slate-700"
                />
              </div>

              {/* Collapsible "More Options (Optional)" Section */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/60 dark:border-slate-700 dark:bg-slate-950/50">
                <button
                  type="button"
                  onClick={() => setMoreOptionsOpen((o) => !o)}
                  aria-expanded={moreOptionsOpen}
                  className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 active:scale-[0.99] transition-all duration-150 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SlidersHorizontal className="w-4 h-4 text-teal-700 shrink-0 dark:text-teal-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? 'আরও অপশন (ঐচ্ছিক)' : 'More Options (Optional)'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate dark:text-slate-400">
                        {lang === 'bn'
                          ? 'ভ্যারিয়েন্ট, ভিডিও লিংক, SKU, ওয়ারেন্টি, ফ্ল্যাশ সেল ও অতিরিক্ত তথ্য'
                          : 'Variants, video link, SKU, warranty, flash sale & extra details'}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 dark:text-slate-400${
                      moreOptionsOpen ? 'rotate-180 text-teal-700 dark:text-teal-400' : ''
                    }`}
                  />
                </button>

                {moreOptionsOpen && (
                  <div className="p-4 pt-3 border-t border-slate-200 bg-white space-y-5 dark:border-slate-700 dark:bg-slate-900">
                    {/* SKU Code, Warranty & Initial Sold Count */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="prod-sku" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'bn' ? 'SKU কোড' : 'SKU Code'}
                        </label>
                        <input
                          id="prod-sku"
                          type="text"
                          value={form.sku}
                          onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                          placeholder="VEX-001"
                          className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="prod-warranty"
                          className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{lang === 'bn' ? 'ওয়ারেন্টি' : 'Warranty'}</span>
                        </label>
                        <input
                          id="prod-warranty"
                          type="text"
                          value={form.warranty}
                          onChange={(e) => setForm((f) => ({ ...f, warranty: e.target.value }))}
                          placeholder={lang === 'bn' ? '৬ মাস রিপ্লেসমেন্ট' : '6 Months Replacement'}
                          className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="prod-sold"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          {lang === 'bn' ? 'আগে বিক্রি (Sold)' : 'Initial Sold Count'}
                        </label>
                        <input
                          id="prod-sold"
                          type="number"
                          min={0}
                          value={form.sold_count}
                          onChange={(e) => setForm((f) => ({ ...f, sold_count: e.target.value }))}
                          placeholder="0"
                          className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                        />
                      </div>
                    </div>

                    {/* Video Link */}
                    <div className="space-y-1.5">
                      <label htmlFor="prod-video" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t.products.fbVideoLabel}
                      </label>
                      <div className="relative">
                        <Video className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="prod-video"
                          type="text"
                          value={form.video_url}
                          onChange={(e) => setForm((f) => ({ ...f, video_url: e.target.value }))}
                          placeholder="https://youtube.com/watch?v=... or https://facebook.com/reel/..."
                          className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed dark:text-slate-400">
                        {lang === 'bn'
                          ? 'Facebook ভিডিও বা রিলসের জন্য /share/r/ লিংকের বদলে সম্পূর্ণ পাবলিক ভিডিও বা রিলস URL পেস্ট করুন (যেমন: facebook.com/reel/... অথবা facebook.com/watch/?v=...) — তাহলে সরাসরি আপনার দোকানে প্লে হবে।'
                          : 'For Facebook videos/reels, paste the full public video or reel URL (e.g. facebook.com/reel/... or facebook.com/watch/?v=...) rather than a /share/r/ link so it plays directly inside your store.'}
                      </p>
                    </div>

                    {/* Flash Sale Toggle */}
                    <div className="flex items-center justify-between gap-4 py-2.5 border-y border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 dark:text-slate-100">
                          <Zap className="w-4 h-4 text-amber-600" />
                          {t.products.flashSaleLabel}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">{t.products.flashSaleHint}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={form.is_flash_sale}
                        onClick={() => setForm((f) => ({ ...f, is_flash_sale: !f.is_flash_sale }))}
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                          form.is_flash_sale ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                            form.is_flash_sale ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Multi-Level Product Variants & Sub-Variants Builder */}
                    <ProductVariantsBuilder
                      value={form.variants_tree}
                      productImages={form.images}
                      lang={lang}
                      resetKey={modalSessionKey}
                      onChange={(nextTree) => setForm((f) => ({ ...f, variants_tree: nextTree }))}
                    />

                    {/* Extra Product Details (Optional) */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {t.products.specsTitle}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              extra_details: [...f.extra_details, { label: '', value: '' }],
                            }))
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer dark:text-teal-400"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t.products.addSpec}</span>
                        </button>
                      </div>
                      <div className="space-y-2">
                        {form.extra_details.map((row, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={row.label}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  extra_details: f.extra_details.map((item, i) =>
                                    i === idx ? { ...item, label: e.target.value } : item
                                  ),
                                }))
                              }
                              placeholder={t.products.specKey}
                              className="col-span-5 min-h-[38px] px-2.5 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                            />
                            <input
                              type="text"
                              value={row.value}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  extra_details: f.extra_details.map((item, i) =>
                                    i === idx ? { ...item, value: e.target.value } : item
                                  ),
                                }))
                              }
                              placeholder={t.products.specVal}
                              className="col-span-6 min-h-[38px] px-2.5 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  extra_details:
                                    f.extra_details.length > 1
                                      ? f.extra_details.filter((_, i) => i !== idx)
                                      : [{ label: '', value: '' }],
                                }))
                              }
                              aria-label="Remove detail row"
                              className="col-span-1 min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Minimum Price Guardrail (Optional Private Setting) */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 dark:bg-slate-950 dark:border-slate-700">
                      <div className="flex items-start gap-2">
                        <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5 dark:text-slate-400" />
                        <div>
                          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {t.products.minPrice}{' '}
                            <span className="text-slate-400 font-normal">
                              ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed dark:text-slate-400">
                            {t.products.secretAiNote}
                          </p>
                        </div>
                      </div>

                      <input
                        id="prod-min"
                        type="number"
                        min={0}
                        value={form.min_price}
                        onChange={(e) => setForm((f) => ({ ...f, min_price: e.target.value }))}
                        placeholder="1250"
                        className="w-full sm:max-w-xs min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 text-slate-900 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs sm:text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  {t.products.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || compressing}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg shadow-xs hover:shadow-md hover:shadow-teal-700/20 active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer"
                >
                  {saving
                    ? lang === 'bn'
                      ? 'সেভ হচ্ছে...'
                      : 'Saving...'
                    : editingId
                      ? t.products.updateProduct
                      : t.products.saveProduct}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={lang === 'bn' ? 'পণ্য মুছে ফেলবেন?' : 'Delete Product?'}
        message={
          lang === 'bn'
            ? `আপনি কি নিশ্চিতভাবে "${deleteTarget?.title}" স্থায়ীভাবে আপনার দোকান থেকে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete "${deleteTarget?.title}" from your store?`
        }
        confirmLabel={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Product'}
        cancelLabel={t.products.cancel}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
