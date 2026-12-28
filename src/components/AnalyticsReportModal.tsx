import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Globe,
  Package,
  ShoppingBag,
  Store,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatDateTime, formatTaka, getCategoryLabel, ORDER_STATUS_META } from '../lib/i18n';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import {
  getOrderChannel,
  KpiReportType,
  Language,
  OrderChannel,
  OrderRecord,
  ProductRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';

interface AnalyticsReportModalProps {
  open: boolean;
  reportType: KpiReportType;
  lang: Language;
  orders: OrderRecord[];
  products: ProductRecord[];
  onClose: () => void;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
}

const REPORT_META: Record<
  KpiReportType,
  {
    en: string;
    bn: string;
    subtitleEn: string;
    subtitleBn: string;
    strokeColor: string;
    secondaryStrokeColor?: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  todays_orders: {
    en: "Today's & Daily Orders",
    bn: 'আজকের ও দৈনিক অর্ডার',
    subtitleEn: 'Orders placed across your selected dates',
    subtitleBn: 'নির্বাচিত তারিখের মোট অর্ডারের হিসাব',
    strokeColor: '#4F46E5',
    icon: ShoppingBag,
  },
  pending_12h: {
    en: 'Pending Orders',
    bn: 'পেন্ডিং অর্ডার',
    subtitleEn: 'Orders waiting for your confirmation',
    subtitleBn: 'কনফার্ম করার জন্য অপেক্ষমাণ অর্ডার',
    strokeColor: '#D97706',
    icon: Clock,
  },
  revenue: {
    en: 'Total Sales & Profit (৳)',
    bn: 'মোট বিক্রি ও লাভের হিসাব (৳)',
    subtitleEn: 'Total sales, product cost, and actual net profit',
    subtitleBn: 'মোট বিক্রি, প্রোডাক্ট খরচ ও সব বাদে নিট লাভ',
    strokeColor: '#059669',
    icon: DollarSign,
  },
  profit: {
    en: 'Net Profit & Product Cost (৳)',
    bn: 'নিট লাভ ও প্রোডাক্ট খরচ (৳)',
    subtitleEn: 'Actual Net Profit = Total Sales − Product Cost − Discounts',
    subtitleBn: 'নিট লাভ = মোট বিক্রি − প্রোডাক্ট খরচ − ডিসকাউন্ট',
    strokeColor: '#7C3AED',
    icon: TrendingUp,
  },
  fulfillment: {
    en: 'Delivered & Cancelled',
    bn: 'ডেলিভারি ও বাতিল',
    subtitleEn: 'Delivered orders vs cancelled or returned',
    subtitleBn: 'সফল ডেলিভারি বনাম বাতিল/রিটার্ন অর্ডার',
    strokeColor: '#10B981',
    secondaryStrokeColor: '#E11D48',
    icon: CheckCircle2,
  },
  inventory: {
    en: 'Products & Stock',
    bn: 'পণ্য ও স্টক',
    subtitleEn: 'Products and remaining stock units',
    subtitleBn: 'দোকানের পণ্য ও অবশিষ্ট স্টকের তালিকা',
    strokeColor: '#0891B2',
    icon: Package,
  },
};

export function estimateOrderSales(order: OrderRecord): number {
  if (order.status === 'cancelled' || order.status === 'returned' || order.status === 'refunded') return 0;
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length > 0) {
    return Math.round(
      items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0)
    );
  }
  if (typeof order.subtotal === 'number' && order.subtotal > 0) {
    return Math.round(order.subtotal);
  }
  return Math.round(
    Math.max(
      0,
      Number(order.total_amount || 0) -
        Number(order.delivery_charge || 0) +
        Number(order.discount_amount || 0)
    )
  );
}

export function estimateOrderDiscount(order: OrderRecord): number {
  if (order.status === 'cancelled' || order.status === 'returned' || order.status === 'refunded') return 0;
  return Math.round(Math.max(0, Number(order.discount_amount || 0)));
}

