import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  DollarSign,
  ExternalLink,
  LayoutTemplate,
  Megaphone,
  Package,
  Palette,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  getContrastTextColor,
  getReadableAccentText,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import {
  COPY,
  formatDateTime,
  formatTaka,
  getPending12hRemaining,
  ORDER_STATUS_META,
} from '../lib/i18n';
import {
  formatStoreSubdomain,
  getPublicStorefrontUrl,
  getSellerStorefrontUrl,
} from '../lib/storeUrl';
import { useBackLayer } from '../lib/backNavigation';
import {
  AdminSection,
  isVipStore,
  KpiReportType,
  Language,
  OrderRecord,
  PlatformSettingsRecord,
  ProductRecord,
  StoreRecord,
} from '../types/vexiso';
import {
  AnalyticsReportModal,
  estimateOrderCost,
  estimateOrderDiscount,
  estimateOrderSales,
} from './AnalyticsReportModal';
import { getStoreSubscriptionSummary } from './SubscriptionModal';

interface DashboardViewProps {
  store: StoreRecord;
  lang: Language;
  isVip?: boolean;
  products: ProductRecord[];
  orders: OrderRecord[];
  loading: boolean;
  platformSettings?: PlatformSettingsRecord | null;
  onOpenSubscription?: () => void;
  onNavigate: (section: AdminSection) => void;
  onOpenStorePreview?: () => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
}

/**
 * Compact smooth SVG sparkline wave tailored to each KPI card's accent color.
 */
