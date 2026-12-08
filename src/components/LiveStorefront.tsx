import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  Grid2X2,
  Home,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { BD_LOCATIONS, isInsideDhaka } from '../lib/bdLocations';
import {
  getContrastTextColor,
  getReadableAccentText,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import {
  formatDateTime,
  formatTaka,
  getPending12hRemaining,
  ORDER_STATUS_META,
} from '../lib/i18n';
import {
  formatStoreDisplayName,
  formatStoreSubdomain,
  getPublicStorefrontUrl,
} from '../lib/storeUrl';
import {
  createStoreOrder,
  createStoreReview,
  formatSupabaseError,
  lookupPublicStoreOrders,
  updateOrderStatus,
} from '../lib/supabase';
import {
  DEFAULT_MARKETING_CONFIG,
  getProductImages,
  getProductVideoUrl,
  isValidBdPhone,
  Language,
  normalizePaymentConfig,
  OrderRecord,
  parseCustomCategoriesField,
  ProductRecord,
  ProductSpec,
  PromoCoupon,
  ReviewRecord,
  StoreRecord,
} from '../types/vexiso';
import { SearchableSelect } from './SearchableSelect';

interface CartItem {
  key: string;
  product: ProductRecord;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
}

interface LiveStorefrontProps {
  store: StoreRecord;
  products: ProductRecord[];
  orders: OrderRecord[];
  reviews: ReviewRecord[];
  lang: Language;
  onToggleLang: () => void;
  onBackToAdmin?: () => void;
  showSellerBackBar?: boolean;
  isPublicMode?: boolean;
  onOrderPlaced: (order: OrderRecord) => void;
  onOrderUpdated: (order: OrderRecord) => void;
  onReviewCreated: (review: ReviewRecord) => void;
}

function getYouTubeEmbedUrl(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return m?.[1] ? `https://www.youtube.com/embed/${m[1]}` : null;
}

function parseProductSpecs(specs: ProductRecord['specs']): ProductSpec[] {
  if (!specs) return [];
  if (Array.isArray(specs)) return specs.filter((s) => s.key && s.value);
  return Object.entries(specs)
    .filter(([k, v]) => k && v)
    .map(([key, value]) => ({ key, value: String(value) }));
}

export function LiveStorefront({
  store,
  products,
  orders,
  reviews,
  lang,
  onToggleLang,
  onBackToAdmin,
  showSellerBackBar = true,
  isPublicMode = false,
  onOrderPlaced,
  onOrderUpdated,
  onReviewCreated,
}: LiveStorefrontProps) {
  const paymentConfig = useMemo(
    () => normalizePaymentConfig(store.payment_config),
    [store.payment_config]
  );

  const isDarkTheme = store.theme === 'dark_gadget_v3';
  const brandColor = store.primary_color || '#0F766E';
  const brandTextColor = getContrastTextColor(brandColor);
  const brandIsLight = isLightHexColor(brandColor);
  const brandAccentText = getReadableAccentText(brandColor);
  const priceTextColor = isDarkTheme ? '#5EEAD4' : brandAccentText;

  // Store display name: Title Case prefix of store.subdomain before '.'
  const storeDisplayName = useMemo(
    () => formatStoreDisplayName(store),
    [store.subdomain, store.name]
  );
  const subdomainLabel = useMemo(
    () => formatStoreSubdomain(store.subdomain, store.name),
    [store.subdomain, store.name]
  );
  const publicStoreUrl = useMemo(
    () => getPublicStorefrontUrl(store),
    [store.subdomain, store.name]
  );

  // Strictly seller-set fields (ZERO hardcoded defaults)
  const storeTagline = (store.tagline || '').trim();
  const storeBannerUrl = (store.banner_url || '').trim();
  const storeLogoUrl = (store.logo_url || '').trim();
  const storeWhatsapp = (store.whatsapp_number || '').trim();
  const storeSupportEmail = (store.support_email || '').trim();
  const storeAddress = (store.address || '').trim();
  const rawAnnouncement = (store.announcement_text ?? store.announcement_bar ?? '').trim();
  const showAnnouncement =
    Boolean(rawAnnouncement) && paymentConfig.storefront?.announcement_enabled !== false;

  const hasInsideDhaka =
    store.delivery_inside_dhaka !== null &&
    store.delivery_inside_dhaka !== undefined &&
    Number.isFinite(Number(store.delivery_inside_dhaka));
  const hasOutsideDhaka =
    store.delivery_outside_dhaka !== null &&
    store.delivery_outside_dhaka !== undefined &&
    Number.isFinite(Number(store.delivery_outside_dhaka));
  const deliveryInsideDhaka = hasInsideDhaka ? Number(store.delivery_inside_dhaka) : 0;
  const deliveryOutsideDhaka = hasOutsideDhaka ? Number(store.delivery_outside_dhaka) : 0;

  const marketing = useMemo(
    () => ({ ...DEFAULT_MARKETING_CONFIG, ...(paymentConfig.marketing || {}) }),
    [paymentConfig.marketing]
  );

  const categoryBarRef = useRef<HTMLDivElement>(null);

  // Catalog filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Product Detail Modal states
  const [activeProduct, setActiveProduct] = useState<ProductRecord | null>(null);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [pdpColor, setPdpColor] = useState('');
  const [pdpSize, setPdpSize] = useState('');
  const [pdpQty, setPdpQty] = useState(1);

  // Customer Review submission inside PDP
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revSaved, setRevSaved] = useState(false);

  // Cart & Checkout Drawer states
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [upazila, setUpazila] = useState('');
  const [addressDetail, setAddressDetail] = useState('');
  const [payChoice, setPayChoice] = useState<'cod' | 'advance'>(() =>
    paymentConfig.cod_enabled ? 'cod' : 'advance'
  );
  const [trxId, setTrxId] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PromoCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);

  // Order Tracking & Return Policy Modal states
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [trackQuery, setTrackQuery] = useState('');
  const [remoteTrackedOrders, setRemoteTrackedOrders] = useState<OrderRecord[]>([]);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  // In public multi-tenant mode, look up tracked orders scoped to store.id
  useEffect(() => {
    if (!trackingOpen || !isPublicMode) return;
    const q = trackQuery.trim();
    if (q.length < 3) {
      setRemoteTrackedOrders([]);
      return;
    }
    let cancelled = false;
    setTrackingLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const found = await lookupPublicStoreOrders(store.id, q);
        if (!cancelled) setRemoteTrackedOrders(found);
      } finally {
        if (!cancelled) setTrackingLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trackingOpen, isPublicMode, trackQuery, store.id]);

  // Only show Active (non-draft) products on Live Storefront
  const visibleProducts = useMemo(
    () => products.filter((p) => p.status !== 'draft'),
    [products]
  );

  // Dynamic categories ONLY from store.custom_categories (or split store.category) + products
  const storeDefinedCategories = useMemo(() => {
    const fromCustom = parseCustomCategoriesField(store.custom_categories);
    if (fromCustom.length > 0) return fromCustom;
    if (store.category && store.category.trim()) {
      return store.category
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
    }
    return [];
  }, [store.custom_categories, store.category]);

  const categoryOptions = useMemo(() => {
    const unique: string[] = [];
    const seen = new Set<string>();
    const addUnique = (raw?: string | null) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(clean);
      }
    };
    for (const c of storeDefinedCategories) addUnique(c);
    for (const p of visibleProducts) addUnique(p.category);
    return unique;
  }, [storeDefinedCategories, visibleProducts]);

  const flashSaleProducts = useMemo(
    () => visibleProducts.filter((p) => p.is_flash_sale),
    [visibleProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const selLower = selectedCategory.toLowerCase();
    return visibleProducts.filter((p) => {
      if (
        selectedCategory !== 'all' &&
        (p.category || '').trim().toLowerCase() !== selLower
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [visibleProducts, selectedCategory, searchQuery]);

  // Location cascading lists
  const divisionNames = useMemo(() => BD_LOCATIONS.map((d) => d.name), []);
  const districtOptions = useMemo(() => {
    const found = BD_LOCATIONS.find((d) => d.name === division);
    return found ? found.districts.map((dist) => dist.name) : [];
  }, [division]);
  const upazilaOptions = useMemo(() => {
    const foundDiv = BD_LOCATIONS.find((d) => d.name === division);
    const foundDist = foundDiv?.districts.find((dist) => dist.name === district);
    return foundDist ? foundDist.upazilas : [];
  }, [division, district]);

  // Cart totals + dynamic delivery, advance discount, and promo coupon discount
  const cartCount = cart.reduce((s, item) => s + item.quantity, 0);
  const subtotal = cart.reduce(
    (s, item) => s + Number(item.product.selling_price || 0) * item.quantity,
    0
  );
  const deliveryCharge = isInsideDhaka(division, district)
    ? deliveryInsideDhaka
    : deliveryOutsideDhaka;

  const advanceDiscount = useMemo(() => {
    if (payChoice !== 'advance' || !paymentConfig.advance_enabled) return 0;
    if (paymentConfig.discount_type === 'fixed') {
      return Math.min(subtotal, Math.max(0, Number(paymentConfig.discount_value || 0)));
    }
    if (paymentConfig.discount_type === 'percentage') {
      const pct = Math.min(50, Math.max(0, Number(paymentConfig.discount_value || 0)));
      return Math.round((subtotal * pct) / 100);
    }
    return 0;
  }, [payChoice, paymentConfig, subtotal]);

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon || !appliedCoupon.active) return 0;
    if (appliedCoupon.min_order && subtotal < appliedCoupon.min_order) return 0;
    if (appliedCoupon.discount_type === 'fixed') {
      return Math.min(subtotal, Math.max(0, Number(appliedCoupon.discount_value || 0)));
    }
    const pct = Math.min(90, Math.max(0, Number(appliedCoupon.discount_value || 0)));
    return Math.round((subtotal * pct) / 100);
  }, [appliedCoupon, subtotal]);

  const totalDiscount = Math.min(subtotal, advanceDiscount + couponDiscount);
  const grandTotal = Math.max(0, subtotal + deliveryCharge - totalDiscount);

  const handleApplyCoupon = () => {
    setCouponError(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const match = (paymentConfig.coupons || []).find(
      (c) => c.code.toUpperCase() === code && c.active
    );
    if (!match) {
      setAppliedCoupon(null);
      setCouponError(
        lang === 'bn'
          ? 'কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।'
          : 'Invalid or inactive promo code.'
      );
      return;
    }
    if (match.min_order && subtotal < match.min_order) {
      setAppliedCoupon(null);
      setCouponError(
        lang === 'bn'
          ? `এই কুপনের জন্য কমপক্ষে ${formatTaka(match.min_order, lang)} এর অর্ডার প্রয়োজন।`
          : `Minimum order of ${formatTaka(match.min_order, lang)} required for this code.`
      );
      return;
    }
    setAppliedCoupon(match);
  };

  const openProductDetail = (product: ProductRecord) => {
    setActiveProduct(product);
    setActiveImgIdx(0);
    setPdpColor(product.variants?.colors?.[0] || '');
    setPdpSize(product.variants?.sizes?.[0] || '');
    setPdpQty(1);
    setRevSaved(false);
  };

  const addToCart = (
    product: ProductRecord,
    qty = 1,
    color?: string,
    size?: string,
    openCheckoutDirectly = false
  ) => {
    const key = `${product.id}__${color || ''}__${size || ''}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: i.quantity + qty } : i
        );
      }
      return [
        ...prev,
        { key, product, quantity: qty, selectedColor: color, selectedSize: size },
      ];
    });
    setCartOpen(true);
    setCheckoutStep(openCheckoutDirectly ? 'checkout' : 'cart');
    setCheckoutError(null);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const removeCartItem = (key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (cart.length === 0) {
      setCheckoutError(lang === 'bn' ? 'আপনার কার্ট খালি!' : 'Your cart is empty.');
      return;
    }
    if (!custName.trim()) {
      setCheckoutError(lang === 'bn' ? 'আপনার নাম লিখুন।' : 'Please enter your full name.');
      return;
    }
    if (!isValidBdPhone(custPhone)) {
      setCheckoutError(
        lang === 'bn'
          ? 'সঠিক ১১-সংখ্যার মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).'
      );
      return;
    }

    // Fake Order Block List check
    const normalizedInputPhone = custPhone.replace(/\D/g, '');
    const isBlockedBuyer = (paymentConfig.blocked_phones || []).some(
      (entry) => entry.phone.replace(/\D/g, '') === normalizedInputPhone
    );
    if (isBlockedBuyer) {
      setCheckoutError(
        lang === 'bn'
          ? 'দুঃখিত, এই মোবাইল নম্বর থেকে বর্তমানে অর্ডার গ্রহণ করা সম্ভব নয়। সহায়তার জন্য দোকানের সাথে যোগাযোগ করুন।'
          : 'Sorry, online orders from this phone number are currently restricted. Please contact the store for assistance.'
      );
      return;
    }

    if (!division || !district || !upazila) {
      setCheckoutError(
        lang === 'bn'
          ? 'বিভাগ, জেলা ও উপজেলা নির্বাচন করুন।'
          : 'Please select Division, District, and Upazila.'
      );
      return;
    }
    if (!addressDetail.trim()) {
      setCheckoutError(
        lang === 'bn' ? 'বিস্তারিত বাসা/রোড ঠিকানা লিখুন।' : 'Please enter your full house/road address.'
      );
      return;
    }
    if (payChoice === 'advance' && paymentConfig.advance_mode === 'manual_mfs') {
      if (!trxId.trim() || !isValidBdPhone(senderPhone)) {
        setCheckoutError(
          lang === 'bn'
            ? 'অ্যাডভান্স পেমেন্টের জন্য TrxID এবং সঠিক ১১-সংখ্যার প্রেরক নম্বর দিন।'
            : 'Enter both TrxID and a valid 11-digit sender phone number for Advance Payment.'
        );
        return;
      }
    }

    setPlacingOrder(true);
    try {
      const created = await createStoreOrder(store.id, {
        customer_name: custName.trim(),
        customer_phone: normalizedInputPhone,
        division,
        district,
        upazila,
        address_detail: addressDetail.trim(),
        items: cart.map((c) => ({
          product_id: c.product.id,
          title: c.product.title,
          thumbnail_url: getProductImages(c.product)[0] || null,
          quantity: c.quantity,
          price: Number(c.product.selling_price || 0),
          variant: [c.selectedColor, c.selectedSize].filter(Boolean).join(' / ') || null,
        })),
        total_amount: grandTotal,
        delivery_charge: deliveryCharge,
        discount_amount: totalDiscount,
        payment_method:
          payChoice === 'cod'
            ? 'cod'
            : paymentConfig.advance_mode === 'manual_mfs'
              ? 'bKash/Nagad'
              : paymentConfig.advance_mode === 'personal_auto'
                ? paymentConfig.personal_auto.provider
                : paymentConfig.official_gateway.provider,
        trx_id: payChoice === 'advance' ? trxId.trim() : null,
        sender_phone: payChoice === 'advance' ? senderPhone.replace(/\D/g, '') : null,
      });

      onOrderPlaced(created);
      setPlacedOrder(created);
      setCart([]);
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponError(null);
      setCheckoutStep('success');
      setTrxId('');
      setSenderPhone('');
    } catch (err) {
      setCheckoutError(formatSupabaseError(err, lang));
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleSubmitProductReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !revName.trim() || !revComment.trim()) return;
    setRevSubmitting(true);
    try {
      const created = await createStoreReview(store.id, {
        product_id: activeProduct.id,
        product_title: activeProduct.title,
        customer_name: revName.trim(),
        rating: revRating,
        comment: revComment.trim(),
      });
      onReviewCreated(created);
      setRevName('');
      setRevComment('');
      setRevRating(5);
      setRevSaved(true);
    } finally {
      setRevSubmitting(false);
    }
  };

  const trackedOrders = useMemo(() => {
    const q = trackQuery.trim().toLowerCase();
    const combined = new Map<string, OrderRecord>();
    for (const o of orders) combined.set(o.id, o);
    for (const o of remoteTrackedOrders) combined.set(o.id, o);
    const all = Array.from(combined.values());

    if (!q) return isPublicMode ? orders.slice(0, 5) : all.slice(0, 5);
    return all.filter(
      (o) =>
        (o.order_code || '').toLowerCase().includes(q) ||
        (o.order_number || '').toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.customer_phone || '').toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q)
    );
  }, [orders, remoteTrackedOrders, trackQuery, isPublicMode]);

  const handleCancelOrderWithin12h = async (order: OrderRecord) => {
    setCancellingId(order.id);
    try {
      const updated = await updateOrderStatus(store.id, order.id, 'cancelled');
      setRemoteTrackedOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      onOrderUpdated(updated);
    } finally {
      setCancellingId(null);
    }
  };

  const whatsappHref = useMemo(() => {
    const digits = storeWhatsapp.replace(/\D/g, '');
    if (!digits) return null;
    const intl = digits.startsWith('88') ? digits : `88${digits}`;
    return `https://wa.me/${intl}`;
  }, [storeWhatsapp]);

  const activeProductReviews = useMemo(() => {
    if (!activeProduct) return [];
    return reviews.filter(
      (r) =>
        r.product_id === activeProduct.id ||
        (r.product_title &&
          r.product_title.toLowerCase() === activeProduct.title.toLowerCase())
    );
  }, [activeProduct, reviews]);

  const hasFooterContactOrDelivery = Boolean(
    storeWhatsapp || storeSupportEmail || storeAddress || hasInsideDhaka || hasOutsideDhaka
  );
  const mobileActiveNav: 'home' | 'categories' | 'track' | 'cart' = cartOpen
    ? 'cart'
    : trackingOpen
      ? 'track'
      : selectedCategory !== 'all'
        ? 'categories'
        : 'home';

  return (
    <div
      className={`min-h-screen flex flex-col pb-16 md:pb-0 ${
        isDarkTheme ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Subtle Seller Switcher Top Bar (only when opened from Seller Panel or ?from=seller) */}
      {showSellerBackBar && onBackToAdmin && (
        <div className="sticky top-0 z-40 h-11 bg-slate-900 text-white px-3 sm:px-6 flex items-center justify-between gap-3 text-xs border-b border-slate-800">
          <button
            type="button"
            onClick={onBackToAdmin}
            className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 font-semibold text-white bg-white/10 hover:bg-white/20 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সেলার প্যানেলে ফিরুন' : 'Back to Seller Panel'}</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="hidden md:inline font-mono text-slate-400 truncate max-w-[240px]">
              {subdomainLabel}
            </span>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1 min-h-[30px] px-2 py-1 text-[11px] font-medium text-slate-200 bg-white/10 hover:bg-white/20 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3 h-3" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>
            <a
              href={publicStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-200 hover:text-white whitespace-nowrap"
            >
              <span>{lang === 'bn' ? 'স্টোর লিংক' : 'Store URL'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* Store Announcement Bar (ONLY when set by the seller) */}
      {showAnnouncement && (
        <div
          className="px-4 py-2 text-xs font-semibold text-center"
          style={{ backgroundColor: brandColor, color: brandTextColor }}
        >
          {rawAnnouncement}
        </div>
      )}

      {/* Storefront Main Header */}
      <header
        className={`sticky ${showSellerBackBar && onBackToAdmin ? 'top-11' : 'top-0'} z-30 border-b backdrop-blur-md ${
          isDarkTheme
            ? 'bg-slate-900/95 border-slate-800'
            : 'bg-white/95 border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Store Logo & Formatted Subdomain Title Case Name */}
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
                storeLogoUrl || brandIsLight ? 'border border-slate-200/80' : ''
              }`}
              style={{
                backgroundColor: storeLogoUrl ? '#FFFFFF' : brandColor,
                color: brandTextColor,
              }}
            >
              {storeLogoUrl ? (
                <img
                  src={storeLogoUrl}
                  alt={storeDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Store className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <span className="block font-display font-bold text-base sm:text-lg leading-tight truncate">
                {storeDisplayName}
              </span>
              {storeTagline && (
                <span
                  className={`hidden sm:block text-[11px] truncate max-w-[200px] ${
                    isDarkTheme ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {storeTagline}
                </span>
              )}
            </div>
          </button>

          {/* Desktop Search Bar (Dynamic Theme Color Accent) */}
          <div className="hidden md:block flex-1 max-w-md">
            <div
              className={`flex items-center rounded-lg border overflow-hidden transition-shadow ${
                isDarkTheme ? 'bg-slate-800' : 'bg-slate-50 focus-within:bg-white'
              }`}
              style={{
                borderColor: hexToRgba(brandColor, isDarkTheme ? 0.5 : brandIsLight ? 0.6 : 0.35),
              }}
            >
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'দোকানে পণ্য খুঁজুন...' : 'Search products in store...'
                }
                className={`flex-1 min-w-0 min-h-[40px] pl-3.5 pr-2 py-2 text-sm bg-transparent focus:outline-none ${
                  isDarkTheme
                    ? 'text-white placeholder:text-slate-400'
                    : 'text-slate-900 placeholder:text-slate-400'
                }`}
              />
              <span
                className="min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: brandColor, color: brandTextColor }}
                aria-hidden="true"
              >
                <Search className="w-4 h-4" />
              </span>
            </div>
          </div>

          {/* Language (in public mode) + Track Order + Cart Button */}
          <div className="flex items-center gap-2 shrink-0">
            {(!showSellerBackBar || !onBackToAdmin) && (
              <button
                type="button"
                onClick={onToggleLang}
                aria-label="Toggle language"
                className={`inline-flex items-center gap-1 min-h-[40px] px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  isDarkTheme
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTrackingOpen(true)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                isDarkTheme
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              style={
                trackingOpen
                  ? {
                      borderColor: brandColor,
                      color: isDarkTheme ? brandColor : brandAccentText,
                    }
                  : undefined
              }
            >
              <Truck className="w-4 h-4" />
              <span className="hidden sm:inline">
                {lang === 'bn' ? 'অর্ডার ট্র্যাক' : 'Track Order'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCartOpen(true);
                setCheckoutStep('cart');
              }}
              className="relative inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg transition-opacity hover:opacity-95 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: brandColor,
                color: brandTextColor,
                border: brandIsLight
                  ? `1px solid ${hexToRgba(brandColor, 0.7)}`
                  : '1px solid transparent',
              }}
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'কার্ট' : 'Cart'}</span>
              <span className="font-mono tabular-nums">({cartCount})</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Bar (Dynamic Theme Color Accent) */}
        <div className="md:hidden px-4 pb-3">
          <div
            className={`flex items-center rounded-lg border overflow-hidden ${
              isDarkTheme ? 'bg-slate-800' : 'bg-slate-50 focus-within:bg-white'
            }`}
            style={{
              borderColor: hexToRgba(brandColor, isDarkTheme ? 0.5 : brandIsLight ? 0.6 : 0.35),
            }}
          >
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn' ? 'দোকানে পণ্য খুঁজুন...' : 'Search products in store...'
              }
              className={`flex-1 min-w-0 min-h-[40px] pl-3.5 pr-2 py-1.5 text-sm bg-transparent focus:outline-none ${
                isDarkTheme
                  ? 'text-white placeholder:text-slate-400'
                  : 'text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <span
              className="min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: brandColor, color: brandTextColor }}
              aria-hidden="true"
            >
              <Search className="w-4 h-4" />
            </span>
          </div>
        </div>
      </header>

      {/* Main Storefront Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-8">
        {/* Hero Campaign Banner (ONLY shown if store.banner_url is set by the seller) */}
        {storeBannerUrl && (
          <section className="relative h-56 sm:h-72 lg:h-80 rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/20">
            <img
              src={storeBannerUrl}
              alt={storeDisplayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/45 to-transparent flex items-center p-6 sm:p-10">
              <div className="max-w-lg space-y-2.5 text-white">
                {storeDefinedCategories.length > 0 && (
                  <p className="text-xs font-medium text-slate-200">
                    {storeDefinedCategories.join(' · ')}
                  </p>
                )}
                <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight tracking-tight">
                  {storeDisplayName}
                </h1>
                {storeTagline && (
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    {storeTagline}
                  </p>
                )}
                {(hasInsideDhaka || hasOutsideDhaka) && (
                  <p className="text-xs text-slate-200">
                    {[
                      hasInsideDhaka
                        ? lang === 'bn'
                          ? `ঢাকার ভেতরে ${formatTaka(deliveryInsideDhaka, lang)}`
                          : `Inside Dhaka ${formatTaka(deliveryInsideDhaka, lang)}`
                        : null,
                      hasOutsideDhaka
                        ? lang === 'bn'
                          ? `ঢাকার বাইরে ${formatTaka(deliveryOutsideDhaka, lang)}`
                          : `Outside Dhaka ${formatTaka(deliveryOutsideDhaka, lang)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Category Filter Bar (ONLY rendered if store or products have real categories) */}
        {categoryOptions.length > 0 && (
          <div ref={categoryBarRef} className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'border-transparent'
                  : isDarkTheme
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              style={
                selectedCategory === 'all'
                  ? {
                      backgroundColor: brandColor,
                      color: brandTextColor,
                      borderColor: brandIsLight
                        ? hexToRgba(brandColor, 0.7)
                        : 'transparent',
                    }
                  : undefined
              }
            >
              {lang === 'bn' ? 'সব পণ্য' : 'All Products'} ({visibleProducts.length})
            </button>

            {categoryOptions.map((cat) => {
              const active = selectedCategory.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-transparent'
                      : isDarkTheme
                        ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: brandColor,
                          color: brandTextColor,
                          borderColor: brandIsLight
                            ? hexToRgba(brandColor, 0.7)
                            : 'transparent',
                        }
                      : undefined
                  }
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {/* Flash Sale Section (only when flash sale products exist) */}
        {flashSaleProducts.length > 0 && selectedCategory === 'all' && !searchQuery.trim() && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                <span>{lang === 'bn' ? 'ফ্ল্যাশ সেল অফার' : 'Flash Sale Deals'}</span>
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {flashSaleProducts.length} {lang === 'bn' ? 'টি পণ্য' : 'items'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {flashSaleProducts.map((product) => {
                const cover = getProductImages(product)[0];
                const discountPct =
                  product.original_price && product.original_price > product.selling_price
                    ? Math.round(
                        ((product.original_price - product.selling_price) /
                          product.original_price) *
                          100
                      )
                    : null;

                return (
                  <div
                    key={`flash-${product.id}`}
                    className={`rounded-xl border overflow-hidden flex flex-col transition-transform hover:-translate-y-0.5 ${
                      isDarkTheme
                        ? 'bg-slate-900 border-slate-800'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openProductDetail(product)}
                      className="aspect-square w-full bg-slate-100 relative overflow-hidden cursor-pointer"
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-8 h-8 text-slate-400" />
                        </div>
                      )}
                      {discountPct && (
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[11px] font-mono font-bold bg-rose-600 text-white rounded-md">
                          -{discountPct}%
                        </span>
                      )}
                    </button>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => openProductDetail(product)}
                        className="text-left space-y-1 cursor-pointer"
                      >
                        {product.category && (
                          <p className="text-xs text-slate-400 truncate">{product.category}</p>
                        )}
                        <h3 className="text-sm font-semibold line-clamp-2 leading-snug">
                          {product.title}
                        </h3>
                      </button>

                      <div className="space-y-2">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span
                            className="font-mono font-bold text-sm tabular-nums"
                            style={{ color: priceTextColor }}
                          >
                            {formatTaka(product.selling_price, lang)}
                          </span>
                          {product.original_price &&
                            product.original_price > product.selling_price && (
                              <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                                {formatTaka(product.original_price, lang)}
                              </span>
                            )}
                        </div>
                        <button
                          type="button"
                          disabled={product.stock <= 0}
                          onClick={() =>
                            addToCart(
                              product,
                              1,
                              product.variants?.colors?.[0],
                              product.variants?.sizes?.[0],
                              true
                            )
                          }
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-opacity hover:opacity-95 disabled:opacity-40 cursor-pointer"
                          style={{ backgroundColor: brandColor, color: brandTextColor }}
                        >
                          {product.stock <= 0
                            ? lang === 'bn'
                              ? 'স্টক শেষ'
                              : 'Out of Stock'
                            : lang === 'bn'
                              ? 'এখনই কিনুন'
                              : 'Buy Now'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Main Responsive Product Catalog */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-bold">
              {selectedCategory === 'all'
                ? lang === 'bn'
                  ? 'সকল পণ্য'
                  : 'Products'
                : selectedCategory}
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredProducts.length} {lang === 'bn' ? 'টি পণ্য' : 'products'}
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div
              className={`rounded-2xl border p-12 text-center space-y-2 ${
                isDarkTheme
                  ? 'bg-slate-900 border-slate-800 text-slate-400'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <ShoppingBag className="w-10 h-10 mx-auto opacity-50" />
              <p className="text-base font-semibold">
                {lang === 'bn' ? 'কোনো পণ্য পাওয়া যায়নি' : 'No products found'}
              </p>
              <p className="text-xs">
                {lang === 'bn'
                  ? 'সেলার প্যানেল থেকে নতুন পণ্য যোগ করলেই তা সাথে সাথে এখানে দেখা যাবে।'
                  : 'Publish products in your Seller Panel and they will appear here instantly.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredProducts.map((product) => {
                const cover = getProductImages(product)[0];
                const discountPct =
                  product.original_price && product.original_price > product.selling_price
                    ? Math.round(
                        ((product.original_price - product.selling_price) /
                          product.original_price) *
                          100
                      )
                    : null;

                return (
                  <div
                    key={product.id}
                    className={`rounded-xl border overflow-hidden flex flex-col transition-transform hover:-translate-y-0.5 ${
                      isDarkTheme
                        ? 'bg-slate-900 border-slate-800'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openProductDetail(product)}
                      className="aspect-square w-full bg-slate-100 relative overflow-hidden cursor-pointer"
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-8 h-8 text-slate-400" />
                        </div>
                      )}
                      {discountPct && (
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[11px] font-mono font-bold bg-rose-600 text-white rounded-md">
                          -{discountPct}%
                        </span>
                      )}
                    </button>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => openProductDetail(product)}
                        className="text-left space-y-1 cursor-pointer"
                      >
                        {product.category && (
                          <p className="text-xs text-slate-400 truncate">{product.category}</p>
                        )}
                        <h3 className="text-sm font-semibold line-clamp-2 leading-snug">
                          {product.title}
                        </h3>
                      </button>

                      <div className="space-y-2.5">
                        <div className="flex items-baseline justify-between gap-2 flex-wrap">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span
                              className="font-mono font-bold text-sm tabular-nums"
                              style={{ color: priceTextColor }}
                            >
                              {formatTaka(product.selling_price, lang)}
                            </span>
                            {product.original_price &&
                              product.original_price > product.selling_price && (
                                <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                                  {formatTaka(product.original_price, lang)}
                                </span>
                              )}
                          </div>
                          {product.sold_count != null && product.sold_count > 0 && (
                            <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                              {product.sold_count}+ {lang === 'bn' ? 'বিক্রি' : 'sold'}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={product.stock <= 0}
                            onClick={() =>
                              addToCart(
                                product,
                                1,
                                product.variants?.colors?.[0],
                                product.variants?.sizes?.[0],
                                false
                              )
                            }
                            className={`min-h-[36px] px-2 py-1.5 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-40 cursor-pointer ${
                              isDarkTheme
                                ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {lang === 'bn' ? 'কার্ট' : 'Add'}
                          </button>
                          <button
                            type="button"
                            disabled={product.stock <= 0}
                            onClick={() =>
                              addToCart(
                                product,
                                1,
                                product.variants?.colors?.[0],
                                product.variants?.sizes?.[0],
                                true
                              )
                            }
                            className="min-h-[36px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-opacity hover:opacity-95 disabled:opacity-40 cursor-pointer"
                            style={{ backgroundColor: brandColor, color: brandTextColor }}
                          >
                            {lang === 'bn' ? 'কিনুন' : 'Buy'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* 100% Dynamic Multi-Tenant Store Footer (ZERO fake hotlines, emails, or hardcoded categories) */}
      <footer
        className={`mt-12 border-t py-8 px-4 sm:px-6 text-xs ${
          isDarkTheme
            ? 'border-slate-800 text-slate-400 bg-slate-900/60'
            : 'border-slate-200 text-slate-600 bg-white'
        }`}
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Column 1: Brand, Tagline & Optional Seller Links */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
                  storeLogoUrl || brandIsLight ? 'border border-slate-200/80' : ''
                }`}
                style={{
                  backgroundColor: storeLogoUrl ? '#FFFFFF' : brandColor,
                  color: brandTextColor,
                }}
              >
                {storeLogoUrl ? (
                  <img
                    src={storeLogoUrl}
                    alt={storeDisplayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Store className="w-4 h-4" />
                )}
              </div>
              <p
                className={`font-display font-bold text-base ${
                  isDarkTheme ? 'text-white' : 'text-slate-900'
                }`}
              >
                {storeDisplayName}
              </p>
            </div>

            {storeTagline && <p className="leading-relaxed">{storeTagline}</p>}

            {(marketing.facebook_url ||
              marketing.instagram_url ||
              marketing.youtube_url ||
              marketing.return_policy) && (
              <div className="flex items-center flex-wrap gap-2 pt-1">
                {marketing.facebook_url && (
                  <a
                    href={marketing.facebook_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      isDarkTheme
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Facebook</span>
                  </a>
                )}
                {marketing.instagram_url && (
                  <a
                    href={marketing.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      isDarkTheme
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Instagram</span>
                  </a>
                )}
                {marketing.youtube_url && (
                  <a
                    href={marketing.youtube_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      isDarkTheme
                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>YouTube</span>
                  </a>
                )}
                {marketing.return_policy && (
                  <button
                    type="button"
                    onClick={() => setPolicyModalOpen(true)}
                    style={{
                      color: isDarkTheme ? brandColor : brandAccentText,
                      borderColor: hexToRgba(brandColor, 0.35),
                      backgroundColor: hexToRgba(brandColor, 0.08),
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-opacity hover:opacity-85 cursor-pointer"
                  >
                    <FileText className="w-3 h-3" />
                    <span>
                      {lang === 'bn' ? 'রিটার্ন ও রিফান্ড পলিসি' : 'Return & Refund Policy'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Column 2: Dynamic Store Categories (hidden cleanly if none exist) */}
          {categoryOptions.length > 0 && (
            <div className="space-y-2.5">
              <p
                className={`font-display font-semibold text-sm ${
                  isDarkTheme ? 'text-white' : 'text-slate-900'
                }`}
              >
                {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {categoryOptions.map((cat) => (
                  <button
                    key={`footer-cat-${cat}`}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                      isDarkTheme
                        ? 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Column 3: Customer Care & Delivery (ONLY real fields from stores) */}
          {hasFooterContactOrDelivery && (
            <div className="space-y-2.5">
              <p
                className={`font-display font-semibold text-sm ${
                  isDarkTheme ? 'text-white' : 'text-slate-900'
                }`}
              >
                {lang === 'bn' ? 'যোগাযোগ ও ডেলিভারি' : 'Contact & Delivery'}
              </p>
              <div className="space-y-2">
                {storeWhatsapp && (
                  <a
                    href={whatsappHref || `tel:${storeWhatsapp}`}
                    target={whatsappHref ? '_blank' : undefined}
                    rel={whatsappHref ? 'noopener noreferrer' : undefined}
                    className="flex items-center gap-2 hover:underline"
                  >
                    <Phone
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: isDarkTheme ? brandColor : brandAccentText }}
                    />
                    <span className="font-mono tabular-nums">{storeWhatsapp}</span>
                  </a>
                )}
                {storeSupportEmail && (
                  <a
                    href={`mailto:${storeSupportEmail}`}
                    className="flex items-center gap-2 hover:underline break-all"
                  >
                    <Mail
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: isDarkTheme ? brandColor : brandAccentText }}
                    />
                    <span>{storeSupportEmail}</span>
                  </a>
                )}
                {storeAddress && (
                  <p className="flex items-start gap-2">
                    <MapPin
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: isDarkTheme ? brandColor : brandAccentText }}
                    />
                    <span>{storeAddress}</span>
                  </p>
                )}
                {(hasInsideDhaka || hasOutsideDhaka) && (
                  <p className="flex items-start gap-2">
                    <Truck
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: isDarkTheme ? brandColor : brandAccentText }}
                    />
                    <span>
                      {[
                        hasInsideDhaka
                          ? lang === 'bn'
                            ? `ঢাকার ভেতরে: ${formatTaka(deliveryInsideDhaka, lang)}`
                            : `Inside Dhaka: ${formatTaka(deliveryInsideDhaka, lang)}`
                          : null,
                        hasOutsideDhaka
                          ? lang === 'bn'
                            ? `ঢাকার বাইরে: ${formatTaka(deliveryOutsideDhaka, lang)}`
                            : `Outside Dhaka: ${formatTaka(deliveryOutsideDhaka, lang)}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (Dynamic Theme Color Active Nav Icons) */}
      <nav
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md ${
          isDarkTheme
            ? 'bg-slate-900/95 border-slate-800'
            : 'bg-white/95 border-slate-200'
        }`}
      >
        <div
          className={`grid ${categoryOptions.length > 0 ? 'grid-cols-4' : 'grid-cols-3'} h-14 items-center`}
        >
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setCartOpen(false);
              setTrackingOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            style={
              mobileActiveNav === 'home'
                ? { color: isDarkTheme ? brandColor : brandAccentText }
                : undefined
            }
            className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
              mobileActiveNav === 'home'
                ? ''
                : isDarkTheme
                  ? 'text-slate-400'
                  : 'text-slate-500'
            }`}
          >
            {mobileActiveNav === 'home' && (
              <span
                className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: brandColor }}
                aria-hidden="true"
              />
            )}
            <Home className="w-5 h-5" />
            <span>{lang === 'bn' ? 'হোম' : 'Home'}</span>
          </button>

          {categoryOptions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                setTrackingOpen(false);
                categoryBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              style={
                mobileActiveNav === 'categories'
                  ? { color: isDarkTheme ? brandColor : brandAccentText }
                  : undefined
              }
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                mobileActiveNav === 'categories'
                  ? ''
                  : isDarkTheme
                    ? 'text-slate-400'
                    : 'text-slate-500'
              }`}
            >
              {mobileActiveNav === 'categories' && (
                <span
                  className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                  style={{ backgroundColor: brandColor }}
                  aria-hidden="true"
                />
              )}
              <Grid2X2 className="w-5 h-5" />
              <span>{lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setCartOpen(false);
              setTrackingOpen(true);
            }}
            style={
              mobileActiveNav === 'track'
                ? { color: isDarkTheme ? brandColor : brandAccentText }
                : undefined
            }
            className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
              mobileActiveNav === 'track'
                ? ''
                : isDarkTheme
                  ? 'text-slate-400'
                  : 'text-slate-500'
            }`}
          >
            {mobileActiveNav === 'track' && (
              <span
                className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: brandColor }}
                aria-hidden="true"
              />
            )}
            <Truck className="w-5 h-5" />
            <span>{lang === 'bn' ? 'ট্র্যাক' : 'Track'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTrackingOpen(false);
              setCartOpen(true);
              setCheckoutStep('cart');
            }}
            style={
              mobileActiveNav === 'cart'
                ? { color: isDarkTheme ? brandColor : brandAccentText }
                : undefined
            }
            className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
              mobileActiveNav === 'cart'
                ? ''
                : isDarkTheme
                  ? 'text-slate-400'
                  : 'text-slate-500'
            }`}
          >
            {mobileActiveNav === 'cart' && (
              <span
                className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: brandColor }}
                aria-hidden="true"
              />
            )}
            <div className="relative">
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center"
                  style={{ backgroundColor: brandColor, color: brandTextColor }}
                >
                  {cartCount > 9 ? '9+' : cartCount}
                </span>
              )}
            </div>
            <span>{lang === 'bn' ? 'কার্ট' : 'Cart'}</span>
          </button>
        </div>
      </nav>

      {/* Floating WhatsApp Contact Button (ONLY if store.whatsapp_number is set) */}
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className="fixed bottom-18 md:bottom-5 right-4 md:right-5 z-40 inline-flex items-center gap-2 min-h-[46px] px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-lg transition-transform hover:scale-105"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      )}

      {/* ==================== PRODUCT DETAIL MODAL ==================== */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5"
          onClick={() => setActiveProduct(null)}
        >
          <div
            className="w-full sm:max-w-4xl max-h-[92vh] bg-white text-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveProduct(null)}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back to store'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-medium text-slate-600 truncate">
                  {activeProduct.category || storeDisplayName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label="Close product detail"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-8">
              {/* Top 2-Column Gallery + Contiguous Purchase Module */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                {/* Multi-Image Gallery */}
                <div className="md:col-span-6 space-y-3">
                  {(() => {
                    const imgs = getProductImages(activeProduct);
                    const mainImg = imgs[activeImgIdx] || imgs[0];
                    return (
                      <>
                        <div className="aspect-square w-full rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                          {mainImg ? (
                            <img
                              src={mainImg}
                              alt={activeProduct.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-12 h-12 text-slate-400" />
                          )}
                        </div>
                        {imgs.length > 1 && (
                          <div className="grid grid-cols-5 gap-2">
                            {imgs.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setActiveImgIdx(idx)}
                                className={`aspect-square rounded-lg border overflow-hidden cursor-pointer ${
                                  idx === activeImgIdx
                                    ? 'ring-2'
                                    : 'border-slate-200 opacity-75 hover:opacity-100'
                                }`}
                                style={
                                  idx === activeImgIdx
                                    ? {
                                        borderColor: brandColor,
                                        boxShadow: `0 0 0 2px ${hexToRgba(brandColor, 0.3)}`,
                                      }
                                    : undefined
                                }
                              >
                                <img
                                  src={url}
                                  alt={`View ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Purchase Module */}
                <div className="md:col-span-6 space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                      {activeProduct.title}
                    </h2>
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span
                        className="font-mono text-2xl font-bold tabular-nums"
                        style={{ color: isLightHexColor(brandColor) ? '#0F172A' : brandColor }}
                      >
                        {formatTaka(activeProduct.selling_price, lang)}
                      </span>
                      {activeProduct.original_price &&
                        activeProduct.original_price > activeProduct.selling_price && (
                          <>
                            <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                              {formatTaka(activeProduct.original_price, lang)}
                            </span>
                            <span className="text-xs font-semibold text-rose-600">
                              {Math.round(
                                ((activeProduct.original_price - activeProduct.selling_price) /
                                  activeProduct.original_price) *
                                  100
                              )}
                              % OFF
                            </span>
                          </>
                        )}
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap text-xs">
                      <span
                        className={`font-medium ${
                          activeProduct.stock > 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {activeProduct.stock > 0
                          ? lang === 'bn'
                            ? `স্টকে আছে (${activeProduct.stock} পিস)`
                            : `In Stock (${activeProduct.stock} available)`
                          : lang === 'bn'
                            ? 'স্টক শেষ'
                            : 'Out of Stock'}
                      </span>
                      {activeProduct.sold_count != null && activeProduct.sold_count > 0 && (
                        <span className="text-slate-500 font-medium tabular-nums">
                          · {activeProduct.sold_count}+ {lang === 'bn' ? 'টি বিক্রি হয়েছে' : 'sold'}
                        </span>
                      )}
                      {activeProduct.sku && (
                        <span className="font-mono text-[11px] text-slate-400">
                          · SKU: {activeProduct.sku}
                        </span>
                      )}
                    </div>
                    {activeProduct.warranty && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>{activeProduct.warranty}</span>
                      </div>
                    )}
                  </div>

                  {/* Color Variants */}
                  {activeProduct.variants?.colors && activeProduct.variants.colors.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-700">
                        {lang === 'bn' ? 'রং নির্বাচন করুন' : 'Color'}:{' '}
                        <span className="font-normal text-slate-500">{pdpColor}</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeProduct.variants.colors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setPdpColor(c)}
                            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-lg border cursor-pointer ${
                              pdpColor === c
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Size Variants */}
                  {activeProduct.variants?.sizes && activeProduct.variants.sizes.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-700">
                        {lang === 'bn' ? 'সাইজ নির্বাচন করুন' : 'Size'}:{' '}
                        <span className="font-normal text-slate-500">{pdpSize}</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeProduct.variants.sizes.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setPdpSize(s)}
                            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-lg border cursor-pointer ${
                              pdpSize === s
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quantity + Buy CTAs */}
                  <div className="pt-2 space-y-3">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setPdpQty((q) => Math.max(1, q - 1))}
                        className="w-10 h-10 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-12 text-center text-sm font-mono font-bold tabular-nums">
                        {pdpQty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPdpQty((q) => Math.min(Math.max(1, activeProduct.stock), q + 1))
                        }
                        className="w-10 h-10 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={activeProduct.stock <= 0}
                        onClick={() => {
                          addToCart(activeProduct, pdpQty, pdpColor, pdpSize, false);
                          setActiveProduct(null);
                        }}
                        className="min-h-[46px] px-4 py-2.5 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        {lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}
                      </button>
                      <button
                        type="button"
                        disabled={activeProduct.stock <= 0}
                        onClick={() => {
                          addToCart(activeProduct, pdpQty, pdpColor, pdpSize, true);
                          setActiveProduct(null);
                        }}
                        className="min-h-[46px] px-4 py-2.5 text-sm font-semibold rounded-xl transition-opacity hover:opacity-95 disabled:opacity-40 cursor-pointer"
                        style={{ backgroundColor: brandColor, color: brandTextColor }}
                      >
                        {lang === 'bn' ? 'এখনই অর্ডার করুন' : 'Buy Now'}
                      </button>
                    </div>
                  </div>

                  {/* Delivery Info Note (ONLY when seller set delivery charges) */}
                  {(hasInsideDhaka || hasOutsideDhaka) && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Truck className="w-4 h-4" style={{ color: brandAccentText }} />
                        {lang === 'bn' ? 'ডেলিভারি তথ্য' : 'Delivery Charges'}
                      </p>
                      <p>
                        {[
                          hasInsideDhaka
                            ? lang === 'bn'
                              ? `ঢাকার ভেতরে: ${formatTaka(deliveryInsideDhaka, lang)}`
                              : `Inside Dhaka: ${formatTaka(deliveryInsideDhaka, lang)}`
                            : null,
                          hasOutsideDhaka
                            ? lang === 'bn'
                              ? `ঢাকার বাইরে: ${formatTaka(deliveryOutsideDhaka, lang)}`
                              : `Outside Dhaka: ${formatTaka(deliveryOutsideDhaka, lang)}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Description */}
              {activeProduct.description && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {lang === 'bn' ? 'পণ্যের বিবরণ' : 'Product Description'}
                  </h3>
                  <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                    {activeProduct.description}
                  </p>
                </div>
              )}

              {/* Optional Video Preview (YouTube embed or Facebook Watch card) */}
              {(() => {
                const videoUrl = getProductVideoUrl(activeProduct);
                if (!videoUrl) return null;
                const ytEmbed = getYouTubeEmbedUrl(videoUrl);
                return (
                  <div className="pt-4 border-t border-slate-100 space-y-2.5">
                    <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                      <PlayCircle className="w-4 h-4" style={{ color: brandAccentText }} />
                      <span>{lang === 'bn' ? 'প্রোডাক্ট ভিডিও' : 'Product Video'}</span>
                    </h3>
                    {ytEmbed ? (
                      <div className="aspect-video w-full max-w-xl rounded-xl overflow-hidden border border-slate-200 bg-black">
                        <iframe
                          src={ytEmbed}
                          title={activeProduct.title}
                          allowFullScreen
                          className="w-full h-full"
                        />
                      </div>
                    ) : (
                      <a
                        href={videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2.5 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 transition-colors"
                      >
                        <PlayCircle className="w-5 h-5 text-sky-600 shrink-0" />
                        <span>
                          {lang === 'bn'
                            ? 'ফেসবুক প্রোডাক্ট ভিডিও দেখুন'
                            : 'Watch Product Video'}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                      </a>
                    )}
                  </div>
                );
              })()}

              {/* Specifications Table */}
              {(() => {
                const specs = parseProductSpecs(activeProduct.specs);
                if (specs.length === 0) return null;
                return (
                  <div className="pt-4 border-t border-slate-100 space-y-2.5">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {lang === 'bn' ? 'স্পেসিফিকেশন' : 'Specifications'}
                    </h3>
                    <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                      {specs.map((s, idx) => (
                        <div key={idx} className="grid grid-cols-12 text-sm">
                          <div className="col-span-5 bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                            {s.key}
                          </div>
                          <div className="col-span-7 px-3.5 py-2.5 text-slate-900">{s.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Customer Reviews + Write Review */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {lang === 'bn' ? 'কাস্টমার রিভিউ' : 'Customer Reviews'} (
                  {activeProductReviews.length})
                </h3>

                {activeProductReviews.length > 0 && (
                  <div className="space-y-3">
                    {activeProductReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {rev.customer_name}
                          </span>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3.5 h-3.5 ${
                                  n <= rev.rating
                                    ? 'text-amber-500 fill-amber-500'
                                    : 'text-slate-300'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-sm text-slate-700">{rev.comment}</p>
                        {rev.seller_reply && (
                          <p
                            className="text-xs rounded-lg p-2.5 border"
                            style={{
                              color: brandAccentText,
                              backgroundColor: hexToRgba(brandColor, 0.08),
                              borderColor: hexToRgba(brandColor, 0.22),
                            }}
                          >
                            <span className="font-semibold">
                              {storeDisplayName}:{' '}
                            </span>
                            {rev.seller_reply}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleSubmitProductReview}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    {lang === 'bn' ? 'রিভিউ লিখুন' : 'Leave a Review'}
                  </p>
                  {revSaved && (
                    <p className="text-xs text-emerald-700 font-medium">
                      {lang === 'bn'
                        ? 'আপনার রিভিউ যুক্ত হয়েছে!'
                        : 'Thank you! Your review has been published.'}
                    </p>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      required
                      value={revName}
                      onChange={(e) => setRevName(e.target.value)}
                      placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your name'}
                      className="flex-1 min-h-[40px] px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRevRating(n)}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              n <= revRating
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'পণ্যটি সম্পর্কে আপনার মতামত লিখুন...' : 'Share your experience...'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={revSubmitting}
                    className="min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: brandColor, color: brandTextColor }}
                  >
                    {revSubmitting
                      ? '...'
                      : lang === 'bn'
                        ? 'রিভিউ জমা দিন'
                        : 'Submit Review'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CART & CHECKOUT DRAWER ==================== */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="w-full max-w-lg h-full bg-white text-slate-900 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (checkoutStep === 'checkout') {
                      setCheckoutStep('cart');
                    } else {
                      setCartOpen(false);
                    }
                  }}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="font-display text-base font-bold text-slate-900 truncate">
                  {checkoutStep === 'cart'
                    ? `${lang === 'bn' ? 'শপিং কার্ট' : 'Shopping Cart'} (${cartCount})`
                    : checkoutStep === 'checkout'
                      ? lang === 'bn'
                        ? 'চেকআউট ও ডেলিভারি তথ্য'
                        : 'Checkout & Delivery'
                      : lang === 'bn'
                        ? 'অর্ডার সফল হয়েছে'
                        : 'Order Confirmed'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step 1: Cart Items */}
            {checkoutStep === 'cart' && (
              <>
                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {cart.length === 0 ? (
                    <div className="py-16 text-center space-y-2 text-slate-500">
                      <ShoppingCart className="w-10 h-10 mx-auto opacity-40" />
                      <p className="text-sm font-medium">
                        {lang === 'bn' ? 'আপনার কার্ট বর্তমানে খালি' : 'Your cart is empty'}
                      </p>
                    </div>
                  ) : (
                    cart.map((item) => {
                      const img = getProductImages(item.product)[0];
                      return (
                        <div
                          key={item.key}
                          className="p-3 rounded-xl border border-slate-200 flex items-center gap-3"
                        >
                          <div className="w-16 h-16 rounded-lg bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                            {img ? (
                              <img
                                src={img}
                                alt={item.product.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {item.product.title}
                            </p>
                            {(item.selectedColor || item.selectedSize) && (
                              <p className="text-xs text-slate-500">
                                {[item.selectedColor, item.selectedSize]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                            <p
                              className="font-mono text-xs font-bold tabular-nums"
                              style={{ color: isLightHexColor(brandColor) ? '#0F172A' : brandColor }}
                            >
                              {formatTaka(item.product.selling_price * item.quantity, lang)}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <button
                              type="button"
                              onClick={() => removeCartItem(item.key)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <div className="inline-flex items-center border border-slate-200 rounded-md">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.key, -1)}
                                className="w-7 h-7 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-7 text-center text-xs font-mono font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.key, 1)}
                                className="w-7 h-7 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="p-5 border-t border-slate-200 space-y-3 shrink-0 bg-slate-50">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">
                        {lang === 'bn' ? 'পণ্যের মূল্য' : 'Subtotal'}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatTaka(subtotal, lang)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCheckoutStep('checkout')}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold rounded-xl transition-opacity hover:opacity-95 cursor-pointer"
                      style={{ backgroundColor: brandColor, color: brandTextColor }}
                    >
                      {lang === 'bn' ? 'চেকআউট করুন' : 'Proceed to Checkout'}
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Step 2: Checkout Form */}
            {checkoutStep === 'checkout' && (
              <form onSubmit={handlePlaceOrder} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('cart')}
                    style={{ color: brandAccentText }}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'কার্টে ফিরে যান' : 'Back to Cart'}</span>
                  </button>

                  {checkoutError && (
                    <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{checkoutError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        {lang === 'bn' ? 'আপনার পূর্ণ নাম *' : 'Full Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={custName}
                        onChange={(e) => setCustName(e.target.value)}
                        placeholder={lang === 'bn' ? 'যেমন: তানভীর আহমেদ' : 'e.g., Tanvir Ahmed'}
                        className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        {lang === 'bn' ? 'মোবাইল নম্বর (১১ সংখ্যা) *' : 'Mobile Number (11 digits) *'}
                      </label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={11}
                        required
                        value={custPhone}
                        onChange={(e) =>
                          setCustPhone(e.target.value.replace(/\D/g, '').slice(0, 11))
                        }
                        placeholder="017XXXXXXXX"
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  </div>

                  {/* Clean White Searchable Cascading BD Location Dropdowns */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <SearchableSelect
                      label={lang === 'bn' ? 'বিভাগ *' : 'Division *'}
                      value={division}
                      options={divisionNames}
                      placeholder={lang === 'bn' ? 'বিভাগ বাছাই' : 'Division'}
                      searchPlaceholder={lang === 'bn' ? 'বিভাগ খুঁজুন...' : 'Search division...'}
                      onChange={(nextDiv) => {
                        setDivision(nextDiv);
                        const firstDist =
                          BD_LOCATIONS.find((d) => d.name === nextDiv)?.districts[0]?.name || '';
                        setDistrict(firstDist);
                        setUpazila('');
                      }}
                    />

                    <SearchableSelect
                      label={lang === 'bn' ? 'জেলা *' : 'District *'}
                      value={district}
                      options={districtOptions}
                      disabled={!division}
                      placeholder={lang === 'bn' ? 'জেলা বাছাই' : 'District'}
                      searchPlaceholder={lang === 'bn' ? 'জেলা খুঁজুন...' : 'Search district...'}
                      onChange={(nextDist) => {
                        setDistrict(nextDist);
                        setUpazila('');
                      }}
                    />

                    <SearchableSelect
                      label={lang === 'bn' ? 'উপজেলা / থানা *' : 'Upazila / Thana *'}
                      value={upazila}
                      options={upazilaOptions}
                      disabled={!district}
                      placeholder={lang === 'bn' ? 'উপজেলা বাছাই' : 'Upazila'}
                      searchPlaceholder={lang === 'bn' ? 'উপজেলা খুঁজুন...' : 'Search upazila...'}
                      onChange={setUpazila}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      {lang === 'bn' ? 'বিস্তারিত ঠিকানা (বাসা, রোড, এলাকা) *' : 'Full Street / House Address *'}
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={addressDetail}
                      onChange={(e) => setAddressDetail(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'বাসা নং, রোড নং, ব্লক/এলাকার নাম লিখুন'
                          : 'House #, Road #, Area / Landmark'
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  {/* Payment Options */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-800">
                      {lang === 'bn' ? 'পেমেন্ট মাধ্যম নির্বাচন করুন' : 'Select Payment Method'}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {paymentConfig.cod_enabled && (
                        <button
                          type="button"
                          onClick={() => setPayChoice('cod')}
                          style={
                            payChoice === 'cod'
                              ? {
                                  borderColor: brandColor,
                                  backgroundColor: hexToRgba(brandColor, 0.08),
                                }
                              : undefined
                          }
                          className={`p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                            payChoice === 'cod' ? '' : 'border-slate-200 bg-white'
                          }`}
                        >
                          <p className="font-semibold text-slate-900">
                            {lang === 'bn' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)'}
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            {lang === 'bn'
                              ? 'পণ্য হাতে পেয়ে সম্পূর্ণ টাকা পরিশোধ করুন'
                              : 'Pay in cash when your parcel arrives'}
                          </p>
                        </button>
                      )}

                      {paymentConfig.advance_enabled && (
                        <button
                          type="button"
                          onClick={() => setPayChoice('advance')}
                          style={
                            payChoice === 'advance'
                              ? {
                                  borderColor: brandColor,
                                  backgroundColor: hexToRgba(brandColor, 0.08),
                                }
                              : undefined
                          }
                          className={`p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                            payChoice === 'advance' ? '' : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900">
                              {lang === 'bn'
                                ? 'অ্যাডভান্স পেমেন্ট (বিকাশ / নগদ)'
                                : 'Advance Payment (bKash / Nagad)'}
                            </p>
                            {paymentConfig.discount_type !== 'none' &&
                              paymentConfig.discount_value > 0 && (
                                <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md">
                                  {lang === 'bn' ? 'ছাড়: ' : 'Save '}
                                  {paymentConfig.discount_type === 'fixed'
                                    ? formatTaka(paymentConfig.discount_value, lang)
                                    : `${paymentConfig.discount_value}%`}
                                </span>
                              )}
                          </div>
                          <p className="text-slate-500 mt-0.5">
                            {paymentConfig.manual_mfs.bkash_number &&
                              `bKash: ${paymentConfig.manual_mfs.bkash_number} `}
                            {paymentConfig.manual_mfs.nagad_number &&
                              `· Nagad: ${paymentConfig.manual_mfs.nagad_number}`}
                          </p>
                        </button>
                      )}
                    </div>

                    {payChoice === 'advance' &&
                      paymentConfig.advance_enabled &&
                      paymentConfig.advance_mode === 'manual_mfs' && (
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {paymentConfig.manual_mfs.instructions ||
                              (lang === 'bn'
                                ? 'উপরের বিকাশ/নগদ নম্বরে টাকা পাঠিয়ে TrxID ও আপনার নম্বর নিচে দিন।'
                                : 'Send total amount to the bKash/Nagad number above and enter your TrxID below.')}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              required
                              value={trxId}
                              onChange={(e) => setTrxId(e.target.value)}
                              placeholder="TrxID (e.g. 9G8K2LM1)"
                              className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                            />
                            <input
                              type="tel"
                              inputMode="numeric"
                              maxLength={11}
                              required
                              value={senderPhone}
                              onChange={(e) =>
                                setSenderPhone(e.target.value.replace(/\D/g, '').slice(0, 11))
                              }
                              placeholder={lang === 'bn' ? 'প্রেরক নম্বর (01...)' : 'Sender Phone (01...)'}
                              className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                            />
                          </div>
                        </div>
                      )}
                  </div>
                  {/* Promo Code / Coupon Box */}
                  {(paymentConfig.coupons || []).some((c) => c.active) && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <label className="block text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-indigo-600" />
                        <span>{lang === 'bn' ? 'প্রোমো / কুপন কোড (যদি থাকে)' : 'Have a Promo Code?'}</span>
                      </label>
                      {appliedCoupon ? (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                            <Tag className="w-3.5 h-3.5" />
                            <span className="font-mono">{appliedCoupon.code}</span>
                            <span>
                              (
                              {appliedCoupon.discount_type === 'fixed'
                                ? `-${formatTaka(appliedCoupon.discount_value, lang)}`
                                : `-${appliedCoupon.discount_value}%`}
                              )
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedCoupon(null);
                              setCouponInput('');
                              setCouponError(null);
                            }}
                            className="text-rose-600 hover:underline font-medium cursor-pointer"
                          >
                            {lang === 'bn' ? 'বাদ দিন' : 'Remove'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                            placeholder={lang === 'bn' ? 'কোড লিখুন (যেমন: EID100)' : 'Enter code (e.g., EID100)'}
                            className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={handleApplyCoupon}
                            className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer"
                          >
                            {lang === 'bn' ? 'প্রয়োগ' : 'Apply'}
                          </button>
                        </div>
                      )}
                      {couponError && <p className="text-[11px] text-rose-600">{couponError}</p>}
                    </div>
                  )}
                </div>

                {/* Sticky Checkout Totals & Place Order CTA */}
                <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-2 text-xs shrink-0">
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'bn' ? 'পণ্যের মূল্য' : 'Subtotal'}</span>
                    <span className="font-mono tabular-nums">{formatTaka(subtotal, lang)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {isInsideDhaka(division, district)
                        ? lang === 'bn'
                          ? 'ডেলিভারি (ঢাকার ভেতরে)'
                          : 'Delivery (Inside Dhaka)'
                        : lang === 'bn'
                          ? 'ডেলিভারি (ঢাকার বাইরে)'
                          : 'Delivery (Outside Dhaka)'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatTaka(deliveryCharge, lang)}
                    </span>
                  </div>
                  {advanceDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>{lang === 'bn' ? 'অ্যাডভান্স পেমেন্ট ছাড়' : 'Advance Discount'}</span>
                      <span className="font-mono tabular-nums">
                        -{formatTaka(advanceDiscount, lang)}
                      </span>
                    </div>
                  )}
                  {couponDiscount > 0 && appliedCoupon && (
                    <div className="flex justify-between text-indigo-700 font-medium">
                      <span>
                        {lang === 'bn' ? 'কুপন ছাড়' : 'Promo'} ({appliedCoupon.code})
                      </span>
                      <span className="font-mono tabular-nums">
                        -{formatTaka(couponDiscount, lang)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                    <span>{lang === 'bn' ? 'সর্বমোট' : 'Total Payable'}</span>
                    <span className="font-mono tabular-nums">{formatTaka(grandTotal, lang)}</span>
                  </div>

                  <button
                    type="submit"
                    disabled={placingOrder}
                    className="w-full mt-2 min-h-[46px] px-4 py-2.5 text-sm font-semibold rounded-xl transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: brandColor, color: brandTextColor }}
                  >
                    {placingOrder
                      ? lang === 'bn'
                        ? 'অর্ডার জমা হচ্ছে...'
                        : 'Placing Order...'
                      : lang === 'bn'
                        ? `অর্ডার কনফার্ম করুন (${formatTaka(grandTotal, lang)})`
                        : `Confirm Order (${formatTaka(grandTotal, lang)})`}
                  </button>
                </div>
              </form>
            )}

            {/* Step 3: Order Success Receipt */}
            {checkoutStep === 'success' && placedOrder && (
              <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    {lang === 'bn' ? 'অর্ডার সফলভাবে গ্রহণ করা হয়েছে!' : 'Order Placed Successfully!'}
                  </h3>
                  <p className="text-sm text-slate-500">
                    {lang === 'bn' ? 'অর্ডার নম্বর:' : 'Order ID:'}{' '}
                    <span className="font-mono font-bold text-slate-900">
                      #{placedOrder.order_number || placedOrder.id.slice(0, 8)}
                    </span>
                  </p>
                </div>

                <div className="w-full p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-1.5">
                  <p className="font-semibold text-slate-900">{placedOrder.customer_name}</p>
                  <p className="text-slate-600">
                    {[placedOrder.upazila, placedOrder.district, placedOrder.division]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  <p className="text-slate-600">{placedOrder.address_detail}</p>
                  <p className="pt-1 font-mono font-bold text-slate-900">
                    {lang === 'bn' ? 'মোট:' : 'Total:'} {formatTaka(placedOrder.total_amount, lang)}
                  </p>
                  <p className="text-amber-700 flex items-center gap-1 pt-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? 'আপনি ১২ ঘন্টার মধ্যে অর্ডার ট্র্যাকিং থেকে অর্ডার বাতিল করতে পারবেন।'
                        : 'You may cancel this order within 12 hours via Track Order.'}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2.5 w-full pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      setTrackQuery(placedOrder.order_number || placedOrder.customer_phone || '');
                      setTrackingOpen(true);
                    }}
                    className="flex-1 min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    {lang === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track Order'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="flex-1 min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
                    style={{ backgroundColor: brandColor, color: brandTextColor }}
                  >
                    {lang === 'bn' ? 'কেনাকাটা চালিয়ে যান' : 'Continue Shopping'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== ORDER TRACKING MODAL (WITH 12H CANCEL) ==================== */}
      {trackingOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5"
          onClick={() => setTrackingOpen(false)}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[88vh] bg-white text-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setTrackingOpen(false)}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 truncate">
                    {lang === 'bn' ? 'অর্ডার ট্র্যাকিং' : 'Track Your Order'}
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {lang === 'bn'
                      ? 'অর্ডার নম্বর বা মোবাইল নম্বর দিয়ে স্ট্যাটাস দেখুন (১২ ঘন্টার মধ্যে বাতিল করা যাবে)'
                      : 'Search by Order ID or Phone Number (12-hour cancellation window supported)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTrackingOpen(false)}
                aria-label="Close order tracking"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'অর্ডার আইডি (VX-...) বা মোবাইল নম্বর লিখুন...'
                      : 'Enter Order ID (VX-...) or Phone Number...'
                  }
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {trackingLoading ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  {lang === 'bn' ? 'অর্ডার খোঁজা হচ্ছে...' : 'Searching orders...'}
                </p>
              ) : trackedOrders.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  {lang === 'bn' ? 'কোনো অর্ডার পাওয়া যায়নি' : 'No matching orders found'}
                </p>
              ) : (
                trackedOrders.map((o) => {
                  const st = ORDER_STATUS_META[o.status] ?? ORDER_STATUS_META.pending_12h;
                  const win12h =
                    o.status === 'pending_12h'
                      ? getPending12hRemaining(o.created_at, lang)
                      : null;
                  const canCancel = o.status === 'pending_12h' && win12h && !win12h.isExpired;

                  return (
                    <div
                      key={o.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <p className="font-mono font-bold text-sm text-slate-900">
                            #{o.order_number || o.id.slice(0, 8)} · {o.customer_name}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatDateTime(o.created_at, lang)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-md border ${st.colorClass}`}
                        >
                          {lang === 'bn' ? st.bn : st.en}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                        <span>
                          {[o.upazila, o.district, o.division].filter(Boolean).join(', ')}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatTaka(o.total_amount, lang)}
                        </span>
                      </div>

                      {canCancel && (
                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs text-amber-700 inline-flex items-center gap-1 font-medium">
                            <Clock className="w-3.5 h-3.5" />
                            {win12h.label}
                          </span>
                          <button
                            type="button"
                            disabled={cancellingId === o.id}
                            onClick={() => handleCancelOrderWithin12h(o)}
                            className="min-h-[34px] px-3 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            {cancellingId === o.id
                              ? '...'
                              : lang === 'bn'
                                ? 'অর্ডার বাতিল করুন'
                                : 'Cancel Order'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== RETURN & REFUND POLICY MODAL ==================== */}
      {policyModalOpen && marketing.return_policy && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5"
          onClick={() => setPolicyModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85vh] bg-white text-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPolicyModalOpen(false)}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {lang === 'bn' ? 'রিটার্ন ও রিফান্ড পলিসি' : 'Return & Refund Policy'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                aria-label="Close return policy"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {marketing.return_policy}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