export function estimateOrderCost(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): number {
  if (order.status === 'cancelled' || order.status === 'returned' || order.status === 'refunded') return 0;
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) {
    return Math.round(estimateOrderSales(order) * 0.75);
  }
  let cost = 0;
  for (const item of items) {
    const matched =
      (item.product_id && productMap.get(item.product_id)) ||
      Array.from(productMap.values()).find(
        (p) => p.title.toLowerCase() === (item.title || '').toLowerCase()
      );
    const qty = Number(item.quantity || 1);
    const sellPrice = Number(item.price || matched?.selling_price || 0);
    const rawCost =
      matched?.buying_price ??
      matched?.cost_price ??
      matched?.purchase_price ??
      matched?.cost;
    if (
      rawCost != null &&
      Number.isFinite(Number(rawCost)) &&
      Number(rawCost) >= 0
    ) {
      cost += Number(rawCost) * qty;
    } else {
      cost += sellPrice * qty * 0.75;
    }
  }
  return Math.round(cost);
}

export function estimateOrderProfit(
  order: OrderRecord,
  productMap: Map<string, ProductRecord>
): number {
  if (order.status === 'cancelled' || order.status === 'returned' || order.status === 'refunded') return 0;
  return Math.round(
    estimateOrderSales(order) - estimateOrderCost(order, productMap) - estimateOrderDiscount(order)
  );
}

function toInputDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, delta: number): Date {
  const copy = new Date(base);
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function computeAutoScaleMax(dataMax: number): number {
  if (!Number.isFinite(dataMax) || dataMax <= 0) return 4;
  if (dataMax <= 4) return 4;
  const padded = dataMax * 1.18;
  const magnitude = Math.pow(10, Math.floor(Math.log10(padded)));
  const normalized = padded / magnitude;
  let nice = 10;
  if (normalized <= 1.2) nice = 1.2;
  else if (normalized <= 1.5) nice = 1.5;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 2.5) nice = 2.5;
  else if (normalized <= 3) nice = 3;
  else if (normalized <= 4) nice = 4;
  else if (normalized <= 5) nice = 5;
  else if (normalized <= 6) nice = 6;
  else if (normalized <= 8) nice = 8;
  return Math.ceil(nice * magnitude);
}