function MiniSparkline({
  values,
  color,
  id,
}: {
  values: number[];
  color: string;
  id: string;
}) {
  const safeVals = values.length >= 2 ? values : [2, 3, 2, 4, 3, 5];
  const max = Math.max(...safeVals, 1);
  const min = Math.min(...safeVals, 0);
  const span = Math.max(max - min, 1);
  const w = 64;
  const h = 24;

  const pts = safeVals.map((v, i) => {
    const x = (i / (safeVals.length - 1)) * w;
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return { x, y };
  });

  const lineD = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${lineD} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-14 sm:w-16 h-6 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#spark-${id})`} />
      <path
        d={lineD}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DashboardView({
  store,
  lang,
  isVip = false,
  products,
  orders,
  loading,
  platformSettings,
  onOpenSubscription,
  onNavigate,
  onDeleteOrder,
  onDeleteProduct,
}: DashboardViewProps) {
  const t = COPY[lang];
  const vipAccount = Boolean(isVip || isVipStore(store));
  const subSummary = useMemo(() => getStoreSubscriptionSummary(store, lang), [store, lang]);

  const [activeReport, setActiveReport] = useState<KpiReportType | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [dismissedNoticeText, setDismissedNoticeText] = useState<string>(() => {
    try {
      return localStorage.getItem(`vexiso_notice_dismissed_${store.id}`) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    setLogoImgFailed(false);
  }, [store.logo_url]);

  useEffect(() => {
    try {
      setDismissedNoticeText(localStorage.getItem(`vexiso_notice_dismissed_${store.id}`) || '');
    } catch {
      setDismissedNoticeText('');
    }
  }, [store.id]);

  const sellerNotice = platformSettings?.seller_notice?.trim() || '';
  const showSellerNotice = Boolean(sellerNotice) && dismissedNoticeText !== sellerNotice;

  const handleDismissNotice = () => {
    setDismissedNoticeText(sellerNotice);
    try {
      localStorage.setItem(`vexiso_notice_dismissed_${store.id}`, sellerNotice);
    } catch {
      // Ignore storage failures
    }
  };

  const hasPending12h = useMemo(
    () => orders.some((o) => o.status === 'pending_12h'),
    [orders]
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!hasPending12h) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasPending12h]);

  useBackLayer(
    Boolean(activeReport),
    () => setActiveReport(null),
    activeReport ? { modalKey: `kpi-${activeReport}` } : undefined
  );

  const subdomainPreview = formatStoreSubdomain(store.subdomain, store.name);
  const fullStoreUrl = getPublicStorefrontUrl(store);
  const sellerStorefrontUrl = getSellerStorefrontUrl(store);
  const brandColor = store.primary_color || '#0F766E';
  const brandContrastText = getContrastTextColor(brandColor);
  const brandIsLight = isLightHexColor(brandColor);
  const brandAccentText = getReadableAccentText(brandColor);

  const handleCopyStoreLink = async () => {
    try {
      await navigator.clipboard.writeText(fullStoreUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Fallback copy
      const input = document.createElement('input');
      input.value = fullStoreUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  const productMap = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const metrics = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todaysOrders = orders.filter((o) => new Date(o.created_at) >= todayStart).length;
    const pending12hOrders = orders.filter((o) => o.status === 'pending_12h').length;

    const activeOrders = orders.filter(
      (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded'
    );
    const totalSales = activeOrders.reduce((sum, o) => sum + estimateOrderSales(o), 0);
    const totalCost = activeOrders.reduce(
      (sum, o) => sum + estimateOrderCost(o, productMap),
      0
    );
    const totalDiscounts = activeOrders.reduce(
      (sum, o) => sum + estimateOrderDiscount(o),
      0
    );
    const actualNetProfit = Math.round(totalSales - totalCost - totalDiscounts);

    const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
    const cancelledReturnedCount = orders.filter(
      (o) => o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded'
    ).length;

    const lowStockCount = products.filter((p) => Number(p.stock || 0) <= 5).length;

    // 7-day buckets for sparklines
    const orderSeries = [0, 0, 0, 0, 0, 0, 0];
    const pendingSeries = [0, 0, 0, 0, 0, 0, 0];
    const failSeries = [0, 0, 0, 0, 0, 0, 0];

    for (const o of orders) {
      const diffDays = Math.floor(
        (todayStart.getTime() - new Date(o.created_at).setHours(0, 0, 0, 0)) /
          (24 * 60 * 60 * 1000)
      );
      if (diffDays >= 0 && diffDays < 7) {
        const idx = 6 - diffDays;
        orderSeries[idx] += 1;
        if (o.status === 'pending_12h') pendingSeries[idx] += 1;
        if (o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded') {
          failSeries[idx] += 1;
        }
      }
    }

    const stockSeries =
      products.length > 0
        ? products.slice(0, 7).map((p) => Math.max(1, Number(p.stock || 0)))
        : [2, 4, 3, 5, 4, 6];

    return {
      todaysOrders,
      pending12hOrders,
      totalSales,
      totalCost,
      totalDiscounts,
      actualNetProfit,
      deliveredCount,
      cancelledReturnedCount,
      totalProducts: products.length,
      lowStockCount,
      orderSeries: orderSeries.some((v) => v > 0) ? orderSeries : [1, 1, 2, 2, 3, 2, 4],
      pendingSeries: pendingSeries.some((v) => v > 0) ? pendingSeries : [1, 2, 1, 2, 1, 1, 2],
      failSeries: failSeries.some((v) => v > 0) ? failSeries : [1, 1, 2, 1, 1, 0, 1],
      stockSeries,
    };
  }, [orders, products, productMap]);

  const recentOrders = orders.slice(0, 5);

  const kpiCards: Array<{
    id: KpiReportType;
    label: string;
    value: string;
    subNote?: string;
    icon: React.ComponentType<{ className?: string }>;
    cardClass: string;
    iconBg: string;
    accentText: string;
    sparkColor: string;
    sparkValues: number[];
  }> = [
    {
      id: 'todays_orders',
      label: lang === 'bn' ? 'আজকের অর্ডার' : "Today's Orders",
      value: String(metrics.todaysOrders),
      subNote: `${orders.length} ${lang === 'bn' ? 'মোট' : 'total'}`,
      icon: ShoppingBag,
      cardClass:
        'border-indigo-200/80 dark:border-indigo-900/70 bg-gradient-to-br from-white via-white to-indigo-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 hover:border-indigo-400 hover:shadow-md hover:shadow-indigo-500/12',
      iconBg: 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300',
      accentText: 'text-indigo-700 dark:text-indigo-300',
      sparkColor: '#6366F1',
      sparkValues: metrics.orderSeries,
    },
    {
      id: 'pending_12h',
      label: lang === 'bn' ? 'পেন্ডিং অর্ডার' : 'Pending',
      value: String(metrics.pending12hOrders),
      icon: Clock,
      cardClass:
        'border-amber-200/80 dark:border-amber-900/70 bg-gradient-to-br from-white via-white to-amber-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/40 hover:border-amber-400 hover:shadow-md hover:shadow-amber-500/12',
      iconBg: 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300',
      accentText: 'text-amber-700 dark:text-amber-300',
      sparkColor: '#D97706',
      sparkValues: metrics.pendingSeries,
    },
    {
      id: 'fulfillment',
      label: lang === 'bn' ? 'ডেলিভারি / বাতিল' : 'Delivered / Cancelled',
      value: `${metrics.deliveredCount} / ${metrics.cancelledReturnedCount}`,
      icon: CheckCircle2,
      cardClass:
        'border-rose-200/80 dark:border-rose-900/70 bg-gradient-to-br from-white via-white to-rose-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/40 hover:border-rose-400 hover:shadow-md hover:shadow-rose-500/12',
      iconBg: 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300',
      accentText: 'text-rose-700 dark:text-rose-300',
      sparkColor: '#E11D48',
      sparkValues: metrics.failSeries,
    },
    {
      id: 'inventory',
      label: lang === 'bn' ? 'পণ্য ও স্টক' : 'Products',
      value: String(metrics.totalProducts),
      subNote:
        metrics.lowStockCount > 0
          ? lang === 'bn'
            ? `${metrics.lowStockCount} কম`
            : `${metrics.lowStockCount} low`
          : undefined,
      icon: metrics.lowStockCount > 0 ? AlertTriangle : Package,
      cardClass:
        'border-cyan-200/80 dark:border-cyan-900/70 bg-gradient-to-br from-white via-white to-cyan-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-cyan-950/40 hover:border-cyan-400 hover:shadow-md hover:shadow-cyan-500/12',
      iconBg: 'bg-cyan-100 dark:bg-cyan-950/70 text-cyan-700 dark:text-cyan-300',
      accentText: 'text-cyan-700 dark:text-cyan-300',
      sparkColor: '#0891B2',
      sparkValues: metrics.stockSeries,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Super Admin Dismissible Seller Notice Banner */}
      {showSellerNotice && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl px-4 py-3 flex items-start justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                {lang === 'bn' ? 'Vexiso এডমিন নোটিশ' : 'Vexiso Notice'}
              </p>
              <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed break-words">
                {sellerNotice}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismissNotice}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss notice'}
            className="w-7 h-7 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sleek Store Quick-Card with Logo, Live Dot, 1-Click Copy Link & View Store */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs overflow-hidden ${
              (store.logo_url && !logoImgFailed) || brandIsLight
                ? 'border border-slate-200/90 dark:border-slate-700'
                : ''
            }`}
            style={{
              backgroundColor: store.logo_url && !logoImgFailed ? '#FFFFFF' : brandColor,
              color: brandContrastText,
            }}
          >
            {store.logo_url && !logoImgFailed ? (
              <img
                src={store.logo_url}
                alt={store.name}
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Store className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {store.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900" />
                {lang === 'bn' ? 'লাইভ' : 'Live'}
              </span>
              {!vipAccount && onOpenSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                    subSummary.isExpired
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                      : subSummary.isExpiringSoon
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>{subSummary.planName}</span>
                  {subSummary.daysLeft !== null && (
                    <span className="tabular-nums opacity-85">
                      ·{' '}
                      {subSummary.isExpired
                        ? lang === 'bn'
                          ? 'মেয়াদ শেষ'
                          : 'Expired'
                        : lang === 'bn'
                          ? `${subSummary.daysLeft} দিন`
                          : `${subSummary.daysLeft}d left`}
                    </span>
                  )}
                </button>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono">
              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                {subdomainPreview}
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 truncate">{fullStoreUrl}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyStoreLink}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap cursor-pointer flex-1 sm:flex-none ${
              copiedLink
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:shadow-xs'
            }`}
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>
              {copiedLink
                ? lang === 'bn'
                  ? 'কপি হয়েছে!'
                  : 'Copied!'
                : lang === 'bn'
                  ? 'লিংক কপি'
                  : 'Copy Link'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              window.location.href = sellerStorefrontUrl;
            }}
            style={{
              backgroundColor: brandColor,
              color: brandContrastText,
              boxShadow: `0 2px 10px ${hexToRgba(brandColor, 0.28)}`,
              border: brandIsLight
                ? `1px solid ${hexToRgba(brandColor, 0.65)}`
                : '1px solid transparent',
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl hover:brightness-95 active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap cursor-pointer flex-1 sm:flex-none"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'দোকান দেখুন' : 'View Store'}</span>
          </button>
        </div>
      </div>

      {/* Core 3 Business Numbers: Total Sales, Product Cost, Actual Net Profit */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => setActiveReport('revenue')}
          className="text-left border border-emerald-200/90 dark:border-emerald-900/70 bg-gradient-to-br from-white via-white to-emerald-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 hover:border-emerald-400 hover:shadow-md active:scale-[0.97] transition-all duration-150 rounded-2xl p-3.5 sm:p-4 cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {lang === 'bn' ? 'মোট বিক্রি (Total Sales)' : 'Total Sales'}
            </p>
            {loading ? (
              <div className="h-7 w-24 bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse" />
            ) : (
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                {formatTaka(metrics.totalSales, lang)}
              </p>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'মোট বিক্রি করা টাকা' : 'Total sales amount'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveReport('profit')}
          className="text-left border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md active:scale-[0.97] transition-all duration-150 rounded-2xl p-3.5 sm:p-4 cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'প্রোডাক্ট খরচ (Product Cost)' : 'Product Cost'}
            </p>
            {loading ? (
              <div className="h-7 w-24 bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse" />
            ) : (
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                {formatTaka(metrics.totalCost, lang)}
              </p>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'প্রোডাক্টের মোট কেনা খরচ' : 'Total cost of sold items'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveReport('profit')}
          className="text-left border border-violet-200/90 dark:border-violet-900/70 bg-gradient-to-br from-white via-white to-violet-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40 hover:border-violet-400 hover:shadow-md active:scale-[0.97] transition-all duration-150 rounded-2xl p-3.5 sm:p-4 cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-violet-800 dark:text-violet-300">
              {lang === 'bn' ? 'নিট লাভ (সব বাদে)' : 'Net Profit'}
            </p>
            {loading ? (
              <div className="h-7 w-24 bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse" />
            ) : (
              <p
                className={`font-display text-xl sm:text-2xl font-bold tabular-nums truncate ${
                  metrics.actualNetProfit >= 0
                    ? 'text-violet-900 dark:text-violet-200'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatTaka(metrics.actualNetProfit, lang)}
              </p>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'বিক্রি − খরচ − ডিসকাউন্ট'
                : 'Sales − Cost − Discounts'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Operational KPI Cards with Mini-Sparklines */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveReport(card.id)}
              className={`group text-left border rounded-2xl p-3 sm:p-4 shadow-xs hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer flex flex-col justify-between gap-2.5 min-h-[96px] ${card.cardClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                    {card.label}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-600 dark:group-hover:text-slate-300 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </div>

              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  {loading ? (
                    <div className="h-6 w-16 bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse" />
                  ) : (
                    <>
                      <p className="font-display text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums leading-none truncate">
                        {card.value}
                      </p>
                      {card.subNote && (
                        <p className={`text-[10px] sm:text-[11px] font-semibold mt-1 ${card.accentText}`}>
                          {card.subNote}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {!loading && (
                  <MiniSparkline
                    id={card.id}
                    values={card.sparkValues}
                    color={card.sparkColor}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom 2-Column Section: Recent Orders + Clean Icon Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Recent Orders */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {t.dashboard.recentOrders}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              style={{ color: brandAccentText }}
              className="inline-flex items-center gap-1 text-xs font-semibold hover:opacity-80 whitespace-nowrap cursor-pointer"
            >
              <span>{t.dashboard.viewAllOrders}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {t.dashboard.noOrdersYet}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                {t.dashboard.noOrdersHint}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentOrders.map((order) => {
                const statusMeta =
                  ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending_12h;
                const pendingInfo =
                  order.status === 'pending_12h'
                    ? getPending12hRemaining(order.created_at, lang, nowMs)
                    : null;
                return (
                  <div
                    key={order.id}
                    className="px-4 sm:px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate('orders')}
                      className="min-w-0 flex-1 text-left space-y-0.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-sm flex-wrap">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {order.customer_name}
                        </span>
                        <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
                          #{order.order_number || order.id.slice(0, 8)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span className="tabular-nums">{formatDateTime(order.created_at, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {lang === 'bn' ? statusMeta.bn : statusMeta.en}
                        </span>
                        {pendingInfo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-mono font-medium tabular-nums">
                              {pendingInfo.label}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatTaka(order.total_amount, lang)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                          {order.payment_method === 'cod' ? 'COD' : order.payment_method}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Store Setup Shortcuts */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            {t.dashboard.quickActions}
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:border-indigo-300 dark:hover:border-indigo-700 hover:-translate-y-0.5 hover:shadow-md hover:shadow-indigo-500/10 active:translate-y-0 active:scale-[0.96] transition-all duration-150 ease-out text-left space-y-2 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
                <Plus className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'পণ্য যোগ করুন' : 'Add Product'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('coupons')}
              className="p-3 rounded-xl border border-emerald-100 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/30 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300 dark:hover:border-emerald-700 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/10 active:translate-y-0 active:scale-[0.96] transition-all duration-150 ease-out text-left space-y-2 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <Tag className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'প্রোমো কোড' : 'Promo Codes'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="p-3 rounded-xl border border-amber-100 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/30 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:border-amber-300 dark:hover:border-amber-700 hover:-translate-y-0.5 hover:shadow-md hover:shadow-amber-500/10 active:translate-y-0 active:scale-[0.96] transition-all duration-150 ease-out text-left space-y-2 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'পেমেন্ট সেটআপ' : 'Payments'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('design')}
              className="p-3 rounded-xl border border-violet-100 dark:border-violet-900/70 bg-violet-50/40 dark:bg-violet-950/30 hover:bg-violet-50 dark:hover:bg-violet-950/50 hover:border-violet-300 dark:hover:border-violet-700 hover:-translate-y-0.5 hover:shadow-md hover:shadow-violet-500/10 active:translate-y-0 active:scale-[0.96] transition-all duration-150 ease-out text-left space-y-2 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                <Palette className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'দোকান ডিজাইন' : 'Store Design'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('landing_pages')}
              className="col-span-2 p-3 rounded-xl border border-teal-100 dark:border-teal-900/70 bg-teal-50/40 dark:bg-teal-950/30 hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:border-teal-300 dark:hover:border-teal-700 hover:-translate-y-0.5 hover:shadow-md hover:shadow-teal-500/10 active:translate-y-0 active:scale-[0.96] transition-all duration-150 ease-out text-left flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <LayoutTemplate className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    {lang === 'bn' ? 'ল্যান্ডিং পেজ' : 'Landing Page'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {lang === 'bn'
                      ? 'সিঙ্গেল প্রোডাক্ট অফার পেজ তৈরি করুন'
                      : 'Build high-converting offer pages'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Vibrant AreaChart Analytics Modal */}
      {activeReport && (
        <AnalyticsReportModal
          open={Boolean(activeReport)}
          reportType={activeReport}
          lang={lang}
          orders={orders}
          products={products}
          onClose={() => setActiveReport(null)}
          onDeleteOrder={onDeleteOrder}
          onDeleteProduct={onDeleteProduct}
        />
      )}
    </div>
  );
}