function formatCompactAxisTick(value: number, isCurrency: boolean): string {
  const abs = Math.abs(value);
  let numStr = String(Math.round(value));
  if (abs >= 1_000_000) {
    numStr = `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  } else if (abs >= 1_000) {
    numStr = `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}K`;
  }
  return isCurrency ? `৳${numStr}` : numStr;
}

function formatHourBucket(hour: number, lang: Language): string {
  if (lang === 'bn') {
    if (hour === 0) return '১২ রাত';
    if (hour < 12) return `${hour} সকাল`;
    if (hour === 12) return '১২ দুপুর';
    return `${hour - 12} বিকাল`;
  }
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

function formatShortDate(d: Date, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

function formatMonthLabel(y: number, mZeroBased: number, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    month: 'short',
    year: '2-digit',
  }).format(new Date(y, mZeroBased, 1));
}

export function AnalyticsReportModal({
  open,
  reportType,
  lang,
  orders,
  products,
  onClose,
  onDeleteOrder,
  onDeleteProduct,
}: AnalyticsReportModalProps) {
  const todayStr = useMemo(() => toInputDateString(new Date()), []);
  const sevenDaysAgoStr = useMemo(() => toInputDateString(addDays(new Date(), -6)), []);
  const thirtyDaysAgoStr = useMemo(() => toInputDateString(addDays(new Date(), -29)), []);

  const [fromDate, setFromDate] = useState<string>(() =>
    reportType === 'todays_orders' ? sevenDaysAgoStr : thirtyDaysAgoStr
  );
  const [toDate, setToDate] = useState<string>(todayStr);
  const [channelFilter, setChannelFilter] = useState<'all' | OrderChannel>('all');

  useEffect(() => {
    setChannelFilter('all');
  }, [reportType, open]);

  const [confirmTarget, setConfirmTarget] = useState<{
    kind: 'order' | 'product';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { stepBack } = useBackNav();
  useBackLayer(Boolean(confirmTarget), () => setConfirmTarget(null));

  const meta = REPORT_META[reportType];
  const HeaderIcon = meta.icon;

  // Normalize range even if user picks From > To
  const { startDate, endDate, spanDays } = useMemo(() => {
    const rawStart = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date(`${thirtyDaysAgoStr}T00:00:00`);
    const rawEnd = toDate ? new Date(`${toDate}T23:59:59.999`) : new Date(`${todayStr}T23:59:59.999`);
    const safeStart = Number.isNaN(rawStart.getTime()) ? addDays(new Date(), -29) : rawStart;
    const safeEnd = Number.isNaN(rawEnd.getTime()) ? new Date() : rawEnd;

    let s = safeStart;
    let e = safeEnd;
    if (s > e) {
      s = new Date(`${toInputDateString(safeEnd)}T00:00:00`);
      e = new Date(`${toInputDateString(safeStart)}T23:59:59.999`);
    }
    const diffDays = Math.max(
      1,
      Math.round((new Date(`${toInputDateString(e)}T00:00:00`).getTime() - new Date(`${toInputDateString(s)}T00:00:00`).getTime()) / (24 * 60 * 60 * 1000)) + 1
    );
    return { startDate: s, endDate: e, spanDays: diffDays };
  }, [fromDate, toDate, thirtyDaysAgoStr, todayStr]);

  const activePreset: 'today' | '7d' | '30d' | null =
    fromDate === todayStr && toDate === todayStr
      ? 'today'
      : fromDate === sevenDaysAgoStr && toDate === todayStr
        ? '7d'
        : fromDate === thirtyDaysAgoStr && toDate === todayStr
          ? '30d'
          : null;

  const productMap = useMemo(() => {
    const m = new Map<string, ProductRecord>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const inRange = (iso: string | null | undefined): boolean => {
    if (!iso) return false;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    return d >= startDate && d <= endDate;
  };

  const reportScopedOrders = useMemo(() => {
    return orders.filter((o) => {
      if (!inRange(o.created_at)) return false;
      if (reportType === 'pending_12h') return o.status === 'pending_12h';
      if (reportType === 'fulfillment') {
        return (
          o.status === 'delivered' ||
          o.status === 'cancelled' ||
          o.status === 'returned' ||
          o.status === 'refunded'
        );
      }
      if (reportType === 'revenue' || reportType === 'profit') {
        return o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded';
      }
      return true;
    });
  }, [orders, startDate, endDate, reportType]);

  const channelCounts = useMemo(() => {
    let online = 0;
    let inShop = 0;
    for (const o of reportScopedOrders) {
      if (getOrderChannel(o) === 'in_shop') inShop += 1;
      else online += 1;
    }
    return {
      all: reportScopedOrders.length,
      online,
      inShop,
    };
  }, [reportScopedOrders]);

  const filteredOrders = useMemo(() => {
    if (channelFilter === 'all') return reportScopedOrders;
    return reportScopedOrders.filter((o) => getOrderChannel(o) === channelFilter);
  }, [reportScopedOrders, channelFilter]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => inRange(p.created_at));
  }, [products, startDate, endDate]);

  const granularity: 'hourly' | 'daily' | 'monthly' =
    spanDays <= 1 ? 'hourly' : spanDays <= 62 ? 'daily' : 'monthly';

  // Build YouTube Analytics-style smooth AreaChart time-series data
  const chartData = useMemo(() => {
    type Point = { key: string; label: string; fullLabel: string; primary: number; secondary: number };
    const points: Point[] = [];
    const indexByKey = new Map<string, number>();

    if (granularity === 'hourly') {
      const dayLabel = formatShortDate(startDate, lang);
      for (let h = 0; h < 24; h += 2) {
        const label = formatHourBucket(h, lang);
        const endLabel = formatHourBucket((h + 2) % 24, lang);
        const key = String(h);
        indexByKey.set(key, points.length);
        points.push({
          key,
          label,
          fullLabel: `${dayLabel} · ${label} – ${endLabel}`,
          primary: 0,
          secondary: 0,
        });
      }
    } else if (granularity === 'daily') {
      const cursor = new Date(`${toInputDateString(startDate)}T00:00:00`);
      const last = new Date(`${toInputDateString(endDate)}T00:00:00`);
      while (cursor <= last) {
        const key = toInputDateString(cursor);
        const shortLabel = formatShortDate(cursor, lang);
        indexByKey.set(key, points.length);
        points.push({
          key,
          label: shortLabel,
          fullLabel: `${shortLabel}, ${cursor.getFullYear()}`,
          primary: 0,
          secondary: 0,
        });
        cursor.setDate(cursor.getDate() + 1);
      }
    } else {
      const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
      const last = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
      while (cursor <= last) {
        const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
        const mLabel = formatMonthLabel(cursor.getFullYear(), cursor.getMonth(), lang);
        indexByKey.set(key, points.length);
        points.push({
          key,
          label: mLabel,
          fullLabel: mLabel,
          primary: 0,
          secondary: 0,
        });
        cursor.setMonth(cursor.getMonth() + 1);
      }
    }

    const resolveIdx = (iso: string): number => {
      const d = new Date(iso);
      if (granularity === 'hourly') {
        const hBucket = Math.floor(d.getHours() / 2) * 2;
        return indexByKey.get(String(hBucket)) ?? -1;
      }
      if (granularity === 'daily') {
        return indexByKey.get(toInputDateString(d)) ?? -1;
      }
      return indexByKey.get(`${d.getFullYear()}-${d.getMonth()}`) ?? -1;
    };

    if (reportType === 'inventory') {
      for (const p of filteredProducts) {
        if (!p.created_at) continue;
        const idx = resolveIdx(p.created_at);
        if (idx >= 0) {
          points[idx].primary += Number(p.stock || 0);
        }
      }
      return points;
    }

    if (reportType === 'revenue') {
      for (const o of filteredOrders) {
        const idx = resolveIdx(o.created_at);
        if (idx >= 0) points[idx].primary += estimateOrderSales(o);
      }
      return points.map((pt) => ({
        ...pt,
        primary: Math.round(pt.primary),
        secondary: Math.round(pt.secondary),
      }));
    }

    for (const o of filteredOrders) {
      const idx = resolveIdx(o.created_at);
      if (idx < 0) continue;
      if (reportType === 'profit') {
        points[idx].primary += estimateOrderProfit(o, productMap);
      } else if (reportType === 'fulfillment') {
        if (o.status === 'delivered') points[idx].primary += 1;
        else points[idx].secondary += 1;
      } else {
        points[idx].primary += 1;
      }
    }

    return points.map((pt) => ({
      ...pt,
      primary: Math.round(pt.primary),
      secondary: Math.round(pt.secondary),
    }));
  }, [granularity, startDate, endDate, reportType, filteredOrders, filteredProducts, productMap, lang]);

  const yMax = useMemo(() => {
    const peak = chartData.reduce((m, pt) => Math.max(m, pt.primary, pt.secondary), 0);
    return computeAutoScaleMax(peak);
  }, [chartData]);

  const summaryStats = useMemo(() => {
    if (reportType === 'inventory') {
      const activeList = filteredProducts.length > 0 ? filteredProducts : products;
      const totalStock = activeList.reduce((s, p) => s + Number(p.stock || 0), 0);
      const lowStock = activeList.filter((p) => Number(p.stock || 0) <= 5).length;
      const outStock = activeList.filter((p) => Number(p.stock || 0) === 0).length;
      return [
        { label: lang === 'bn' ? 'মোট পণ্য' : 'Products', value: String(filteredProducts.length) },
        { label: lang === 'bn' ? 'মোট স্টক' : 'Stock Units', value: String(totalStock) },
        { label: lang === 'bn' ? 'কম স্টক (≤৫)' : 'Low Stock (≤5)', value: String(lowStock) },
        { label: lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock', value: String(outStock) },
      ];
    }

    const totalSales = filteredOrders.reduce((s, o) => s + estimateOrderSales(o), 0);
    const totalCost = filteredOrders.reduce(
      (s, o) => s + estimateOrderCost(o, productMap),
      0
    );
    const totalDiscounts = filteredOrders.reduce(
      (s, o) => s + estimateOrderDiscount(o),
      0
    );
    const actualNetProfit = Math.round(totalSales - totalCost - totalDiscounts);

    const delivered = filteredOrders.filter((o) => o.status === 'delivered').length;
    const failed = filteredOrders.filter(
      (o) => o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded'
    ).length;
    const pendingCount = filteredOrders.filter((o) => o.status === 'pending_12h').length;

    if (reportType === 'revenue' || reportType === 'profit') {
      return [
        {
          label: lang === 'bn' ? 'মোট বিক্রি (Total Sales)' : 'Total Sales',
          value: formatTaka(totalSales, lang),
          tone: 'text-emerald-700',
        },
        {
          label: lang === 'bn' ? 'প্রোডাক্ট খরচ (Product Cost)' : 'Product Cost',
          value: formatTaka(totalCost, lang),
          tone: 'text-slate-900',
        },
        {
          label: lang === 'bn' ? 'নিট লাভ (সব বাদে)' : 'Net Profit',
          value: formatTaka(actualNetProfit, lang),
          tone: actualNetProfit >= 0 ? 'text-violet-700' : 'text-rose-700',
        },
        {
          label: lang === 'bn' ? 'ডিসকাউন্ট বাদ' : 'Discounts',
          value: formatTaka(totalDiscounts, lang),
          tone: 'text-slate-700',
        },
      ];
    }

    if (reportType === 'fulfillment') {
      const rate =
        delivered + failed > 0 ? Math.round((delivered / (delivered + failed)) * 100) : 0;
      return [
        { label: lang === 'bn' ? 'ডেলিভারি হয়েছে' : 'Delivered', value: String(delivered) },
        { label: lang === 'bn' ? 'বাতিল / রিটার্ন' : 'Cancelled', value: String(failed) },
        { label: lang === 'bn' ? 'সফল ডেলিভারি হার' : 'Success Rate', value: `${rate}%` },
        { label: lang === 'bn' ? 'মোট অর্ডার' : 'Total Closed', value: String(delivered + failed) },
      ];
    }

    return [
      { label: lang === 'bn' ? 'মোট অর্ডার' : 'Total Orders', value: String(filteredOrders.length) },
      { label: lang === 'bn' ? 'পেন্ডিং অর্ডার' : 'Pending', value: String(pendingCount) },
      { label: lang === 'bn' ? 'মোট বিক্রি' : 'Total Sales', value: formatTaka(totalSales, lang) },
      { label: lang === 'bn' ? 'নিট লাভ (সব বাদে)' : 'Net Profit', value: formatTaka(actualNetProfit, lang) },
    ];
  }, [reportType, filteredOrders, filteredProducts, products, productMap, lang]);

  if (!open) return null;

  const isCurrency = reportType === 'revenue' || reportType === 'profit';
  const gradientId = `vexiso-area-primary-${reportType}`;
  const secondaryGradientId = `vexiso-area-secondary-${reportType}`;

  const rangeHeading = `${formatShortDate(startDate, lang)} – ${formatShortDate(endDate, lang)}`;

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    try {
      if (confirmTarget.kind === 'order') {
        await onDeleteOrder(confirmTarget.id);
      } else {
        await onDeleteProduct(confirmTarget.id);
      }
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex flex-col bg-[#F8FAFC] h-[100dvh] max-h-[100dvh] overflow-hidden dark:bg-slate-950"
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'bn' ? meta.bn : meta.en}
      >
        {/* Pinned Non-Shrinking Modal Header */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 pb-3 pt-[max(0.85rem,env(safe-area-inset-top))] dark:bg-slate-900 dark:border-slate-700">
          <div className="max-w-5xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (!stepBack()) onClose();
                }}
                aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg active:scale-[0.94] transition-all duration-150 ease-out shrink-0 cursor-pointer dark:text-slate-300 dark:hover:text-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: meta.strokeColor }}
              >
                <HeaderIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate dark:text-slate-100">
                  {lang === 'bn' ? meta.bn : meta.en}
                </h2>
                <p className="text-xs text-slate-500 truncate dark:text-slate-400">
                  {lang === 'bn' ? meta.subtitleBn : meta.subtitleEn}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!stepBack()) onClose();
              }}
              aria-label={lang === 'bn' ? 'রিপোর্ট বন্ধ করুন' : 'Close report'}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer shrink-0 dark:hover:text-slate-100 dark:hover:bg-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-12">
          <div className="max-w-5xl mx-auto w-full space-y-4">
            {/* Channel Drill-Down Filter Bar (All | Online | In Shop) for Order KPI Reports */}
            {reportType !== 'inventory' && (
              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 dark:bg-slate-900 dark:border-slate-700">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'অর্ডার চ্যানেল' : 'Order Channel'}
                </p>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 w-full dark:bg-slate-800">
                  {(
                    [
                      {
                        key: 'all' as const,
                        labelEn: 'All',
                        labelBn: 'সব',
                        count: channelCounts.all,
                        icon: null,
                      },
                      {
                        key: 'online' as const,
                        labelEn: 'Online',
                        labelBn: 'অনলাইন',
                        count: channelCounts.online,
                        icon: Globe,
                      },
                      {
                        key: 'in_shop' as const,
                        labelEn: 'In Shop',
                        labelBn: 'দোকানে',
                        count: channelCounts.inShop,
                        icon: Store,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = channelFilter === tab.key;
                    const TabIcon = tab.icon;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setChannelFilter(tab.key)}
                        className={`flex items-center justify-center gap-1 min-w-0 px-1.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer${
                          active
                            ? 'bg-white text-slate-900 shadow-xs font-semibold dark:bg-slate-900 dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {TabIcon && <TabIcon className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">
                          {lang === 'bn' ? tab.labelBn : tab.labelEn}
                        </span>
                        <span
                          className={`shrink-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold font-mono tabular-nums${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-200/90 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Simplified 2-Box Date Range Filter ("From" & "To") + 3 Quick-Select Buttons */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3 dark:bg-slate-900 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{lang === 'bn' ? 'তারিখ নির্বাচন করুন' : 'Date Range'}</span>
                </div>

                {/* 3 Tiny Quick-Select Buttons */}
                <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg dark:bg-slate-800">
                  {(
                    [
                      {
                        key: 'today' as const,
                        en: 'Today',
                        bn: 'আজ',
                        from: todayStr,
                        to: todayStr,
                      },
                      {
                        key: '7d' as const,
                        en: 'Last 7 Days',
                        bn: '৭ দিন',
                        from: sevenDaysAgoStr,
                        to: todayStr,
                      },
                      {
                        key: '30d' as const,
                        en: 'Last 30 Days',
                        bn: '৩০ দিন',
                        from: thirtyDaysAgoStr,
                        to: todayStr,
                      },
                    ]
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => {
                        setFromDate(chip.from);
                        setToDate(chip.to);
                      }}
                      className={`min-h-[30px] px-2.5 py-1 text-[11px] font-semibold rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap cursor-pointer${
                        activePreset === chip.key
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {lang === 'bn' ? chip.bn : chip.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean 2-Box From & To Inputs */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="analytics-from-date" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'শুরু (From)' : 'From'}
                  </label>
                  <input
                    id="analytics-from-date"
                    type="date"
                    value={fromDate}
                    max={toDate || todayStr}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium bg-white text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 cursor-pointer dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="analytics-to-date" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'শেষ (To)' : 'To'}
                  </label>
                  <input
                    id="analytics-to-date"
                    type="date"
                    value={toDate}
                    min={fromDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium bg-white text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 cursor-pointer dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>

            {/* Clean Numerical Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {summaryStats.map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white border border-slate-200 rounded-xl px-3.5 py-3 space-y-0.5 dark:bg-slate-900 dark:border-slate-700"
                >
                  <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p
                    className={`font-display text-lg sm:text-2xl font-bold tabular-nums${
                      'tone' in stat && stat.tone ? stat.tone : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* YouTube Analytics-Style Smooth Auto-Scaling AreaChart */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 dark:bg-slate-900 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">{rangeHeading}</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? 'যেকোনো পয়েন্টে ট্যাপ বা হোভার করে বিস্তারিত দেখুন'
                      : 'Tap or hover along the curve for exact figures'}
                  </p>
                </div>

                {reportType === 'fulfillment' && (
                  <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      {lang === 'bn' ? 'ডেলিভারি' : 'Delivered'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                      {lang === 'bn' ? 'বাতিল/রিটার্ন' : 'Cancelled/Returned'}
                    </span>
                  </div>
                )}
              </div>

              <div className="h-60 sm:h-68 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 12, right: 14, left: 0, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={meta.strokeColor} stopOpacity={0.38} />
                        <stop offset="65%" stopColor={meta.strokeColor} stopOpacity={0.12} />
                        <stop offset="100%" stopColor={meta.strokeColor} stopOpacity={0.01} />
                      </linearGradient>
                      <filter id={`glow-${reportType}`} x="-10%" y="-20%" width="120%" height="140%">
                        <feDropShadow
                          dx="0"
                          dy="3"
                          stdDeviation="3"
                          floodColor={meta.strokeColor}
                          floodOpacity="0.32"
                        />
                      </filter>
                      {reportType === 'fulfillment' && (
                        <linearGradient id={secondaryGradientId} x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={meta.secondaryStrokeColor || '#E11D48'}
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="100%"
                            stopColor={meta.secondaryStrokeColor || '#E11D48'}
                            stopOpacity={0.01}
                          />
                        </linearGradient>
                      )}
                    </defs>

                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                      interval="preserveStartEnd"
                      minTickGap={22}
                    />
                    <YAxis
                      domain={[0, yMax]}
                      width={56}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                      tickFormatter={(val) => formatCompactAxisTick(Number(val), isCurrency)}
                    />
                    <Tooltip
                      cursor={{ stroke: meta.strokeColor, strokeWidth: 1.5, strokeDasharray: '4 4' }}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        padding: '10px 14px',
                        color: '#0F172A',
                        fontSize: '12px',
                        boxShadow: '0 12px 30px rgba(15,23,42,0.12)',
                      }}
                      labelStyle={{
                        color: '#64748B',
                        fontWeight: 600,
                        marginBottom: '4px',
                      }}
                      itemStyle={{ color: '#0F172A', fontWeight: 700 }}
                      labelFormatter={(_label, payload) => {
                        const first = payload?.[0]?.payload as { fullLabel?: string } | undefined;
                        return first?.fullLabel || String(_label);
                      }}
                      formatter={(val: unknown) => {
                        const num = Number(val ?? 0);
                        return isCurrency ? formatTaka(num, lang) : num;
                      }}
                    />

                    <Area
                      type="monotone"
                      dataKey="primary"
                      name={
                        reportType === 'fulfillment'
                          ? lang === 'bn'
                            ? 'ডেলিভারি'
                            : 'Delivered'
                          : reportType === 'inventory'
                            ? lang === 'bn'
                              ? 'স্টক ইউনিট'
                              : 'Stock Units'
                            : lang === 'bn'
                              ? meta.bn
                              : meta.en
                      }
                      stroke={meta.strokeColor}
                      strokeWidth={3}
                      filter={`url(#glow-${reportType})`}
                      fillOpacity={1}
                      fill={`url(#${gradientId})`}
                      activeDot={{ r: 6, strokeWidth: 2.5, stroke: '#FFFFFF', fill: meta.strokeColor }}
                    />

                    {reportType === 'fulfillment' && (
                      <Area
                        type="monotone"
                        dataKey="secondary"
                        name={lang === 'bn' ? 'বাতিল / রিটার্ন' : 'Cancelled / Returned'}
                        stroke={meta.secondaryStrokeColor || '#E11D48'}
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill={`url(#${secondaryGradientId})`}
                        activeDot={{ r: 5.5, strokeWidth: 2, stroke: '#FFFFFF', fill: '#E11D48' }}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Itemized Records with Timestamps & Safe Delete */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between dark:border-slate-800">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {reportType === 'inventory'
                    ? lang === 'bn'
                      ? 'এই সময়ের পণ্য তালিকা'
                      : 'Products in Date Range'
                    : lang === 'bn'
                      ? 'বিস্তারিত অর্ডার তালিকা'
                      : 'Orders in Date Range'}
                </h3>
                <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {reportType === 'inventory' ? filteredProducts.length : filteredOrders.length}{' '}
                  {lang === 'bn' ? 'টি রেকর্ড' : 'records'}
                </span>
              </div>

              {reportType === 'inventory' ? (
                filteredProducts.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? 'এই তারিখের মধ্যে কোনো পণ্য যোগ করা হয়নি'
                      : 'No products added in this date range'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredProducts.map((p) => {
                      const isLow = Number(p.stock || 0) <= 5;
                      return (
                        <div
                          key={p.id}
                          className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900 truncate dark:text-slate-100">
                                {p.title}
                              </span>
                              {isLow && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                  <AlertTriangle className="w-3 h-3" />
                                  {lang === 'bn' ? 'কম স্টক' : 'Low Stock'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                              {getCategoryLabel(p.category, lang)} ·{' '}
                              {formatDateTime(p.created_at, lang)}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                                {formatTaka(p.selling_price, lang)}
                              </p>
                              <p
                                className={`text-xs font-mono tabular-nums${
                                  isLow ? 'text-rose-600 font-semibold' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {p.stock} {lang === 'bn' ? 'পিস' : 'units'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({ kind: 'product', id: p.id, label: p.title })
                              }
                              aria-label={`Delete ${p.title}`}
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : filteredOrders.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'এই তারিখের মধ্যে কোনো অর্ডার পাওয়া যায়নি'
                    : 'No orders found in this date range'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredOrders.map((o) => {
                    const st = ORDER_STATUS_META[o.status] ?? ORDER_STATUS_META.pending_12h;
                    const estProfit = estimateOrderProfit(o, productMap);
                    return (
                      <div
                        key={o.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              #{o.order_number || o.id.slice(0, 8)}
                            </span>
                            <span className="font-medium text-slate-800 truncate dark:text-slate-200">
                              {o.customer_name}
                            </span>
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                              · {lang === 'bn' ? st.bn : st.en}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {formatDateTime(o.created_at, lang)} ·{' '}
                            {getOrderChannel(o) === 'in_shop'
                              ? lang === 'bn'
                                ? 'দোকানে'
                                : 'In Shop'
                              : lang === 'bn'
                                ? 'অনলাইন'
                                : 'Online'}{' '}
                            · {o.payment_method === 'cod' ? 'COD' : o.payment_method}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                              {formatTaka(o.total_amount, lang)}
                            </p>
                            {reportType === 'profit' && (
                              <p className="text-[11px] font-mono text-indigo-700 tabular-nums">
                                +{formatTaka(estProfit, lang)} {lang === 'bn' ? 'লাভ' : 'profit'}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTarget({
                                kind: 'order',
                                id: o.id,
                                label: `#${o.order_number || o.id.slice(0, 8)} (${o.customer_name})`,
                              })
                            }
                            aria-label={`Delete order ${o.id}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.kind === 'order'
            ? lang === 'bn'
              ? 'অর্ডার মুছে ফেলবেন?'
              : 'Delete Order?'
            : lang === 'bn'
              ? 'পণ্য মুছে ফেলবেন?'
              : 'Delete Product?'
        }
        message={
          lang === 'bn'
            ? `আপনি কি নিশ্চিতভাবে "${confirmTarget?.label}" স্থায়ীভাবে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete "${confirmTarget?.label}"?`
        }
        confirmLabel={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Permanently'}
        cancelLabel={lang === 'bn' ? 'বাতিল' : 'Cancel'}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </>
  );
}
