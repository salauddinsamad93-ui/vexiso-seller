import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Globe,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Trash2,
  Truck,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import {
  COPY,
  formatDateTime,
  formatTaka,
  getPending12hRemaining,
  ORDER_STATUS_META,
} from '../lib/i18n';
import { formatStoreSubdomain } from '../lib/storeUrl';
import {
  deleteStoreOrder,
  deleteStoreReturnRequest,
  formatSupabaseError,
  insertCustomerStoreNotification,
  saveSellerReviewReply,
  updateOrderStatus,
  updateReturnRequestStatus,
} from '../lib/supabase';
import {
  CourierProviderId,
  getOrderChannel,
  getPrimaryProductImage,
  getProductImages,
  Language,
  normalizeCourierConfig,
  OrderChannel,
  OrderItem,
  OrderRecord,
  OrderStatus,
  ProductRecord,
  ReturnRequestRecord,
  ReturnRequestStatus,
  ReviewRecord,
  StoreRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';
import { CreateManualOrderScreen, PosReceiptModal } from './CreateManualOrderScreen';
import { ResilientProductImage } from './ResilientProductImage';
import {
  RETURN_STATUS_META,
  RETURN_TYPE_META,
  ReturnReviewActionPayload,
  ReturnReviewSheet,
} from './ReturnReviewSheet';
import { WhiteSelectSheet } from './WhiteSelectSheet';

interface OrdersViewProps {
  storeId: string;
  store?: StoreRecord;
  lang: Language;
  orders: OrderRecord[];
  products?: ProductRecord[];
  reviews?: ReviewRecord[];
  returnRequests?: ReturnRequestRecord[];
  returnRequestsTableMissing?: boolean;
  loading: boolean;
  onOrdersChange: (next: OrderRecord[]) => void;
  onProductsChange?: (next: ProductRecord[]) => void;
  onManualOrderCreated?: (order: OrderRecord) => void;
  onReviewsChange?: (next: ReviewRecord[]) => void;
  onReturnRequestsChange?: (next: ReturnRequestRecord[]) => void;
  onErrorToast?: (title: string, message: string) => void;
}

const COURIER_LABELS: Record<CourierProviderId, { en: string; bn: string }> = {
  steadfast: { en: 'Steadfast Courier', bn: 'Steadfast কুরিয়ার' },
  pathao: { en: 'Pathao Courier', bn: 'Pathao কুরিয়ার' },
  redx: { en: 'RedX', bn: 'RedX কুরিয়ার' },
  paperfly: { en: 'Paperfly', bn: 'Paperfly কুরিয়ার' },
  ecourier: { en: 'eCourier', bn: 'eCourier কুরিয়ার' },
};

type DateFilterKey = 'all' | 'today' | '7d' | '30d';

type StatusFilterKey = 'all' | OrderStatus;

const ALL_STATUSES: OrderStatus[] = [
  'pending_12h',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'return_requested',
  'cancelled',
  'returned',
  'refunded',
];

const STATUS_FILTER_BAR_ITEMS: OrderStatus[] = [
  'pending_12h',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
];

const STATUS_DOT_CLASS: Record<OrderStatus, string> = {
  pending_12h: 'bg-amber-500',
  confirmed: 'bg-blue-500',
  packed: 'bg-indigo-500',
  shipped: 'bg-purple-500',
  delivered: 'bg-emerald-500',
  return_requested: 'bg-amber-500',
  cancelled: 'bg-rose-500',
  returned: 'bg-slate-500',
  refunded: 'bg-teal-600',
};

type ReturnSubFilterKey =
  | 'all'
  | 'pending'
  | 'need_info'
  | 'approved'
  | 'returned'
  | 'refunded'
  | 'rejected';

const RETURN_SUB_FILTERS: Array<{
  key: ReturnSubFilterKey;
  en: string;
  bn: string;
}> = [
  { key: 'all', en: 'All', bn: 'সব' },
  { key: 'pending', en: 'Pending / Req', bn: 'অপেক্ষমাণ' },
  { key: 'need_info', en: 'Need Info', bn: 'তথ্য প্রয়োজন' },
  { key: 'approved', en: 'Approved', bn: 'অনুমোদিত' },
  { key: 'returned', en: 'Returned', bn: 'রিটার্ন হয়েছে' },
  { key: 'refunded', en: 'Refunded', bn: 'রিফান্ড সম্পন্ন' },
  { key: 'rejected', en: 'Not Eligible', bn: 'প্রযোজ্য নয়' },
];

function normalizeOrderLookupCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase();
}

function buildOrderNotificationContent(
  order: OrderRecord,
  nextStatus: OrderStatus,
  storeName?: string
): { title: string; message: string } {
  const orderCode = `#${order.order_number || order.order_code || order.id.slice(0, 8)}`;
  const shop = storeName || 'Store';
  switch (nextStatus) {
    case 'confirmed':
      return {
        title: `অর্ডার কনফার্ম হয়েছে / Order Confirmed (${orderCode})`,
        message: `${shop} আপনার অর্ডার ${orderCode} কনফার্ম করেছে। Your order ${orderCode} has been confirmed by ${shop}.`,
      };
    case 'packed':
      return {
        title: `অর্ডার প্যাক করা হয়েছে / Order Packed (${orderCode})`,
        message: `${shop}-এ আপনার অর্ডার ${orderCode} প্যাকিং সম্পন্ন হয়েছে। Your order ${orderCode} is packed and ready for dispatch.`,
      };
    case 'shipped':
      return {
        title: `অর্ডার পাঠানো হয়েছে / Order Shipped (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode} কুরিয়ারে পাঠানো হয়েছে। Your order ${orderCode} has been shipped.`,
      };
    case 'delivered':
      return {
        title: `অর্ডার ডেলিভারি সম্পন্ন / Order Delivered (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode} সফলভাবে ডেলিভারি হয়েছে। Your order ${orderCode} has been delivered. Thank you for shopping with ${shop}!`,
      };
    case 'return_requested':
      return {
        title: `রিটার্ন / রিফান্ড আবেদন / Return Requested (${orderCode})`,
        message: `${shop} আপনার অর্ডার ${orderCode}-এর রিটার্ন/রিফান্ড আবেদনটি যাচাই করছে। ${shop} is reviewing your return request for ${orderCode}.`,
      };
    case 'cancelled':
      return {
        title: `অর্ডার বাতিল হয়েছে / Order Cancelled (${orderCode})`,
        message: `দুঃখিত, আপনার অর্ডার ${orderCode} বাতিল করা হয়েছে। Sorry, your order ${orderCode} has been cancelled.`,
      };
    case 'returned':
      return {
        title: `অর্ডার রিটার্ন আপডেট / Order Returned (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode} রিটার্ন হিসেবে মার্ক করা হয়েছে। Your order ${orderCode} has been marked as returned.`,
      };
    case 'refunded':
      return {
        title: `রিফান্ড সম্পন্ন / Order Refunded (${orderCode})`,
        message: `${shop} আপনার অর্ডার ${orderCode}-এর রিফান্ড সম্পন্ন করেছে। ${shop} has completed the refund for ${orderCode}.`,
      };
    default:
      return {
        title: `অর্ডার স্ট্যাটাস আপডেট / Order Updated (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode}-এর স্ট্যাটাস আপডেট হয়েছে। Your order ${orderCode} status has been updated.`,
      };
  }
}

export function OrdersView({
  storeId,
  store,
  lang,
  orders,
  products = [],
  reviews = [],
  returnRequests = [],
  returnRequestsTableMissing = false,
  loading,
  onOrdersChange,
  onProductsChange,
  onManualOrderCreated,
  onReviewsChange,
  onReturnRequestsChange,
  onErrorToast,
}: OrdersViewProps) {
  const t = COPY[lang];
  const { stepBack } = useBackNav();

  const dynamicStoreName =
    (store?.name || formatStoreSubdomain(store?.subdomain, '') || 'Store').trim();
  const returnPolicyEnabled = Boolean(store?.return_policy_enabled);
  const brandColor = store?.primary_color || '#0F766E';
  const brandText = getContrastTextColor(brandColor);
  const brandBorderStyle = { borderColor: hexToRgba(brandColor, 0.38) };
  const brandTintBg = hexToRgba(brandColor, 0.08);

  const [sectionTab, setSectionTab] = useState<'orders' | 'returns'>('orders');
  const [channelFilter, setChannelFilter] = useState<'all' | OrderChannel>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [returnSubFilter, setReturnSubFilter] = useState<ReturnSubFilterKey>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterKey>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [expandedReviewsOrderId, setExpandedReviewsOrderId] = useState<string | null>(null);
  const [longPressedOrderId, setLongPressedOrderId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<OrderRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteReturnTarget, setDeleteReturnTarget] = useState<ReturnRequestRecord | null>(null);
  const [deletingReturn, setDeletingReturn] = useState(false);

  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [posReceiptOrder, setPosReceiptOrder] = useState<OrderRecord | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);
  const [invoiceLogoFailed, setInvoiceLogoFailed] = useState(false);

  // Send to Courier Modal state
  const [courierOrder, setCourierOrder] = useState<OrderRecord | null>(null);
  const [selectedCourierId, setSelectedCourierId] = useState<CourierProviderId>('steadfast');
  const [courierNote, setCourierNote] = useState('');
  const [courierSending, setCourierSending] = useState(false);

  // Return & Refund Review Sheet state
  const [reviewSheetTarget, setReviewSheetTarget] = useState<{
    request: ReturnRequestRecord | null;
    order: OrderRecord | null;
  } | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Full-Screen Manual / POS Create Order builder state
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    setInvoiceLogoFailed(false);
  }, [store?.logo_url, invoiceOrder?.id]);

  // Inline reply state inside Delivered Order -> Product Reviews
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);

  // Long-press pointer tracking (~600ms)
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!returnPolicyEnabled) {
      if (sectionTab === 'returns') setSectionTab('orders');
      if (
        statusFilter === 'returned' ||
        statusFilter === 'refunded' ||
        statusFilter === 'return_requested'
      ) {
        setStatusFilter('all');
      }
    }
  }, [returnPolicyEnabled, sectionTab, statusFilter]);

  // Step-by-step Back Navigation layers
  useBackLayer(
    sectionTab === 'orders' && channelFilter !== 'all',
    () => setChannelFilter('all'),
    { orderChannel: channelFilter }
  );
  useBackLayer(
    sectionTab === 'returns',
    () => setSectionTab('orders'),
    { returnViewOpen: true }
  );
  useBackLayer(
    Boolean(expandedOrderId),
    () => {
      setExpandedOrderId(null);
      setExpandedReviewsOrderId(null);
    },
    { selectedOrderId: expandedOrderId }
  );
  useBackLayer(Boolean(expandedReviewsOrderId), () => setExpandedReviewsOrderId(null), {
    modalKey: 'order-reviews',
  });
  useBackLayer(Boolean(longPressedOrderId), () => setLongPressedOrderId(null), {
    modalKey: 'order-quick-actions',
  });
  useBackLayer(Boolean(invoiceOrder), () => setInvoiceOrder(null), {
    modalKey: 'order-invoice',
  });
  useBackLayer(Boolean(posReceiptOrder), () => setPosReceiptOrder(null), {
    modalKey: 'pos-receipt',
  });
  useBackLayer(Boolean(courierOrder), () => setCourierOrder(null), {
    modalKey: 'courier-dispatch',
  });
  useBackLayer(Boolean(lightboxPhoto), () => setLightboxPhoto(null), {
    modalKey: 'photo-zoom',
  });
  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null), {
    modalKey: 'delete-order',
  });
  useBackLayer(Boolean(deleteReturnTarget), () => setDeleteReturnTarget(null), {
    modalKey: 'delete-return',
  });

  const courierConfig = useMemo(
    () => normalizeCourierConfig(store?.courier_config ?? store?.payment_config?.courier_config),
    [store?.courier_config, store?.payment_config?.courier_config]
  );

  const activeCouriers = useMemo(() => {
    const ids: CourierProviderId[] = ['steadfast', 'pathao', 'redx', 'paperfly', 'ecourier'];
    return ids
      .filter((id) => courierConfig[id].enabled && courierConfig[id].api_key.trim().length > 0)
      .map((id) => ({
        id,
        label: lang === 'bn' ? COURIER_LABELS[id].bn : COURIER_LABELS[id].en,
        labelEn: COURIER_LABELS[id].en,
      }));
  }, [courierConfig, lang]);

  const returnLookupMaps = useMemo(() => {
    const byOrderId = new Map<string, ReturnRequestRecord>();
    const byOrderNumber = new Map<string, ReturnRequestRecord>();
    for (const r of returnRequests) {
      if (r.order_id && !byOrderId.has(r.order_id)) {
        byOrderId.set(r.order_id, r);
      }
      const code = normalizeOrderLookupCode(r.order_number);
      if (code && !byOrderNumber.has(code)) {
        byOrderNumber.set(code, r);
      }
    }
    return { byOrderId, byOrderNumber };
  }, [returnRequests]);

  const getLinkedReturnRequest = (order: OrderRecord): ReturnRequestRecord | null => {
    const byId = returnLookupMaps.byOrderId.get(order.id);
    if (byId) return byId;
    const code1 = normalizeOrderLookupCode(order.order_number);
    if (code1) {
      const match1 = returnLookupMaps.byOrderNumber.get(code1);
      if (match1) return match1;
    }
    const code2 = normalizeOrderLookupCode(order.order_code);
    if (code2) {
      const match2 = returnLookupMaps.byOrderNumber.get(code2);
      if (match2) return match2;
    }
    return null;
  };

  const getActiveReturnBadgeInfo = (
    order: OrderRecord,
    linkedReq: ReturnRequestRecord | null
  ): { en: string; bn: string } | null => {
    if (order.status === 'returned' || order.status === 'refunded') return null;
    if (linkedReq) {
      if (linkedReq.status === 'need_info') {
        return { en: 'Need Info', bn: 'তথ্য প্রয়োজন' };
      }
      if (linkedReq.status === 'approved') {
        return { en: 'Approved', bn: 'অনুমোদিত' };
      }
      if (linkedReq.status === 'pending') {
        return linkedReq.request_type === 'refund'
          ? { en: 'Refund Req', bn: 'রিফান্ড আবেদন' }
          : { en: 'Return Req', bn: 'রিটার্ন আবেদন' };
      }
      return null;
    }
    if (order.status === 'return_requested') {
      return { en: 'Return Req', bn: 'রিটার্ন আবেদন' };
    }
    return null;
  };

  const getLinkedOrderForReturn = (req: ReturnRequestRecord): OrderRecord | null => {
    if (req.order_id) {
      const byId = orders.find((o) => o.id === req.order_id);
      if (byId) return byId;
    }
    const reqCode = normalizeOrderLookupCode(req.order_number);
    if (reqCode) {
      return (
        orders.find(
          (o) =>
            normalizeOrderLookupCode(o.order_number) === reqCode ||
            normalizeOrderLookupCode(o.order_code) === reqCode
        ) || null
      );
    }
    return null;
  };

  // Consolidated Return & Refund cases (all return_requests + standalone return_requested/returned/refunded orders without a row)
  const consolidatedReturnCases = useMemo(() => {
    const cases: Array<{
      key: string;
      req: ReturnRequestRecord | null;
      order: OrderRecord | null;
      createdAt: string;
    }> = [];

    for (const req of returnRequests) {
      cases.push({
        key: `req-${req.id}`,
        req,
        order: getLinkedOrderForReturn(req),
        createdAt: req.created_at,
      });
    }

    for (const ord of orders) {
      if (
        ord.status === 'return_requested' ||
        ord.status === 'returned' ||
        ord.status === 'refunded'
      ) {
        const linked = getLinkedReturnRequest(ord);
        if (!linked) {
          cases.push({
            key: `ord-${ord.id}`,
            req: null,
            order: ord,
            createdAt: ord.created_at,
          });
        }
      }
    }

    cases.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return cases;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnRequests, orders, returnLookupMaps]);

  const matchesReturnSubFilter = (
    c: { req: ReturnRequestRecord | null; order: OrderRecord | null },
    sub: ReturnSubFilterKey
  ): boolean => {
    if (sub === 'all') return true;
    if (sub === 'pending') {
      return c.req?.status === 'pending' || (!c.req && c.order?.status === 'return_requested');
    }
    if (sub === 'need_info') return c.req?.status === 'need_info';
    if (sub === 'approved') return c.req?.status === 'approved';
    if (sub === 'returned') return c.order?.status === 'returned';
    if (sub === 'refunded') return c.req?.status === 'refunded' || c.order?.status === 'refunded';
    if (sub === 'rejected') return c.req?.status === 'rejected';
    return false;
  };

  const pendingReturnCount = useMemo(
    () =>
      consolidatedReturnCases.filter(
        (c) =>
          c.req?.status === 'pending' ||
          c.req?.status === 'need_info' ||
          (!c.req && c.order?.status === 'return_requested')
      ).length,
    [consolidatedReturnCases]
  );

  const returnCountsByStatus = useMemo(() => {
    const counts: Record<ReturnSubFilterKey, number> = {
      all: consolidatedReturnCases.length,
      pending: 0,
      need_info: 0,
      approved: 0,
      returned: 0,
      refunded: 0,
      rejected: 0,
    };
    for (const c of consolidatedReturnCases) {
      if (matchesReturnSubFilter(c, 'pending')) counts.pending += 1;
      if (matchesReturnSubFilter(c, 'need_info')) counts.need_info += 1;
      if (matchesReturnSubFilter(c, 'approved')) counts.approved += 1;
      if (matchesReturnSubFilter(c, 'returned')) counts.returned += 1;
      if (matchesReturnSubFilter(c, 'refunded')) counts.refunded += 1;
      if (matchesReturnSubFilter(c, 'rejected')) counts.rejected += 1;
    }
    return counts;
  }, [consolidatedReturnCases]);

  const filteredReturnCases = useMemo(() => {
    if (returnSubFilter === 'all') return consolidatedReturnCases;
    return consolidatedReturnCases.filter((c) => matchesReturnSubFilter(c, returnSubFilter));
  }, [consolidatedReturnCases, returnSubFilter]);

  const hasCustomDateRange = Boolean(startDate || endDate);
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

  const productById = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const productByTitle = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) {
      const key = p.title.trim().toLowerCase();
      if (key && !map.has(key)) map.set(key, p);
    }
    return map;
  }, [products]);

  const resolveProductForItem = (item: OrderItem, strictIdOnly = false): ProductRecord | undefined => {
    if (item.product_id) {
      const byId = productById.get(item.product_id);
      if (byId) return byId;
    }
    if (strictIdOnly) return undefined;
    const cleanTitle = (item.title || '').trim().toLowerCase();
    if (cleanTitle) return productByTitle.get(cleanTitle);
    return undefined;
  };

  const resolveItemThumbnail = (item: OrderItem, order?: OrderRecord): string | undefined => {
    const isLandingOrder = Boolean(
      order?.landing_page_id ||
        order?.landing_package_qty ||
        order?.landing_page_hero_image ||
        item.landing_package_qty ||
        item.hero_image
    );
    const prod = resolveProductForItem(item, isLandingOrder);
    return (
      item.image_url ||
      item.thumbnail_url ||
      item.image ||
      item.hero_image ||
      (isLandingOrder ? order?.landing_page_hero_image : undefined) ||
      getPrimaryProductImage(prod) ||
      undefined
    );
  };

  const statusSelectOptions = useMemo(
    () =>
      ALL_STATUSES.filter((st) =>
        returnPolicyEnabled
          ? true
          : st !== 'returned' && st !== 'refunded' && st !== 'return_requested'
      ).map((st) => ({
        value: st,
        label: lang === 'bn' ? ORDER_STATUS_META[st].bn : ORDER_STATUS_META[st].en,
        dotClass: STATUS_DOT_CLASS[st],
      })),
    [lang, returnPolicyEnabled]
  );

  const dateCutoff = useMemo(() => {
    const now = new Date();
    if (dateFilter === 'today') {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    if (dateFilter === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    if (dateFilter === '30d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    return null;
  }, [dateFilter]);

  const channelCounts = useMemo(() => {
    let online = 0;
    let inShop = 0;
    for (const o of orders) {
      if (getOrderChannel(o) === 'in_shop') inShop += 1;
      else online += 1;
    }
    return { all: orders.length, online, inShop };
  }, [orders]);

  const channelFilteredOrders = useMemo(() => {
    if (channelFilter === 'all') return orders;
    return orders.filter((o) => getOrderChannel(o) === channelFilter);
  }, [orders, channelFilter]);

  const dateFilteredOrders = useMemo(() => {
    if (hasCustomDateRange) {
      let sBound = startDate ? new Date(`${startDate}T00:00:00`) : null;
      let eBound = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
      if (sBound && eBound && sBound > eBound) {
        sBound = new Date(`${endDate}T00:00:00`);
        eBound = new Date(`${startDate}T23:59:59.999`);
      }
      return channelFilteredOrders.filter((o) => {
        const dt = new Date(o.created_at);
        if (Number.isNaN(dt.getTime())) return false;
        if (sBound && dt < sBound) return false;
        if (eBound && dt > eBound) return false;
        return true;
      });
    }
    if (!dateCutoff) return channelFilteredOrders;
    return channelFilteredOrders.filter((o) => new Date(o.created_at) >= dateCutoff);
  }, [channelFilteredOrders, hasCustomDateRange, startDate, endDate, dateCutoff]);

  const countsByStatus = useMemo(() => {
    const map: Record<string, number> = {
      all: dateFilteredOrders.length,
    };
    for (const s of ALL_STATUSES) map[s] = 0;
    for (const o of dateFilteredOrders) {
      map[o.status] = (map[o.status] || 0) + 1;
    }
    return map;
  }, [dateFilteredOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateFilteredOrders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        order.customer_name,
        order.customer_phone,
        order.order_number,
        order.order_code,
        order.id,
        order.trx_id,
        order.sender_phone,
        order.division,
        order.district,
        order.upazila,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [dateFilteredOrders, statusFilter, search]);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const handleRowPointerDown = (orderId: string, e: React.PointerEvent) => {
    // Only primary mouse/touch pointer
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearLongPressTimer();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      suppressNextClickIdRef.current = orderId;
      setLongPressedOrderId(orderId);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(18);
        } catch {
          // ignore vibration unsupported
        }
      }
    }, 600);
  };

  const handleRowPointerMove = (e: React.PointerEvent) => {
    if (!pressOriginRef.current || longPressTimerRef.current === null) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPressTimer();
    }
  };

  const handleRowToggle = (orderId: string) => {
    if (suppressNextClickIdRef.current === orderId) {
      suppressNextClickIdRef.current = null;
      return;
    }
    if (longPressedOrderId === orderId) {
      setLongPressedOrderId(null);
      return;
    }
    setExpandedOrderId((curr) => {
      if (curr === orderId) {
        setExpandedReviewsOrderId(null);
        return null;
      }
      setExpandedReviewsOrderId(null);
      return orderId;
    });
  };

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setErrorMsg(null);
    setUpdatingId(orderId);
    try {
      const updated = await updateOrderStatus(storeId, orderId, nextStatus);
      onOrdersChange(orders.map((o) => (o.id === orderId ? updated : o)));

      const notif = buildOrderNotificationContent(updated, nextStatus, store?.name);
      void insertCustomerStoreNotification({
        store_id: storeId,
        customer_phone: updated.customer_phone || updated.sender_phone || null,
        customer_name: updated.customer_name,
        order_id: updated.id,
        title: notif.title,
        message: notif.message,
        type: 'order',
        source: 'auto_order',
      });
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'অর্ডার স্ট্যাটাস আপডেট ব্যর্থ হয়েছে' : 'Order Status Update Failed',
        msg
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await deleteStoreOrder(storeId, deleteTarget.id, deleteTarget);
      onOrdersChange(orders.filter((o) => o.id !== deleteTarget.id));
      if (res.deletedReturnRequestIds.length > 0 && onReturnRequestsChange) {
        const removedSet = new Set(res.deletedReturnRequestIds);
        onReturnRequestsChange(returnRequests.filter((r) => !removedSet.has(r.id)));
      }
      if (expandedOrderId === deleteTarget.id) setExpandedOrderId(null);
      if (longPressedOrderId === deleteTarget.id) setLongPressedOrderId(null);
      setDeleteTarget(null);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'অর্ডার মুছে ফেলা যায়নি' : 'Could Not Delete Order',
        msg
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteReturnRequest = async () => {
    if (!deleteReturnTarget) return;
    setDeletingReturn(true);
    setErrorMsg(null);
    try {
      await deleteStoreReturnRequest(storeId, deleteReturnTarget);
      onReturnRequestsChange?.(
        returnRequests.filter((r) => r.id !== deleteReturnTarget.id)
      );
      setDeleteReturnTarget(null);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'রিটার্ন অনুরোধ মুছে ফেলা যায়নি' : 'Could Not Delete Return Request',
        msg
      );
    } finally {
      setDeletingReturn(false);
    }
  };

  const handleSaveInlineReviewReply = async (review: ReviewRecord) => {
    if (!replyDraft.trim() || savingReplyId) return;
    setSavingReplyId(review.id);
    setErrorMsg(null);
    try {
      const updated = await saveSellerReviewReply(storeId, review.id, replyDraft);
      if (onReviewsChange) {
        onReviewsChange(reviews.map((r) => (r.id === review.id ? updated : r)));
      }
      void insertCustomerStoreNotification({
        store_id: storeId,
        customer_phone: review.customer_phone ?? null,
        title:
          lang === 'bn'
            ? `${store?.name || 'দোকান'} আপনার রিভিউতে উত্তর দিয়েছে`
            : `${store?.name || 'Seller'} replied to your review`,
        message: replyDraft.trim(),
        type: 'review_reply',
      });
      setReplyingReviewId(null);
      setReplyDraft('');
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'রিভিউ উত্তর সেভ হয়নি' : 'Review Reply Failed',
        msg
      );
    } finally {
      setSavingReplyId(null);
    }
  };

  const handleOpenCourierModal = (order: OrderRecord) => {
    if (activeCouriers.length === 0) return;
    setSelectedCourierId(activeCouriers[0].id);
    setCourierNote('');
    setErrorMsg(null);
    setCourierOrder(order);
  };

  const handleDispatchToCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courierOrder || courierSending) return;
    const providerMeta = COURIER_LABELS[selectedCourierId];
    const orderCode =
      courierOrder.order_number || courierOrder.order_code || courierOrder.id.slice(0, 8);

    setCourierSending(true);
    setErrorMsg(null);
    try {
      const updated = await updateOrderStatus(storeId, courierOrder.id, 'shipped');
      onOrdersChange(orders.map((o) => (o.id === courierOrder.id ? updated : o)));

      const cleanNote = courierNote.trim();
      const trackingInfo = cleanNote ? ` (${cleanNote})` : '';

      void insertCustomerStoreNotification({
        store_id: storeId,
        customer_phone: updated.customer_phone || updated.sender_phone || null,
        customer_name: updated.customer_name,
        order_id: updated.id,
        title: `অর্ডার পাঠানো হয়েছে / Shipped via ${providerMeta.en} (#${orderCode})`,
        message: `${dynamicStoreName} আপনার অর্ডার #${orderCode} ${providerMeta.en}-এর মাধ্যমে ডেলিভারিতে পাঠিয়েছে${trackingInfo}। Your order #${orderCode} has been dispatched via ${providerMeta.en}${trackingInfo}.`,
        type: 'order',
        source: 'auto_order',
      });

      setCourierOrder(null);
      setCourierNote('');
      setBannerMsg(
        lang === 'bn'
          ? `অর্ডার #${orderCode} ${providerMeta.bn}-এ পাঠানো হয়েছে এবং Shipped হিসেবে আপডেট হয়েছে!`
          : `Order #${orderCode} dispatched via ${providerMeta.en} and marked Shipped!`
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'কুরিয়ারে পাঠানো যায়নি' : 'Courier Dispatch Failed',
        msg
      );
    } finally {
      setCourierSending(false);
    }
  };

  const openReturnReviewSheet = (
    req: ReturnRequestRecord | null,
    order: OrderRecord | null
  ) => {
    setReviewError(null);
    setReviewSheetTarget({
      request: req,
      order: order || (req ? getLinkedOrderForReturn(req) : null),
    });
  };

  const handleSubmitReturnReviewAction = async (payload: ReturnReviewActionPayload) => {
    if (!reviewSheetTarget || reviewSubmitting) return;
    const req = reviewSheetTarget.request;
    const linkedOrder =
      reviewSheetTarget.order || (req ? getLinkedOrderForReturn(req) : null);

    setReviewSubmitting(true);
    setReviewError(null);
    setErrorMsg(null);
    setBannerMsg(null);

    const orderCode =
      req?.order_number ||
      linkedOrder?.order_number ||
      linkedOrder?.order_code ||
      req?.order_id?.slice(0, 8) ||
      linkedOrder?.id.slice(0, 8) ||
      req?.id.slice(0, 8) ||
      '';
    const customerName = req?.customer_name || linkedOrder?.customer_name || 'Customer';
    const customerPhone =
      req?.customer_phone || linkedOrder?.customer_phone || linkedOrder?.sender_phone || null;
    const linkedOrderId = req?.order_id || linkedOrder?.id || null;

    const note = payload.sellerNote.trim();
    const refundSummaryText =
      payload.decision === 'refunded'
        ? `${formatTaka(payload.refundAmount || 0, lang)} · ${payload.refundMethod || 'bKash'}${
            payload.refundTrxId ? ` · TrxID: ${payload.refundTrxId}` : ''
          }`
        : '';

    const persistedNote =
      payload.decision === 'refunded'
        ? [note, refundSummaryText ? `Refund: ${refundSummaryText}` : '']
            .filter(Boolean)
            .join(' · ')
        : note;

    try {
      // 1. Update return_requests row if present
      if (req?.id) {
        const updatedReq = await updateReturnRequestStatus(
          storeId,
          req.id,
          payload.decision,
          persistedNote,
          payload.decision === 'refunded'
            ? {
                refund_amount: payload.refundAmount ?? null,
                refund_method: payload.refundMethod ?? null,
                refund_trx_id: payload.refundTrxId ?? null,
              }
            : undefined
        );
        const mergedReq: ReturnRequestRecord = {
          ...updatedReq,
          ...(payload.decision === 'refunded'
            ? {
                refund_amount: payload.refundAmount ?? updatedReq.refund_amount ?? null,
                refund_method: payload.refundMethod ?? updatedReq.refund_method ?? null,
                refund_trx_id: payload.refundTrxId ?? updatedReq.refund_trx_id ?? null,
              }
            : {}),
        };
        onReturnRequestsChange?.(
          returnRequests.map((r) => (r.id === req.id ? mergedReq : r))
        );
      }

      // 2. Sync linked order status when Approved -> Returned or Mark Refunded -> Refunded
      if (linkedOrder) {
        if (payload.decision === 'refunded' && linkedOrder.status !== 'refunded') {
          const updatedOrder = await updateOrderStatus(storeId, linkedOrder.id, 'refunded');
          onOrdersChange(
            orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          );
        } else if (
          payload.decision === 'approved' &&
          linkedOrder.status !== 'returned' &&
          linkedOrder.status !== 'refunded'
        ) {
          const updatedOrder = await updateOrderStatus(storeId, linkedOrder.id, 'returned');
          onOrdersChange(
            orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          );
        }
      }

      // 3. Notify customer via store_notifications + store_messages
      let notifTitle = '';
      let notifMessage = '';
      let chatMessage = '';

      if (payload.decision === 'approved') {
        notifTitle =
          lang === 'bn'
            ? `রিটার্ন / রিফান্ড অনুমোদিত হয়েছে (#${orderCode})`
            : `Return / Refund Approved (#${orderCode})`;
        notifMessage =
          lang === 'bn'
            ? `${dynamicStoreName} আপনার অর্ডার #${orderCode}-এর রিটার্ন/রিফান্ড অনুরোধ অনুমোদন করেছে।${note ? ` নোট: ${note}` : ''}`
            : `${dynamicStoreName} approved your return/refund request for #${orderCode}.${note ? ` Note: ${note}` : ''}`;
        chatMessage =
          lang === 'bn'
            ? `আসসালামু আলাইকুম ${customerName}, আপনার অর্ডার #${orderCode}-এর রিটার্ন/রিফান্ড অনুরোধটি অনুমোদিত হয়েছে।${note ? ` (${note})` : ''}`
            : `Hello ${customerName}, your return/refund request for order #${orderCode} has been approved.${note ? ` Note: ${note}` : ''}`;
      } else if (payload.decision === 'need_info') {
        notifTitle =
          lang === 'bn'
            ? `অতিরিক্ত তথ্য প্রয়োজন (#${orderCode})`
            : `Action Needed: Update Return Request (#${orderCode})`;
        notifMessage =
          lang === 'bn'
            ? `${dynamicStoreName} আপনার অর্ডার #${orderCode}-এর অনুরোধ যাচাইয়ের জন্য আরও তথ্য চেয়েছে: ${note}`
            : `${dynamicStoreName} requested updated info for #${orderCode}: ${note}`;
        chatMessage =
          lang === 'bn'
            ? `আসসালামু আলাইকুম ${customerName}, আপনার অর্ডার #${orderCode}-এর রিটার্ন/রিফান্ড অনুরোধটি সম্পন্ন করতে অনুগ্রহ করে নিচের তথ্য সংশোধন করে আবার পাঠান: ${note}`
            : `Hello ${customerName}, to proceed with your return/refund request for order #${orderCode}, please update these details and resubmit: ${note}`;
      } else if (payload.decision === 'refunded') {
        const amtText = formatTaka(payload.refundAmount || 0, lang);
        const viaText = `${payload.refundMethod || 'bKash'}${
          payload.refundTrxId ? ` (TrxID: ${payload.refundTrxId})` : ''
        }`;
        notifTitle =
          lang === 'bn'
            ? `রিফান্ড সম্পন্ন হয়েছে — ${amtText} (#${orderCode})`
            : `Refund Completed — ${amtText} (#${orderCode})`;
        notifMessage =
          lang === 'bn'
            ? `${dynamicStoreName} আপনার অর্ডার #${orderCode}-এর জন্য ${amtText} রিফান্ড পাঠিয়েছে (${viaText})।`
            : `${dynamicStoreName} completed your refund of ${amtText} for #${orderCode} via ${viaText}.`;
        chatMessage =
          lang === 'bn'
            ? `আসসালামু আলাইকুম ${customerName}, আপনার অর্ডার #${orderCode}-এর ${amtText} রিফান্ড সম্পন্ন হয়েছে (${viaText})।${note ? ` ${note}` : ''}`
            : `Hello ${customerName}, we have completed your refund of ${amtText} for order #${orderCode} via ${viaText}.${note ? ` Note: ${note}` : ''}`;
      } else {
        notifTitle =
          lang === 'bn'
            ? `রিটার্ন অনুরোধটি প্রযোজ্য নয় (#${orderCode})`
            : `Return Request Not Eligible (#${orderCode})`;
        notifMessage =
          lang === 'bn'
            ? `${dynamicStoreName}: অর্ডার #${orderCode}-এর রিটার্ন অনুরোধটি গ্রহণ করা যায়নি। কারণ: ${note}`
            : `${dynamicStoreName}: Your return request for #${orderCode} is not eligible. Reason: ${note}`;
        chatMessage =
          lang === 'bn'
            ? `আসসালামু আলাইকুম ${customerName}, দুঃখিত—আপনার অর্ডার #${orderCode}-এর রিটার্ন/রিফান্ড অনুরোধটি এই কারণে প্রযোজ্য নয়: ${note}`
            : `Hello ${customerName}, unfortunately your return/refund request for order #${orderCode} is not eligible for the following reason: ${note}`;
      }

      await insertCustomerStoreNotification({
        store_id: storeId,
        customer_phone: customerPhone,
        customer_name: customerName,
        order_id: linkedOrderId,
        title: notifTitle,
        message: `${notifMessage}${chatMessage ? ` ${chatMessage}` : ''}`,
        type: 'order',
        source: 'auto_order',
      });

      setReviewSheetTarget(null);
      setBannerMsg(
        payload.decision === 'approved'
          ? lang === 'bn'
            ? `অনুরোধ (#${orderCode}) অনুমোদিত হয়েছে এবং ক্রেতাকে জানানো হয়েছে।`
            : `Request (#${orderCode}) approved and customer notified.`
          : payload.decision === 'need_info'
            ? lang === 'bn'
              ? `ক্রেতাকে তথ্য সংশোধনের বার্তা পাঠানো হয়েছে (#${orderCode})।`
              : `Asked customer for more info and sent notification (#${orderCode}).`
            : payload.decision === 'refunded'
              ? lang === 'bn'
                ? `অর্ডার #${orderCode} রিফান্ড সম্পন্ন হয়েছে এবং ক্রেতাকে কনফার্মেশন পাঠানো হয়েছে।`
                : `Refund marked complete for #${orderCode} and customer notified.`
              : lang === 'bn'
                ? `অনুরোধ (#${orderCode}) প্রযোজ্য নয় হিসেবে আপডেট হয়েছে।`
                : `Request (#${orderCode}) marked not eligible and customer notified.`
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setReviewError(msg);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'রিটার্ন/রিফান্ড আপডেট ব্যর্থ হয়েছে' : 'Return / Refund Update Failed',
        msg
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleCopyPackingSlip = async (order: OrderRecord) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const orderCode = order.order_number || order.order_code || order.id.slice(0, 8);
    const fullLocation = [order.address_detail, order.upazila, order.district, order.division]
      .filter(Boolean)
      .join(', ');
    const lines = [
      `${dynamicStoreName} — ${lang === 'bn' ? 'অর্ডার ইনভয়েস' : 'Order Invoice'}`,
      `Order: #${orderCode}`,
      `Date: ${formatDateTime(order.created_at, lang)}`,
      `Customer: ${order.customer_name}${order.customer_phone ? ` (${order.customer_phone})` : ''}`,
      `Address: ${fullLocation || '—'}`,
      `---`,
      ...items.map(
        (it) =>
          `• ${it.title}${it.variant ? ` (${it.variant})` : ''} × ${it.quantity} = ${formatTaka(
            it.price * it.quantity,
            lang
          )}`
      ),
      `---`,
      `Payment: ${
        (order.payment_method || 'cod').toLowerCase() === 'cod'
          ? 'Cash on Delivery (COD)'
          : `${order.payment_method}${order.trx_id ? ` · TrxID: ${order.trx_id}` : ''}`
      }`,
      `Total: ${formatTaka(order.total_amount, lang)}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const getReviewsForOrder = (order: OrderRecord): ReviewRecord[] => {
    const items = Array.isArray(order.items) ? order.items : [];
    if (items.length === 0) return [];
    const productIds = new Set(items.map((it) => it.product_id).filter(Boolean));
    const productTitles = new Set(
      items.map((it) => it.title.trim().toLowerCase()).filter(Boolean)
    );
    return reviews.filter((rev) => {
      if (rev.product_id && productIds.has(rev.product_id)) return true;
      const revTitle = (rev.product_name || rev.product_title || '').trim().toLowerCase();
      if (revTitle && productTitles.has(revTitle)) return true;
      return false;
    });
  };

  const handleShareOrPrintOrder = async (order: OrderRecord) => {
    const orderCode = order.order_number || order.order_code || order.id.slice(0, 8);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${dynamicStoreName} — #${orderCode}`,
          text: `${dynamicStoreName} | Order #${orderCode} | ${order.customer_name} | ${formatTaka(order.total_amount, lang)}`,
        });
      } catch {
        // User dismissed native share or unsupported; still show clean invoice modal below
      }
    }
    setCopiedSlip(false);
    setInvoiceOrder(order);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
            {t.orders.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 dark:text-slate-400">
            {sectionTab === 'returns'
              ? lang === 'bn'
                ? 'কাস্টমারদের পাঠানো রিটার্ন ও রিফান্ড অনুরোধ, কারণ এবং ছবি যাচাই করে সিদ্ধান্ত নিন'
                : 'Review customer return & refund reasons, inspect photos, and approve or reject requests'
              : lang === 'bn'
                ? 'যেকোনো অর্ডারে ক্লিক করে বিস্তারিত দেখুন · মুছতে চাইলে চেপে ধরে রাখুন'
                : 'Tap any order row to view details · Press & hold row to delete'}
          </p>
        </div>

        {/* Sleek Channel Filter Bar (All | Online | In Shop | Return & Refund) + Square "+" Button + Date Filter */}
        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto w-full sm:w-auto">
          <div className="flex items-start sm:items-center gap-2 w-full sm:w-auto">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl flex-1 sm:flex-initial min-w-0 dark:bg-slate-800 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setSectionTab('orders');
                  setChannelFilter('all');
                }}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer${
                  sectionTab === 'orders' && channelFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <span>{lang === 'bn' ? 'সব' : 'All'}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {channelCounts.all}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSectionTab('orders');
                  setChannelFilter('online');
                }}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer${
                  sectionTab === 'orders' && channelFilter === 'online'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                <span>{lang === 'bn' ? 'অনলাইন' : 'Online'}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {channelCounts.online}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSectionTab('orders');
                  setChannelFilter('in_shop');
                }}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer${
                  sectionTab === 'orders' && channelFilter === 'in_shop'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Store className="w-3.5 h-3.5 text-orange-600" />
                <span>{lang === 'bn' ? 'দোকানে' : 'In Shop'}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {channelCounts.inShop}
                </span>
              </button>

              {returnPolicyEnabled && (
                <button
                  type="button"
                  onClick={() => setSectionTab('returns')}
                  className={`inline-flex items-center gap-1.5 min-h-[34px] px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer${
                    sectionTab === 'returns'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>{lang === 'bn' ? 'রিটার্ন ও রিফান্ড' : 'Return & Refund'}</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                    {pendingReturnCount}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setLastCreatedOrder(null);
                setManualModalOpen(true);
              }}
              title={
                lang === 'bn'
                  ? 'নতুন অর্ডার তৈরি করুন (POS / Online)'
                  : 'Create Order (POS / Manual)'
              }
              aria-label={
                lang === 'bn'
                  ? 'নতুন অর্ডার তৈরি করুন'
                  : 'Create Order'
              }
              style={{
                backgroundColor: store?.primary_color || '#F85606',
                color: '#FFFFFF',
              }}
              className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center shadow-md hover:brightness-105 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5 text-white stroke-[2.5]" />
            </button>
          </div>

          {sectionTab === 'orders' && (
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-xs dark:bg-slate-900 dark:border-slate-700">
              {(
                [
                  { key: 'today', en: 'Today', bn: 'আজ' },
                  { key: '7d', en: '7 Days', bn: '৭ দিন' },
                  { key: '30d', en: '30 Days', bn: '৩০ দিন' },
                  { key: 'all', en: 'All Time', bn: 'সব সময়' },
                ] as Array<{ key: DateFilterKey; en: string; bn: string }>
              ).map((d) => {
                const isSelected = !hasCustomDateRange && dateFilter === d.key;
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                      setDateFilter(d.key);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap cursor-pointer${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {lang === 'bn' ? d.bn : d.en}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {bannerMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between gap-2 flex-wrap dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {lastCreatedOrder && (
              <>
                <button
                  type="button"
                  onClick={() => handleShareOrPrintOrder(lastCreatedOrder)}
                  className="px-2.5 py-1 text-xs font-semibold bg-white border border-emerald-200 text-emerald-800 rounded-lg hover:bg-emerald-100 cursor-pointer dark:bg-slate-900 dark:border-emerald-900/70 dark:text-emerald-200"
                >
                  {lang === 'bn' ? 'ইনভয়েস' : 'Invoice'}
                </button>
                <button
                  type="button"
                  onClick={() => setPosReceiptOrder(lastCreatedOrder)}
                  className="px-2.5 py-1 text-xs font-semibold bg-white border border-emerald-200 text-emerald-800 rounded-lg hover:bg-emerald-100 cursor-pointer dark:bg-slate-900 dark:border-emerald-900/70 dark:text-emerald-200"
                >
                  {lang === 'bn' ? 'প্রিন্ট (POS)' : 'Print (POS)'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setBannerMsg(null);
                setLastCreatedOrder(null);
              }}
              className="p-1 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start justify-between gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-rose-700 hover:bg-rose-100 rounded cursor-pointer shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {sectionTab === 'returns' && returnPolicyEnabled ? (
        returnRequestsTableMissing && consolidatedReturnCases.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 dark:bg-slate-900 dark:border-slate-700">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
              <RotateCcw className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'রিটার্ন ও রিফান্ড ইনবক্স প্রস্তুত' : 'Return & Refund Ready'}
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto dark:text-slate-400">
              {lang === 'bn'
                ? 'কাস্টমাররা স্টোরফ্রন্ট থেকে কোনো পণ্যের রিটার্ন বা রিফান্ড আবেদন করলেই এখানে ছবি ও কারণসহ দেখাবে।'
                : 'When shoppers submit a return or refund request from your storefront, their reason and verification photos will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Compact Return & Refund Sub-Filter Pills */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 border border-slate-200/80 rounded-xl overflow-x-auto dark:bg-slate-800">
              {RETURN_SUB_FILTERS.map((sub) => {
                const isSelected = returnSubFilter === sub.key;
                const count = returnCountsByStatus[sub.key] || 0;
                return (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => setReturnSubFilter(sub.key)}
                    className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>{lang === 'bn' ? sub.bn : sub.en}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold leading-none${
                        isSelected
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-200/90 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredReturnCases.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2.5 dark:bg-slate-900 dark:border-slate-700">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
                  <RotateCcw className="w-6 h-6" />
                </div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {consolidatedReturnCases.length === 0
                    ? lang === 'bn'
                      ? 'এখনো কোনো রিটার্ন বা রিফান্ড অনুরোধ আসেনি'
                      : 'No return or refund requests yet'
                    : lang === 'bn'
                      ? 'এই ফিল্টারে কোনো অনুরোধ নেই'
                      : 'No requests match this filter'}
                </p>
                <p className="text-sm text-slate-500 max-w-sm mx-auto dark:text-slate-400">
                  {consolidatedReturnCases.length === 0
                    ? lang === 'bn'
                      ? 'কোনো ক্রেতা রিটার্ন/রিফান্ড আবেদন করলে এখানে বিস্তারিত ও ছবি দেখা যাবে।'
                      : 'Any return or refund request submitted by customers will sync here automatically.'
                    : lang === 'bn'
                      ? 'অন্যান্য অনুরোধ দেখতে "সব" ফিল্টারে ক্লিক করুন।'
                      : 'Switch back to All to inspect other return & refund requests.'}
                </p>
                {returnSubFilter !== 'all' && consolidatedReturnCases.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setReturnSubFilter('all')}
                    className="inline-flex items-center px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
                  >
                    {lang === 'bn' ? 'সবগুলো দেখুন' : 'Show All Requests'}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReturnCases.map(({ key, req, order: linkedOrder }) => {
                  const reqCode =
                    req?.order_number ||
                    linkedOrder?.order_number ||
                    linkedOrder?.order_code ||
                    req?.order_id?.slice(0, 8) ||
                    linkedOrder?.id.slice(0, 8) ||
                    req?.id.slice(0, 8) ||
                    '';
                  const customerName =
                    req?.customer_name || linkedOrder?.customer_name || 'Customer';
                  const customerPhone =
                    req?.customer_phone ||
                    linkedOrder?.customer_phone ||
                    linkedOrder?.sender_phone ||
                    null;
                  const createdAt = req?.created_at || linkedOrder?.created_at || '';

                  const reqTypeMeta =
                    RETURN_TYPE_META[
                      req?.request_type ||
                        (linkedOrder?.status === 'refunded' ? 'refund' : 'return_refund')
                    ];
                  const statusBadge = req
                    ? {
                        label:
                          lang === 'bn'
                            ? RETURN_STATUS_META[req.status].bn
                            : RETURN_STATUS_META[req.status].en,
                        className: RETURN_STATUS_META[req.status].badgeClass,
                      }
                    : linkedOrder
                      ? {
                          label:
                            lang === 'bn'
                              ? ORDER_STATUS_META[linkedOrder.status].bn
                              : ORDER_STATUS_META[linkedOrder.status].en,
                          className: ORDER_STATUS_META[linkedOrder.status].colorClass,
                        }
                      : null;

                  return (
                    <div
                      key={key}
                      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs dark:bg-slate-900 dark:border-slate-700"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                              #{reqCode}
                            </span>
                            <span className="text-sm font-semibold text-slate-800 truncate dark:text-slate-200">
                              {customerName}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap${reqTypeMeta.badgeClass}`}
                            >
                              {lang === 'bn' ? reqTypeMeta.bn : reqTypeMeta.en}
                            </span>
                            {statusBadge && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap${statusBadge.className}`}
                              >
                                {statusBadge.label}
                              </span>
                            )}
                            {linkedOrder &&
                              req &&
                              (linkedOrder.status === 'returned' ||
                                linkedOrder.status === 'refunded') && (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap${ORDER_STATUS_META[linkedOrder.status].colorClass}`}
                                >
                                  {lang === 'bn'
                                    ? ORDER_STATUS_META[linkedOrder.status].bn
                                    : ORDER_STATUS_META[linkedOrder.status].en}
                                </span>
                              )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap dark:text-slate-400">
                            {customerPhone && (
                              <a
                                href={`tel:${customerPhone}`}
                                className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 hover:underline dark:text-teal-400"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{customerPhone}</span>
                              </a>
                            )}
                            {createdAt && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3 h-3" />
                                <span>{formatDateTime(createdAt, lang)}</span>
                              </span>
                            )}
                            {linkedOrder && (
                              <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                                {formatTaka(linkedOrder.total_amount, lang)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openReturnReviewSheet(req, linkedOrder)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap cursor-pointer active:scale-[0.98] transition-all"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              {lang === 'bn' ? 'যাচাই / সিদ্ধান্ত' : 'Review / Action'}
                            </span>
                          </button>

                          {req ? (
                            <button
                              type="button"
                              onClick={() => setDeleteReturnTarget(req)}
                              title={lang === 'bn' ? 'অনুরোধ মুছুন' : 'Delete Request'}
                              aria-label={lang === 'bn' ? 'অনুরোধ মুছুন' : 'Delete Request'}
                              className="w-[38px] h-[38px] rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : linkedOrder ? (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(linkedOrder)}
                              title={lang === 'bn' ? 'অর্ডার মুছুন' : 'Delete Order'}
                              aria-label={lang === 'bn' ? 'অর্ডার মুছুন' : 'Delete Order'}
                              className="w-[38px] h-[38px] rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {req ? (
                        <>
                          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2 dark:bg-slate-950">
                            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap dark:text-slate-200">
                              {req.reason ||
                                (lang === 'bn'
                                  ? 'কোনো লিখিত কারণ দেওয়া হয়নি।'
                                  : 'No written reason provided.')}
                            </p>

                            {(req.refund_method || req.refund_account) && (
                              <div className="flex items-center gap-2 text-xs text-slate-700 pt-2 border-t border-slate-200/70 dark:text-slate-300">
                                <CreditCard className="w-3.5 h-3.5 text-teal-700 shrink-0 dark:text-teal-400" />
                                <span className="text-slate-500 dark:text-slate-400">
                                  {lang === 'bn' ? 'রিফান্ড অ্যাকাউন্ট:' : 'Refund Account:'}
                                </span>
                                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {[req.refund_method, req.refund_account].filter(Boolean).join(' · ')}
                                </span>
                              </div>
                            )}
                          </div>

                          {req.photos.length > 0 && (
                            <div className="flex items-center gap-2.5 flex-wrap">
                              {req.photos.map((photoUrl, idx) => (
                                <button
                                  key={`${req.id}-photo-${idx}`}
                                  type="button"
                                  onClick={() => setLightboxPhoto(photoUrl)}
                                  className="group relative w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden cursor-pointer hover:border-teal-500 transition-colors dark:border-slate-700 dark:bg-slate-800"
                                  aria-label={
                                    lang === 'bn' ? 'ছবি বড় করে দেখুন' : 'Zoom verification photo'
                                  }
                                >
                                  <ResilientProductImage
                                    src={photoUrl}
                                    alt={`Return proof ${idx + 1}`}
                                    iconClassName="w-5 h-5 text-slate-400"
                                  />
                                  <span className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                    <ZoomIn className="w-4 h-4" />
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}

                          {(req.status === 'refunded' &&
                            (req.refund_amount != null || req.refund_method || req.refund_trx_id)) && (
                            <div className="flex items-center gap-2 text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2 flex-wrap dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70">
                              <Wallet className="w-3.5 h-3.5 shrink-0" />
                              <span className="font-semibold">
                                {lang === 'bn' ? 'রিফান্ড তথ্য:' : 'Refund Details:'}
                              </span>
                              <span className="font-mono tabular-nums">
                                {[
                                  req.refund_amount != null
                                    ? formatTaka(req.refund_amount, lang)
                                    : null,
                                  req.refund_method,
                                  req.refund_trx_id ? `TrxID: ${req.refund_trx_id}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </div>
                          )}

                          {req.seller_note && (
                            <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200 dark:text-slate-400 dark:bg-slate-950 dark:border-slate-700">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {lang === 'bn' ? 'আপনার নোট: ' : 'Seller Note: '}
                              </span>
                              {req.seller_note}
                            </p>
                          )}
                        </>
                      ) : (
                        linkedOrder && (
                          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                            {linkedOrder.status === 'refunded'
                              ? lang === 'bn'
                                ? 'এই অর্ডারটি রিফান্ড সম্পন্ন হিসেবে মার্ক করা আছে। প্রয়োজনে যাচাই / সিদ্ধান্ত থেকে রিফান্ড তথ্য আপডেট করুন।'
                                : 'This order is marked Refunded. Use Review / Action to update refund details or notify the customer.'
                              : linkedOrder.status === 'returned'
                                ? lang === 'bn'
                                  ? 'এই অর্ডারটি রিটার্ন হিসেবে মার্ক করা আছে। রিফান্ড সম্পন্ন করতে বা ক্রেতাকে জানাতে যাচাই / সিদ্ধান্ত ব্যবহার করুন।'
                                  : 'This order is marked Returned. Use Review / Action to mark Refunded or notify the customer.'
                                : lang === 'bn'
                                  ? 'এই অর্ডারটির স্ট্যাটাস Return Requested হিসেবে রয়েছে।'
                                  : 'This order currently has status Return Requested.'}
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : (
        <>
          {/* Start Date & End Date Filter Bar */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-col sm:flex-row sm:items-center gap-2.5 dark:bg-slate-900">
            <div className="grid grid-cols-2 gap-2.5 flex-1">
              <label
                htmlFor="orders-start-date"
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/15 transition-all cursor-pointer dark:border-slate-700 dark:bg-slate-800/40"
              >
                <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 dark:bg-teal-950/40 dark:text-teal-400">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'শুরুর তারিখ' : 'Start Date'}
                  </span>
                  <input
                    id="orders-start-date"
                    type="date"
                    value={startDate}
                    max={endDate || undefined}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setDateFilter('all');
                    }}
                    className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer dark:text-slate-100"
                  />
                </span>
              </label>

              <label
                htmlFor="orders-end-date"
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/15 transition-all cursor-pointer dark:border-slate-700 dark:bg-slate-800/40"
              >
                <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 dark:bg-indigo-950/40">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'শেষ তারিখ' : 'End Date'}
                  </span>
                  <input
                    id="orders-end-date"
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setDateFilter('all');
                    }}
                    className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer dark:text-slate-100"
                  />
                </span>
              </label>
            </div>

            {(hasCustomDateRange || dateFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setDateFilter('all');
                }}
                className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 border border-slate-200/80 hover:border-rose-200 rounded-xl active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer dark:text-slate-400 dark:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'মুছুন' : 'Clear'}</span>
              </button>
            )}
          </div>

          {/* Status Filter Bar + Search */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-lg overflow-x-auto dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <span>{t.orders.all}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {countsByStatus.all}
                </span>
              </button>
              {STATUS_FILTER_BAR_ITEMS.map((itemKey) => {
                const label =
                  lang === 'bn'
                    ? ORDER_STATUS_META[itemKey].bn
                    : ORDER_STATUS_META[itemKey].en;
                const count = countsByStatus[itemKey] || 0;
                return (
                  <button
                    key={itemKey}
                    type="button"
                    onClick={() => setStatusFilter(itemKey)}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer${
                      statusFilter === itemKey
                        ? 'bg-white text-slate-900 shadow-xs font-semibold dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.orders.searchPlaceholder}
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
              />
            </div>
          </div>

          {/* Compact Line-by-Line Orders List */}
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 dark:bg-slate-900 dark:border-slate-700 dark:divide-slate-800">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="p-4 flex items-center justify-between gap-3 animate-pulse">
                  <div className="h-4 w-48 bg-slate-200/80 rounded dark:bg-slate-700/80" />
                  <div className="h-4 w-24 bg-slate-100 rounded dark:bg-slate-800" />
                </div>
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 dark:bg-slate-900 dark:border-slate-700">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{t.orders.emptyTitle}</p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto dark:text-slate-400">{t.orders.emptyDesc}</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 shadow-2xs dark:bg-slate-900 dark:border-slate-700 dark:divide-slate-800">
          {filteredOrders.map((order) => {
            const statusMeta =
              ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending_12h;
            const pending12h =
              order.status === 'pending_12h'
                ? getPending12hRemaining(order.created_at, lang, nowMs)
                : null;
            const isCod = (order.payment_method || 'cod').toLowerCase() === 'cod';
            const fullBdLocation = [order.upazila, order.district, order.division]
              .filter(Boolean)
              .join(', ');
            const items = Array.isArray(order.items) ? order.items : [];
            const orderCode = order.order_number || order.order_code || order.id.slice(0, 8);
            const totalUnits = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
            const itemSummary =
              items.length > 0
                ? items.length === 1
                  ? `${items[0].title}${totalUnits > 1 ? ` ×${totalUnits}` : ''}`
                  : `${items[0].title} +${items.length - 1}`
                : lang === 'bn'
                  ? 'আইটেম'
                  : 'Items';
            const singleItemThumb =
              items.length === 1 ? resolveItemThumbnail(items[0], order) : undefined;

            const isExpanded = expandedOrderId === order.id;
            const isLongPressed = longPressedOrderId === order.id;
            const linkedReturnReq = returnPolicyEnabled ? getLinkedReturnRequest(order) : null;
            const activeReturnBadge = returnPolicyEnabled
              ? getActiveReturnBadgeInfo(order, linkedReturnReq)
              : null;
            const showCollapsedReturnBadge =
              returnPolicyEnabled &&
              activeReturnBadge !== null &&
              !(order.status === 'return_requested' && !linkedReturnReq);
            const showLinkedReturnCard =
              returnPolicyEnabled &&
              isExpanded &&
              (order.status === 'returned' ||
                order.status === 'refunded' ||
                order.status === 'return_requested' ||
                Boolean(linkedReturnReq));
            const matchedOrderReviews =
              isExpanded && order.status === 'delivered' ? getReviewsForOrder(order) : [];
            const reviewsExpanded = expandedReviewsOrderId === order.id;

            // Resolve landing-page / combo package accurate quantity & unit price
            const isOrderLanding = Boolean(
              order.landing_page_id ||
                order.landing_package_qty ||
                order.package_qty ||
                order.landing_page_hero_image
            );
            const enrichedItems = items.map((it) => {
              const prod = resolveProductForItem(
                it,
                isOrderLanding || Boolean(it.landing_package_qty || it.hero_image)
              );
              const rawQty = Math.max(1, Number(it.quantity || 1));
              const pkgQty = Number(
                it.landing_package_qty ||
                  it.package_qty ||
                  (items.length === 1 ? order.landing_package_qty || order.package_qty : 0) ||
                  0
              );
              const realQty = pkgQty > 0 ? pkgQty : rawQty;
              const billedTotal = Number(
                it.package_price != null && Number(it.package_price) > 0
                  ? it.package_price
                  : Number(it.price || 0) * rawQty
              );
              const realUnitPrice = Number(
                it.real_unit_price ||
                  it.original_unit_price ||
                  (items.length === 1 ? order.real_unit_price : 0) ||
                  (pkgQty > 0 ? prod?.selling_price || prod?.price : 0) ||
                  it.unit_price ||
                  it.price ||
                  0
              );
              const pkgName =
                it.package_name ||
                (items.length === 1 ? order.landing_package_name || order.package_name : null) ||
                null;
              const isPackageItem =
                pkgQty > 0 && (pkgQty !== rawQty || Boolean(pkgName) || realUnitPrice * realQty > billedTotal);
              const unitCost = Number(
                prod?.cost_price || prod?.buying_price || prod?.purchase_price || prod?.cost || 0
              );
              return {
                item: it,
                prod,
                rawQty,
                realQty,
                realUnitPrice: Number.isFinite(realUnitPrice) ? realUnitPrice : 0,
                billedTotal: Number.isFinite(billedTotal) ? billedTotal : 0,
                pkgName,
                isPackageItem,
                unitCost: Number.isFinite(unitCost) ? unitCost : 0,
                thumb: resolveItemThumbnail(it, order),
              };
            });

            const hasPackageOrder = enrichedItems.some((e) => e.isPackageItem);
            const packageOriginalTotal = enrichedItems.reduce(
              (sum, e) => sum + e.realUnitPrice * e.realQty,
              0
            );
            const itemsSellingSum = enrichedItems.reduce((sum, e) => sum + e.billedTotal, 0);
            const sellingSubtotal =
              items.length > 0
                ? itemsSellingSum
                : typeof order.subtotal === 'number' && order.subtotal > 0
                  ? order.subtotal
                  : Math.max(
                      0,
                      order.total_amount -
                        Number(order.delivery_charge || 0) +
                        Number(order.discount_amount || 0)
                    );
            const computedPackageDiscount = Math.max(
              0,
              Number(order.package_discount || 0) ||
                (hasPackageOrder ? packageOriginalTotal - sellingSubtotal : 0)
            );
            const totalBuyingCost = enrichedItems.reduce(
              (sum, e) => sum + e.unitCost * e.realQty,
              0
            );
            const orderDiscount = Number(order.discount_amount || 0);
            const orderVat = Number(order.vat_amount ?? order.tax_amount ?? 0);
            const netProfit = sellingSubtotal - orderDiscount - totalBuyingCost;
            const isProfitPositive = netProfit >= 0;

            const paymentCategoryLabel =
              order.payment_category === 'mobile_banking'
                ? lang === 'bn'
                  ? 'মোবাইল ব্যাংকিং'
                  : 'Mobile Banking'
                : order.payment_category === 'card_bank'
                  ? lang === 'bn'
                    ? 'কার্ড / ব্যাংক'
                    : 'Card / Bank'
                  : order.payment_category === 'cash'
                    ? lang === 'bn'
                      ? 'ক্যাশ'
                      : 'Cash'
                    : '';
            const paymentProviderLabel = order.payment_provider || order.payment_method || '';
            const deliveryZoneSummary = [
              order.delivery_zone_label,
              [order.delivery_upazila || order.upazila, order.delivery_district || order.district, order.delivery_division || order.division]
                .filter(Boolean)
                .join(', '),
            ]
              .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
              .join(' · ');
            const sellerNoteText = (order.seller_notes || order.notes || '').trim();

            return (
              <div
                key={order.id}
                style={
                  isExpanded
                    ? { borderColor: hexToRgba(brandColor, 0.42), borderWidth: 1 }
                    : undefined
                }
                className={`transition-colors ${
                  isExpanded ? 'rounded-2xl my-2 overflow-hidden shadow-xs bg-white dark:bg-slate-900' : isLongPressed ? 'bg-rose-50/70' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/60'
                }`}
              >
                {/* Compact Single-Line Order Row (Press & Hold 600ms to reveal Delete) */}
                <div
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => handleRowPointerDown(order.id, e)}
                  onPointerMove={handleRowPointerMove}
                  onPointerUp={clearLongPressTimer}
                  onPointerLeave={clearLongPressTimer}
                  onPointerCancel={clearLongPressTimer}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => handleRowToggle(order.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleRowToggle(order.id);
                    }
                  }}
                  aria-expanded={isExpanded}
                  className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2.5 select-none cursor-pointer"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-2.5">
                    {/* Far-Left 36x36px Thumbnail (1 item) or Shopping Cart Icon (multi-item) */}
                    {items.length > 1 ? (
                      <div
                        className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center shrink-0 dark:bg-teal-950/40 dark:text-teal-400"
                        title={
                          lang === 'bn'
                            ? `${items.length}টি আলাদা পণ্য`
                            : `${items.length} cart items`
                        }
                      >
                        <ShoppingCart className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800 dark:border-slate-700">
                        <ResilientProductImage
                          src={singleItemThumb}
                          alt={items[0]?.title || orderCode}
                          iconClassName="w-4 h-4 text-slate-400"
                        />
                      </div>
                    )}

                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 shrink-0 dark:text-slate-100">
                      #{orderCode}
                    </span>
                    <span className="font-semibold text-xs sm:text-sm text-slate-800 truncate max-w-[95px] sm:max-w-[155px] dark:text-slate-200">
                      {order.customer_name}
                    </span>
                    <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-500 truncate flex-1 min-w-0 dark:text-slate-400">
                      {itemSummary}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {pending12h && (
                      <span
                        className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold tabular-nums rounded-md border whitespace-nowrap ${
                          pending12h.isUrgent
                            ? 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/70'
                            : 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900/70'
                        }`}
                        title={pending12h.label}
                      >
                        <Clock className="w-3 h-3" />
                        {pending12h.compactLabel}
                      </span>
                    )}
                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 tabular-nums dark:text-slate-100">
                      {formatTaka(order.total_amount, lang)}
                    </span>
                    {showCollapsedReturnBadge && activeReturnBadge && (
                      <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded-md border border-amber-200 bg-amber-50 text-amber-800 whitespace-nowrap dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300">
                        {lang === 'bn' ? activeReturnBadge.bn : activeReturnBadge.en}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${statusMeta.colorClass}`}
                    >
                      {lang === 'bn' ? statusMeta.bn : statusMeta.en}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Long-Press Revealed Delete Action Bar (Hidden by Default) */}
                {isLongPressed && (
                  <div className="px-4 py-2.5 bg-rose-50 border-y border-rose-200 flex items-center justify-between gap-3 dark:bg-rose-950/40 dark:border-rose-900/70">
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {lang === 'bn'
                        ? `অর্ডার #${orderCode} মুছে ফেলতে চান?`
                        : `Delete order #${orderCode}?`}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLongPressedOrderId(null)}
                        className="min-h-[32px] px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700"
                      >
                        {t.products.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(order);
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[32px] px-3 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Expanded Order Details Drawer/Panel */}
                {isExpanded && (
                  <div
                    style={{ borderTopColor: hexToRgba(brandColor, 0.25) }}
                    className="px-4 sm:px-5 pb-5 pt-3 border-t bg-white space-y-4 dark:bg-slate-900"
                  >
                    {/* Meta + Status Selector + Invoice Button */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2.5 text-xs text-slate-500 flex-wrap dark:text-slate-400">
                        {order.customer_phone && (
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 hover:underline dark:text-teal-400"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {order.customer_phone}
                          </a>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formatDateTime(order.created_at, lang)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400">
                          ·{' '}
                          {getOrderChannel(order) === 'in_shop'
                            ? lang === 'bn'
                              ? 'দোকানে (In Shop)'
                              : 'In Shop'
                            : lang === 'bn'
                              ? 'অনলাইন (Online)'
                              : 'Online'}
                        </span>
                        {pending12h && (
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                              pending12h.isUrgent ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {pending12h.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <WhiteSelectSheet
                          lang={lang}
                          title={t.orders.updateStatus}
                          ariaLabel={t.orders.updateStatus}
                          value={order.status}
                          disabled={updatingId === order.id}
                          options={statusSelectOptions}
                          onChange={(nextStatus) =>
                            handleStatusChange(order.id, nextStatus as OrderStatus)
                          }
                          className="min-w-[148px]"
                          buttonClassName="min-h-[38px] rounded-lg"
                        />
                        {(order.status === 'confirmed' || order.status === 'delivered') && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setCopiedSlip(false);
                                setInvoiceOrder(order);
                              }}
                              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg active:scale-[0.96] transition-all cursor-pointer dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'ইনভয়েস' : 'Invoice'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPosReceiptOrder(order)}
                              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg active:scale-[0.96] transition-all cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'POS রসিদ' : 'Print (POS)'}</span>
                            </button>

                            {order.status === 'confirmed' && activeCouriers.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleOpenCourierModal(order)}
                                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg active:scale-[0.96] transition-all cursor-pointer"
                              >
                                <Truck className="w-3.5 h-3.5" />
                                <span>
                                  {lang === 'bn' ? 'কুরিয়ারে পাঠান' : 'Send to Courier'}
                                </span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Items + Delivery Address + Payment Info */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* Product Items */}
                      <div className="lg:col-span-5 space-y-2.5">
                        {enrichedItems.length > 0 ? (
                          enrichedItems.map((entry, idx) => (
                            <div key={idx} className="flex items-start gap-3">
                              <div
                                style={brandBorderStyle}
                                className="w-11 h-11 rounded-lg bg-slate-100 border overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800"
                              >
                                <ResilientProductImage
                                  src={entry.thumb}
                                  alt={entry.item.title}
                                  iconClassName="w-4 h-4 text-slate-400"
                                />
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-sm font-medium text-slate-900 truncate dark:text-slate-100">
                                  {entry.item.title}
                                </p>
                                <p className="text-xs text-slate-500 font-mono tabular-nums dark:text-slate-400">
                                  {entry.realQty} × {formatTaka(entry.realUnitPrice, lang)}
                                  {entry.item.variant ? ` · ${entry.item.variant}` : ''}
                                </p>
                                {entry.isPackageItem && (
                                  <span
                                    style={{
                                      backgroundColor: brandTintBg,
                                      borderColor: hexToRgba(brandColor, 0.3),
                                      color: brandColor,
                                    }}
                                    className="inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold leading-tight"
                                  >
                                    {lang === 'bn' ? 'প্যাকেজ:' : 'Package:'}{' '}
                                    {entry.pkgName || `${entry.realQty} pcs`} ·{' '}
                                    {formatTaka(entry.billedTotal, lang)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'bn' ? 'অর্ডার আইটেম বিস্তারিত নেই' : 'No line-item details'}
                          </p>
                        )}
                      </div>

                      {/* BD Delivery Address */}
                      <div className="lg:col-span-4 space-y-1 text-sm">
                        <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5 dark:text-slate-400">
                          <MapPin className="w-3.5 h-3.5" />
                          {t.orders.deliveryAddress}
                        </p>
                        {fullBdLocation && (
                          <p className="font-medium text-slate-900 dark:text-slate-100">{fullBdLocation}</p>
                        )}
                        <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-400">
                          {order.address_detail || '—'}
                        </p>
                      </div>

                      {/* Payment & Total */}
                      <div className="lg:col-span-3 space-y-1.5 text-sm lg:text-right">
                        <p className="text-xs font-medium text-slate-500 flex items-center lg:justify-end gap-1.5 dark:text-slate-400">
                          <CreditCard className="w-3.5 h-3.5" />
                          {t.orders.paymentInfo}
                        </p>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {isCod
                            ? t.orders.cod
                            : order.payment_provider || order.payment_method
                              ? `${paymentCategoryLabel ? `${paymentCategoryLabel} · ` : ''}${paymentProviderLabel}`
                              : `${t.orders.advance} (${order.payment_method})`}
                        </p>
                        {!isCod && (order.trx_id || order.sender_phone) && (
                          <div className="text-xs font-mono text-slate-600 space-y-0.5 dark:text-slate-400">
                            {order.trx_id && (
                              <p>
                                {t.orders.trxId}:{' '}
                                <span className="font-semibold text-slate-900 dark:text-slate-100">{order.trx_id}</span>
                              </p>
                            )}
                            {order.sender_phone && (
                              <p>
                                {t.orders.senderPhone}: {order.sender_phone}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="pt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {t.orders.total}: {formatTaka(order.total_amount, lang)}
                        </p>
                      </div>
                    </div>

                    {/* Seller-Only Private Buying Cost & Net Profit Breakdown (NEVER shown to customers or invoices) */}
                    <div
                      style={brandBorderStyle}
                      className="rounded-xl border bg-slate-50/90 p-3.5 space-y-3 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p
                          style={{ color: brandColor }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>সেলার হিসাব (শুধুমাত্র আপনার জন্য)</span>
                        </p>
                        {order.payment_status && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border border-slate-200 bg-white text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300">
                            {order.payment_status === 'fully_paid'
                              ? lang === 'bn' ? 'পরিশোধিত' : 'Fully Paid'
                              : order.payment_status === 'partially_paid'
                                ? lang === 'bn' ? 'আংশিক পরিশোধিত' : 'Partially Paid'
                                : lang === 'bn' ? 'বাকি' : 'Unpaid'}
                          </span>
                        )}
                      </div>

                      {/* Core Price & Profit Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {hasPackageOrder && (
                          <>
                            <div className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between dark:bg-slate-900 dark:border-slate-700">
                              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                পণ্যের আসল মূল্য ({enrichedItems.reduce((s, e) => s + e.realQty, 0)} টি)
                              </p>
                              <p className="font-mono text-sm font-bold text-slate-900 tabular-nums sm:mt-0.5 dark:text-slate-100">
                                {formatTaka(packageOriginalTotal, lang)}
                              </p>
                            </div>
                            {computedPackageDiscount > 0 && (
                              <div className="rounded-lg border border-amber-200/90 bg-amber-50/70 px-3 py-2 flex sm:block items-center justify-between dark:bg-amber-950/30 dark:border-amber-900/60">
                                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                  প্যাকেজ / কম্বো ছাড়
                                </p>
                                <p className="font-mono text-sm font-bold text-amber-700 tabular-nums sm:mt-0.5 dark:text-amber-300">
                                  -{formatTaka(computedPackageDiscount, lang)}
                                </p>
                              </div>
                            )}
                          </>
                        )}

                        <div className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between dark:bg-slate-900 dark:border-slate-700">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            বিক্রয় মূল্য (Selling Subtotal)
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-900 tabular-nums sm:mt-0.5 dark:text-slate-100">
                            {formatTaka(sellingSubtotal, lang)}
                          </p>
                        </div>

                        {orderDiscount > 0 && (
                          <div className="rounded-lg border border-amber-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between dark:bg-slate-900 dark:border-amber-900/60">
                            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              ছাড় / কুপন (Discount / Promo)
                              {order.discount_percent ? ` · ${order.discount_percent}%` : ''}
                            </p>
                            <p className="font-mono text-sm font-bold text-amber-700 tabular-nums sm:mt-0.5 dark:text-amber-400">
                              -{formatTaka(orderDiscount, lang)}
                            </p>
                          </div>
                        )}

                        {orderVat > 0 && (
                          <div className="rounded-lg border border-sky-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between dark:bg-slate-900 dark:border-sky-900/60">
                            <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                              ভ্যাট / ট্যাক্স (VAT / Tax)
                              {order.vat_percent ? ` · ${order.vat_percent}%` : ''}
                            </p>
                            <p className="font-mono text-sm font-bold text-sky-700 tabular-nums sm:mt-0.5 dark:text-sky-400">
                              +{formatTaka(orderVat, lang)}
                            </p>
                          </div>
                        )}

                        <div className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between dark:bg-slate-900 dark:border-slate-700">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            আসল ক্রয়মূল্য (Buying Cost)
                            {enrichedItems.length === 1 && enrichedItems[0].unitCost > 0 && (
                              <span className="block text-[10px] font-mono text-slate-400">
                                {enrichedItems[0].realQty} × {formatTaka(enrichedItems[0].unitCost, lang)}
                              </span>
                            )}
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-700 tabular-nums sm:mt-0.5 dark:text-slate-300">
                            {formatTaka(totalBuyingCost, lang)}
                          </p>
                        </div>

                        <div
                          className={`rounded-lg border px-3 py-2 flex sm:block items-center justify-between ${
                            isProfitPositive
                              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900/70 dark:text-emerald-200'
                              : 'border-rose-200 bg-rose-50/80 text-rose-800 dark:bg-rose-950/30 dark:border-rose-900/70 dark:text-rose-200'
                          }`}
                        >
                          <p className="text-[11px] font-semibold">
                            সব বাদে মোট লাভ (Net Profit)
                          </p>
                          <p
                            className={`font-mono text-sm font-bold tabular-nums sm:mt-0.5 ${
                              isProfitPositive ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {netProfit < 0 ? '-' : ''}
                            {formatTaka(Math.abs(netProfit), lang)}
                          </p>
                        </div>
                      </div>

                      {/* Payment Breakdown & Manual Order Extras */}
                      {(paymentCategoryLabel ||
                        paymentProviderLabel ||
                        order.paid_amount != null ||
                        (order.due_amount ?? 0) > 0 ||
                        order.customer_email ||
                        sellerNoteText ||
                        deliveryZoneSummary) && (
                        <div className="pt-2.5 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs dark:border-slate-700">
                          {(paymentCategoryLabel || paymentProviderLabel) && (
                            <div className="flex items-center justify-between sm:justify-start gap-2">
                              <span className="text-slate-500 dark:text-slate-400">
                                {lang === 'bn' ? 'পেমেন্ট মাধ্যম:' : 'Payment:'}
                              </span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {[paymentCategoryLabel, paymentProviderLabel].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          )}
                          {order.paid_amount != null && (
                            <div className="flex items-center justify-between sm:justify-start gap-2">
                              <span className="text-slate-500 dark:text-slate-400">
                                {lang === 'bn' ? 'পরিশোধিত:' : 'Paid Amount:'}
                              </span>
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                {formatTaka(Number(order.paid_amount), lang)}
                              </span>
                            </div>
                          )}
                          {Number(order.due_amount || 0) > 0 && (
                            <div className="flex items-center justify-between sm:justify-start gap-2">
                              <span className="text-slate-500 dark:text-slate-400">
                                {lang === 'bn' ? 'বাকি:' : 'Due Amount:'}
                              </span>
                              <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                {formatTaka(Number(order.due_amount), lang)}
                              </span>
                            </div>
                          )}
                          {order.customer_email && (
                            <div className="flex items-center justify-between sm:justify-start gap-2">
                              <span className="text-slate-500 dark:text-slate-400">
                                {lang === 'bn' ? 'ইমেইল:' : 'Customer Email:'}
                              </span>
                              <span className="font-medium text-slate-800 dark:text-slate-200 break-all">
                                {order.customer_email}
                              </span>
                            </div>
                          )}
                          {deliveryZoneSummary && (
                            <div className="flex items-start justify-between sm:justify-start gap-2 sm:col-span-2">
                              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                {lang === 'bn' ? 'ডেলিভারি জোন:' : 'Delivery Zone:'}
                              </span>
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {deliveryZoneSummary}
                              </span>
                            </div>
                          )}
                          {sellerNoteText && (
                            <div className="flex items-start justify-between sm:justify-start gap-2 sm:col-span-2">
                              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                {lang === 'bn' ? 'অর্ডার নোট:' : 'Order Notes:'}
                              </span>
                              <span className="font-medium text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                                {sellerNoteText}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Linked Return / Refund Request Card inside Expanded Order */}
                    {showLinkedReturnCard && (
                      <div
                        style={brandBorderStyle}
                        className="rounded-xl border bg-slate-50/70 p-3.5 space-y-2.5 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                              <RotateCcw className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                              <span>
                                {lang === 'bn'
                                  ? 'রিটার্ন / রিফান্ড অনুরোধ'
                                  : 'Return / Refund Request'}
                              </span>
                            </span>
                            {(() => {
                              const typeKey =
                                linkedReturnReq?.request_type ||
                                (order.status === 'refunded' ? 'refund' : 'return_refund');
                              const typeMeta = RETURN_TYPE_META[typeKey];
                              return (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${typeMeta.badgeClass}`}
                                >
                                  {lang === 'bn' ? typeMeta.bn : typeMeta.en}
                                </span>
                              );
                            })()}
                            {(() => {
                              if (linkedReturnReq) {
                                const rStatusMeta = RETURN_STATUS_META[linkedReturnReq.status];
                                return (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${rStatusMeta.badgeClass}`}
                                  >
                                    {lang === 'bn' ? rStatusMeta.bn : rStatusMeta.en}
                                  </span>
                                );
                              }
                              const fallbackStatusMeta = ORDER_STATUS_META[order.status];
                              return (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${fallbackStatusMeta.colorClass}`}
                                >
                                  {lang === 'bn' ? fallbackStatusMeta.bn : fallbackStatusMeta.en}
                                </span>
                              );
                            })()}
                          </div>

                          <button
                            type="button"
                            onClick={() => openReturnReviewSheet(linkedReturnReq, order)}
                            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span>
                              {lang === 'bn' ? 'যাচাই / সিদ্ধান্ত' : 'Review / Action'}
                            </span>
                          </button>
                        </div>

                        {linkedReturnReq ? (
                          <div className="space-y-2">
                            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap dark:text-slate-200">
                              {linkedReturnReq.reason ||
                                (lang === 'bn'
                                  ? 'কোনো লিখিত কারণ দেওয়া হয়নি।'
                                  : 'No written reason provided.')}
                            </p>

                            {(linkedReturnReq.refund_method ||
                              linkedReturnReq.refund_account ||
                              linkedReturnReq.refund_amount != null ||
                              linkedReturnReq.refund_trx_id) && (
                              <div className="flex items-center gap-2 text-xs text-slate-700 flex-wrap dark:text-slate-300">
                                <CreditCard className="w-3.5 h-3.5 text-teal-700 shrink-0 dark:text-teal-400" />
                                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {[
                                    linkedReturnReq.refund_amount != null
                                      ? formatTaka(linkedReturnReq.refund_amount, lang)
                                      : null,
                                    linkedReturnReq.refund_method,
                                    linkedReturnReq.refund_account,
                                    linkedReturnReq.refund_trx_id
                                      ? `TrxID: ${linkedReturnReq.refund_trx_id}`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </div>
                            )}

                            {linkedReturnReq.photos.length > 0 && (
                              <div className="flex items-center gap-2 flex-wrap">
                                {linkedReturnReq.photos.map((photoUrl, idx) => (
                                  <button
                                    key={`${linkedReturnReq.id}-ord-photo-${idx}`}
                                    type="button"
                                    onClick={() => setLightboxPhoto(photoUrl)}
                                    className="group relative w-14 h-14 rounded-lg border border-slate-200 bg-white overflow-hidden cursor-pointer hover:border-teal-500 transition-colors dark:border-slate-700 dark:bg-slate-900"
                                    aria-label={
                                      lang === 'bn' ? 'ছবি বড় করে দেখুন' : 'Zoom proof photo'
                                    }
                                  >
                                    <ResilientProductImage
                                      src={photoUrl}
                                      alt={`Return proof ${idx + 1}`}
                                      iconClassName="w-4 h-4 text-slate-400"
                                    />
                                    <span className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                      <ZoomIn className="w-3.5 h-3.5" />
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {linkedReturnReq.seller_note && (
                              <p className="text-xs text-slate-600 bg-white rounded-lg px-3 py-1.5 border border-slate-200 dark:text-slate-400 dark:bg-slate-900 dark:border-slate-700">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {lang === 'bn' ? 'আপনার নোট: ' : 'Seller Note: '}
                                </span>
                                {linkedReturnReq.seller_note}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {order.status === 'refunded'
                              ? lang === 'bn'
                                ? 'এই অর্ডারটি রিফান্ড সম্পন্ন হিসেবে মার্ক করা আছে। প্রয়োজনে রিভিউ / অ্যাকশন থেকে ক্রেতাকে কনফার্মেশন পাঠান।'
                                : 'This order is marked Refunded. Use Review / Action to send refund details or update the buyer.'
                              : lang === 'bn'
                                ? 'এই অর্ডারটি রিটার্ন হিসেবে মার্ক করা আছে। রিফান্ড সম্পন্ন করতে বা ক্রেতাকে জানাতে Review / Action ব্যবহার করুন।'
                                : 'This order is marked Returned. Use Review / Action to mark it Refunded or notify the customer.'}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Delivered Order -> Product Reviews Section */}
                    {order.status === 'delivered' && (
                      <div className="pt-3 border-t border-slate-100 space-y-2.5 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                            <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                            <span>
                              {lang === 'bn' ? 'প্রোডাক্ট রিভিউ' : 'Product Reviews'} (
                              {matchedOrderReviews.length})
                            </span>
                          </div>

                          {matchedOrderReviews.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReviewsOrderId(reviewsExpanded ? null : order.id)
                              }
                              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-400"
                            >
                              {reviewsExpanded
                                ? lang === 'bn'
                                  ? 'সংক্ষিপ্ত দেখুন'
                                  : 'Show Less'
                                : lang === 'bn'
                                  ? 'সব দেখুন (View All)'
                                  : 'View All'}
                            </button>
                          )}
                        </div>

                        {matchedOrderReviews.length === 0 ? (
                          <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2 dark:text-slate-400 dark:bg-slate-950">
                            {lang === 'bn'
                              ? 'এই অর্ডারের পণ্যে এখনো কোনো রিভিউ আসেনি।'
                              : 'No reviews submitted for these products yet.'}
                          </p>
                        ) : !reviewsExpanded ? (
                          // Initial 1-line compact preview
                          <div
                            onClick={() => setExpandedReviewsOrderId(order.id)}
                            className="flex items-center justify-between gap-3 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-lg px-3 py-2 cursor-pointer transition-colors dark:bg-slate-950"
                          >
                            <div className="min-w-0 flex items-center gap-2 text-xs">
                              <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-600 shrink-0">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                {matchedOrderReviews[0].rating}
                              </span>
                              <span className="font-semibold text-slate-800 shrink-0 dark:text-slate-200">
                                {matchedOrderReviews[0].customer_name}:
                              </span>
                              <span className="text-slate-600 truncate dark:text-slate-400">
                                {matchedOrderReviews[0].comment}
                              </span>
                            </div>
                            <span className="text-[11px] font-semibold text-teal-700 shrink-0 dark:text-teal-400">
                              {lang === 'bn' ? 'উত্তর দিন →' : 'Reply →'}
                            </span>
                          </div>
                        ) : (
                          // Expanded all reviews for this order's products with inline Reply
                          <div className="space-y-2.5 bg-slate-50/70 border border-slate-200 rounded-xl p-3 dark:bg-slate-800/40 dark:border-slate-700">
                            {matchedOrderReviews.map((rev) => {
                              const matchedProd = rev.product_id
                                ? productById.get(rev.product_id)
                                : undefined;
                              const thumb =
                                rev.product_image ||
                                (matchedProd ? getProductImages(matchedProd)[0] : undefined);
                              const prodTitle =
                                rev.product_name || rev.product_title || matchedProd?.title;
                              const isReplying = replyingReviewId === rev.id;

                              return (
                                <div
                                  key={rev.id}
                                  className="bg-white border border-slate-200/90 rounded-xl p-3 space-y-2 dark:bg-slate-900"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800 dark:border-slate-700">
                                        <ResilientProductImage
                                          src={thumb}
                                          alt={prodTitle || 'Product'}
                                          iconClassName="w-3.5 h-3.5 text-slate-400"
                                        />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900 truncate dark:text-slate-100">
                                          {rev.customer_name}
                                          {prodTitle ? ` · ${prodTitle}` : ''}
                                        </p>
                                        <div className="flex items-center gap-1 text-[11px] text-slate-400">
                                          <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                            {rev.rating}
                                          </span>
                                          <span>·</span>
                                          <span className="tabular-nums">
                                            {formatDateTime(rev.created_at, lang)}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                    {!isReplying && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReplyingReviewId(rev.id);
                                          setReplyDraft(rev.seller_reply || '');
                                        }}
                                        className="text-xs font-semibold text-teal-700 hover:underline shrink-0 cursor-pointer dark:text-teal-400"
                                      >
                                        {rev.seller_reply
                                          ? lang === 'bn'
                                            ? 'উত্তর এডিট'
                                            : 'Edit Reply'
                                          : lang === 'bn'
                                            ? 'উত্তর দিন'
                                            : 'Reply'}
                                      </button>
                                    )}
                                  </div>

                                  <p className="text-xs text-slate-700 leading-relaxed dark:text-slate-300">
                                    {rev.comment}
                                  </p>

                                  {rev.seller_reply && !isReplying && (
                                    <p className="text-xs text-teal-800 bg-teal-50/70 rounded-lg p-2 dark:text-teal-300">
                                      <span className="font-semibold">
                                        {lang === 'bn' ? 'আপনার উত্তর: ' : 'Your reply: '}
                                      </span>
                                      {rev.seller_reply}
                                    </p>
                                  )}

                                  {isReplying && (
                                    <div className="flex items-center gap-2 pt-1">
                                      <input
                                        type="text"
                                        value={replyDraft}
                                        onChange={(e) => setReplyDraft(e.target.value)}
                                        placeholder={
                                          lang === 'bn'
                                            ? 'কাস্টমারকে উত্তর লিখুন...'
                                            : 'Write a reply...'
                                        }
                                        className="flex-1 min-w-0 min-h-[36px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:border-slate-700"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReplyingReviewId(null);
                                          setReplyDraft('');
                                        }}
                                        className="min-h-[36px] px-2.5 text-xs text-slate-600 bg-slate-100 rounded-lg cursor-pointer dark:text-slate-400 dark:bg-slate-800"
                                      >
                                        {t.products.cancel}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={savingReplyId === rev.id || !replyDraft.trim()}
                                        onClick={() => handleSaveInlineReviewReply(rev)}
                                        className="inline-flex items-center gap-1 min-h-[36px] px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg cursor-pointer"
                                      >
                                        <Send className="w-3 h-3" />
                                        <span>{lang === 'bn' ? 'পাঠান' : 'Send'}</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={lang === 'bn' ? 'অর্ডার মুছে ফেলবেন?' : 'Delete Order?'}
        message={
          lang === 'bn'
            ? `আপনি কি নিশ্চিতভাবে অর্ডার #${deleteTarget?.order_number || deleteTarget?.id.slice(0, 8)} (${deleteTarget?.customer_name}) ও সংযুক্ত রিটার্ন অনুরোধ/ছবি স্থায়ীভাবে Supabase থেকে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete order #${deleteTarget?.order_number || deleteTarget?.id.slice(0, 8)} (${deleteTarget?.customer_name}) and any linked return proof from Supabase?`
        }
        confirmLabel={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Order'}
        cancelLabel={t.products.cancel}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteReturnTarget)}
        title={lang === 'bn' ? 'রিটার্ন/রিফান্ড অনুরোধ মুছবেন?' : 'Delete Return Request?'}
        message={
          lang === 'bn'
            ? `আপনি কি নিশ্চিতভাবে #${deleteReturnTarget?.order_number || deleteReturnTarget?.id.slice(0, 8)} অনুরোধটি ও প্রমাণ ছবি স্থায়ীভাবে মুছে ফেলতে চান?`
            : `Permanently delete return/refund request #${deleteReturnTarget?.order_number || deleteReturnTarget?.id.slice(0, 8)} and its proof photos?`
        }
        confirmLabel={lang === 'bn' ? 'স্থায়ীভাবে মুছুন' : 'Delete Request'}
        cancelLabel={t.products.cancel}
        loading={deletingReturn}
        onConfirm={handleConfirmDeleteReturnRequest}
        onCancel={() => setDeleteReturnTarget(null)}
      />

      {/* 1-Click Printable Order Invoice & Packing Slip Modal (Portal -> clean 1-page PDF) */}
      {invoiceOrder &&
        createPortal(
          (() => {
            const invItems = Array.isArray(invoiceOrder.items) ? invoiceOrder.items : [];
            const itemsSum = invItems.reduce(
              (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 1),
              0
            );
            const subtotal =
              typeof invoiceOrder.subtotal === 'number' && invoiceOrder.subtotal > 0
                ? invoiceOrder.subtotal
                : itemsSum || invoiceOrder.total_amount;
            const deliveryCharge =
              typeof invoiceOrder.delivery_charge === 'number'
                ? invoiceOrder.delivery_charge
                : Math.max(
                    0,
                    invoiceOrder.total_amount -
                      subtotal -
                      Number(invoiceOrder.tax_amount || 0) +
                      Number(invoiceOrder.discount_amount || 0)
                  );
            const discountAmt = Number(invoiceOrder.discount_amount || 0);
            const taxAmt = Number(invoiceOrder.tax_amount || 0);
            const paidAmt =
              invoiceOrder.paid_amount != null ? Number(invoiceOrder.paid_amount) : null;
            const dueAmt =
              invoiceOrder.due_amount != null ? Number(invoiceOrder.due_amount) : null;
            const invIsCod = (invoiceOrder.payment_method || 'cod').toLowerCase() === 'cod';
            const invCode =
              invoiceOrder.order_number || invoiceOrder.order_code || invoiceOrder.id.slice(0, 8);
            const invLocation = [invoiceOrder.upazila, invoiceOrder.district, invoiceOrder.division]
              .filter(Boolean)
              .join(', ');
            const brandColor = store?.primary_color || '#0F766E';
            const brandText = getContrastTextColor(brandColor);

            return (
              <div
                id="printable-invoice-portal"
                className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-label={lang === 'bn' ? 'অর্ডার ইনভয়েস' : 'Order Invoice'}
                onClick={() => setInvoiceOrder(null)}
              >
                <div
                  id="printable-invoice"
                  className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto dark:bg-slate-900 dark:border-slate-700"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header (Hidden on Print) */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50 print:hidden dark:border-slate-700 dark:bg-slate-950">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!stepBack()) setInvoiceOrder(null);
                        }}
                        aria-label={lang === 'bn' ? 'পিছনে যান' : 'Back'}
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-700 dark:text-slate-300"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate dark:text-slate-100">
                          {lang === 'bn' ? 'ইনভয়েস ও প্যাকিং স্লিপ' : 'Invoice & Packing Slip'}
                        </h2>
                        <p className="text-[11px] font-mono text-slate-500 truncate dark:text-slate-400">#{invCode}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(null)}
                      aria-label="Close invoice"
                      className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer dark:text-slate-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Printable Sheet Body (Customer-facing ONLY — no status badge, no cost/profit) */}
                  <div className="p-5 sm:p-7 space-y-5 max-h-[72vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0 print:space-y-3">
                    {/* Store Brand Header */}
                    <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 print:pb-3 dark:border-slate-700">
                      <div className="flex items-center gap-3 min-w-0">
                        {store?.logo_url && !invoiceLogoFailed ? (
                          <img
                            src={store.logo_url}
                            alt={store.name}
                            referrerPolicy="no-referrer"
                            onError={() => setInvoiceLogoFailed(true)}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 dark:border-slate-700"
                          />
                        ) : (
                          <div
                            className="w-12 h-12 rounded-xl flex items-center justify-center font-display font-bold text-lg shrink-0"
                            style={{ backgroundColor: brandColor, color: brandText }}
                          >
                            {store?.name?.charAt(0)?.toUpperCase() || <Store className="w-5 h-5" />}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-display text-lg font-bold text-slate-900 truncate dark:text-slate-100">
                            {dynamicStoreName}
                          </p>
                          {store?.subdomain && (
                            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              {store.custom_domain || formatStoreSubdomain(store.subdomain, store.name)}
                            </p>
                          )}
                          {store?.whatsapp_number && (
                            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              WhatsApp: {store.whatsapp_number}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'bn' ? 'ইনভয়েস' : 'INVOICE'}
                        </p>
                        <p className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">#{invCode}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {formatDateTime(invoiceOrder.created_at, lang)}
                        </p>
                      </div>
                    </div>

                    {/* Ship To & Payment Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200/80 print:grid-cols-2 print:p-3 print:gap-3 dark:bg-slate-950">
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'bn' ? 'ক্রেতার তথ্য ও ডেলিভারি ঠিকানা' : 'Bill & Ship To'}
                        </p>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{invoiceOrder.customer_name}</p>
                        {invoiceOrder.customer_phone && (
                          <p className="text-xs font-mono text-slate-700 dark:text-slate-300">{invoiceOrder.customer_phone}</p>
                        )}
                        {invLocation && (
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{invLocation}</p>
                        )}
                        {invoiceOrder.address_detail && (
                          <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-400">
                            {invoiceOrder.address_detail}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1 sm:text-right print:text-right">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'bn' ? 'পেমেন্ট বিবরণ' : 'Payment Details'}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {invIsCod
                            ? t.orders.cod
                            : `${t.orders.advance} (${invoiceOrder.payment_method})`}
                        </p>
                        {!invIsCod && invoiceOrder.trx_id && (
                          <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
                            TrxID: <span className="font-semibold">{invoiceOrder.trx_id}</span>
                          </p>
                        )}
                        {!invIsCod && invoiceOrder.sender_phone && (
                          <p className="text-xs font-mono text-slate-600 dark:text-slate-400">
                            {t.orders.senderPhone}: {invoiceOrder.sender_phone}
                          </p>
                        )}
                        <p className="text-xs font-semibold text-teal-700 pt-1 dark:text-teal-400">
                          {invIsCod
                            ? lang === 'bn'
                              ? 'ডেলিভারির সময় সংগ্রহযোগ্য'
                              : 'Amount Due on Delivery'
                            : lang === 'bn'
                              ? 'অ্যাডভান্স পেমেন্ট প্রদত্ত'
                              : 'Paid in Advance'}
                        </p>
                      </div>
                    </div>

                    {/* Line Items Table */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden dark:border-slate-700">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-400">
                            <th className="py-2.5 px-3.5">{lang === 'bn' ? 'পণ্য' : 'Item'}</th>
                            <th className="py-2.5 px-2.5 text-center">{lang === 'bn' ? 'পরিমাণ' : 'Qty'}</th>
                            <th className="py-2.5 px-2.5 text-right">{lang === 'bn' ? 'দর' : 'Price'}</th>
                            <th className="py-2.5 px-3.5 text-right">{lang === 'bn' ? 'মোট' : 'Amount'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                          {invItems.length > 0 ? (
                            invItems.map((it, i) => (
                              <tr key={i}>
                                <td className="py-2.5 px-3.5 print:py-2">
                                  <p className="font-semibold text-slate-900 dark:text-slate-100">{it.title}</p>
                                  {it.variant && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{it.variant}</p>
                                  )}
                                </td>
                                <td className="py-2.5 px-2.5 print:py-2 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {it.quantity}
                                </td>
                                <td className="py-2.5 px-2.5 print:py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {formatTaka(it.price, lang)}
                                </td>
                                <td className="py-2.5 px-3.5 print:py-2 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                  {formatTaka(it.price * it.quantity, lang)}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-4 px-3.5 text-center text-slate-500 dark:text-slate-400">
                                {lang === 'bn' ? 'কোনো পণ্যের বিস্তারিত নেই' : 'No line-item details'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Totals */}
                    <div className="flex justify-end">
                      <div className="w-full sm:w-64 print:w-64 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                          <span className="font-mono tabular-nums">{formatTaka(subtotal, lang)}</span>
                        </div>
                        {taxAmt > 0 && (
                          <div className="flex items-center justify-between text-sky-700">
                            <span>{lang === 'bn' ? 'ভ্যাট / ট্যাক্স' : 'VAT / Tax'}</span>
                            <span className="font-mono tabular-nums">
                              +{formatTaka(taxAmt, lang)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                          <span className="font-mono tabular-nums">
                            {deliveryCharge > 0
                              ? formatTaka(deliveryCharge, lang)
                              : lang === 'bn'
                                ? 'ফ্রি'
                                : 'Free'}
                          </span>
                        </div>
                        {discountAmt > 0 && (
                          <div className="flex items-center justify-between text-emerald-700">
                            <span>{lang === 'bn' ? 'ডিসকাউন্ট' : 'Discount'}</span>
                            <span className="font-mono tabular-nums">
                              -{formatTaka(discountAmt, lang)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900 dark:border-slate-700 dark:text-slate-100">
                          <span>{lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}</span>
                          <span className="font-mono tabular-nums">
                            {formatTaka(invoiceOrder.total_amount, lang)}
                          </span>
                        </div>
                        {paidAmt != null && (
                          <div className="flex items-center justify-between text-emerald-700 font-semibold">
                            <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                            <span className="font-mono tabular-nums">{formatTaka(paidAmt, lang)}</span>
                          </div>
                        )}
                        {dueAmt != null && dueAmt > 0 && (
                          <div className="flex items-center justify-between text-rose-600 font-semibold">
                            <span>{lang === 'bn' ? 'বাকি' : 'Due'}</span>
                            <span className="font-mono tabular-nums">{formatTaka(dueAmt, lang)}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-center text-slate-400 pt-2 border-t border-dashed border-slate-200 dark:border-slate-700">
                      {lang === 'bn'
                        ? `${dynamicStoreName}-এর সাথে কেনাকাটার জন্য ধন্যবাদ!`
                        : `Thank you for shopping with ${dynamicStoreName}!`}
                    </p>
                  </div>

                  {/* Modal Footer Actions (Hidden on Print) */}
                  <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50 print:hidden flex-wrap dark:border-slate-700 dark:bg-slate-950">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyPackingSlip(invoiceOrder)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-700 dark:border-slate-700"
                      >
                        {copiedSlip ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700">
                              {lang === 'bn' ? 'কপি হয়েছে!' : 'Copied!'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'টেক্সট কপি' : 'Copy Slip'}</span>
                          </>
                        )}
                      </button>
                      {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                        <button
                          type="button"
                          onClick={() => handleShareOrPrintOrder(invoiceOrder)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-700 dark:border-slate-700"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'শেয়ার' : 'Share'}</span>
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'প্রিন্ট / PDF সেভ করুন' : 'Print / Save PDF'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* Send to Courier Quick Dispatch Modal */}
      {courierOrder &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setCourierOrder(null)}
          >
            <form
              onSubmit={handleDispatchToCourier}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden dark:bg-slate-900 dark:border-slate-700"
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!stepBack()) setCourierOrder(null);
                    }}
                    aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-700 dark:text-slate-300"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-slate-900 truncate dark:text-slate-100">
                      {lang === 'bn' ? 'কুরিয়ারে পার্সেল পাঠান' : 'Send Order to Courier'}
                    </h2>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      #{courierOrder.order_number || courierOrder.order_code || courierOrder.id.slice(0, 8)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCourierOrder(null)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer dark:text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs space-y-1 dark:bg-slate-950">
                  <p className="font-bold text-slate-900 dark:text-slate-100">{courierOrder.customer_name}</p>
                  {courierOrder.customer_phone && (
                    <p className="font-mono text-slate-600 dark:text-slate-400">{courierOrder.customer_phone}</p>
                  )}
                  <p className="text-slate-600 dark:text-slate-400">
                    {[courierOrder.address_detail, courierOrder.upazila, courierOrder.district, courierOrder.division]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </p>
                  <p className="font-mono font-bold text-teal-700 pt-1 dark:text-teal-400">
                    {(courierOrder.payment_method || 'cod').toLowerCase() === 'cod'
                      ? `COD: ${formatTaka(courierOrder.total_amount, lang)}`
                      : `Paid (${courierOrder.payment_method}) · ${formatTaka(courierOrder.total_amount, lang)}`}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'bn' ? 'কুরিয়ার পার্টনার নির্বাচন করুন' : 'Select Active Courier'}
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {activeCouriers.map((c) => {
                      const active = selectedCourierId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCourierId(c.id)}
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer${
                            active
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Truck className="w-3.5 h-3.5" />
                            <span>{c.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="courier-parcel-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'bn'
                      ? 'কনসাইনমেন্ট / ট্র্যাকিং নোট (ঐচ্ছিক)'
                      : 'Consignment / Tracking Note (Optional)'}
                  </label>
                  <input
                    id="courier-parcel-note"
                    type="text"
                    value={courierNote}
                    onChange={(e) => setCourierNote(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: Parcel ID #SF-10293 বা ফ্র্যাজাইল'
                        : 'e.g., Consignment ID or delivery instruction'
                    }
                    className="w-full min-h-[40px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setCourierOrder(null)}
                  className="min-h-[40px] px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700"
                >
                  {t.products.cancel}
                </button>
                <button
                  type="submit"
                  disabled={courierSending}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>
                    {courierSending
                      ? lang === 'bn'
                        ? 'পাঠানো হচ্ছে...'
                        : 'Dispatching...'
                      : lang === 'bn'
                        ? 'কুরিয়ারে পাঠান ও Shipped করুন'
                        : 'Dispatch & Mark Shipped'}
                  </span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Return Proof Photo Lightbox */}
      {lightboxPhoto &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-slate-950/88 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxPhoto(null)}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!stepBack()) setLightboxPhoto(null);
              }}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
              className="fixed top-4 left-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo"
              className="fixed top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxPhoto}
              alt="Return verification proof"
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl border border-white/10"
            />
          </div>,
          document.body
        )}

      {/* Full-Screen Colorful Manual / POS Create Order Screen */}
      <CreateManualOrderScreen
        open={manualModalOpen}
        storeId={storeId}
        store={store}
        lang={lang}
        products={products}
        existingOrders={orders}
        onClose={() => setManualModalOpen(false)}
        onOrderSaved={(createdOrder, updatedProducts) => {
          onProductsChange?.(updatedProducts);
          onManualOrderCreated?.(createdOrder);
          onOrdersChange([createdOrder, ...orders]);
          setLastCreatedOrder(createdOrder);
          setManualModalOpen(false);
          setSectionTab('orders');
          setBannerMsg(
            lang === 'bn'
              ? `অর্ডার #${createdOrder.order_number || createdOrder.order_code} সফলভাবে সেভ হয়েছে এবং স্টক আপডেট করা হয়েছে।`
              : `Order #${createdOrder.order_number || createdOrder.order_code} saved and inventory updated.`
          );
        }}
        onOpenInvoicePreview={(draftOrSaved) => {
          setCopiedSlip(false);
          setInvoiceOrder(draftOrSaved);
        }}
        onOpenPosReceiptPreview={(draftOrSaved) => {
          setPosReceiptOrder(draftOrSaved);
        }}
      />

      {/* Clean Bright-White Return & Refund Review / Action Bottom Sheet */}
      <ReturnReviewSheet
        open={Boolean(reviewSheetTarget)}
        lang={lang}
        request={reviewSheetTarget?.request ?? null}
        linkedOrder={reviewSheetTarget?.order ?? null}
        submitting={reviewSubmitting}
        errorMsg={reviewError}
        onClose={() => {
          if (!reviewSubmitting) setReviewSheetTarget(null);
        }}
        onZoomPhoto={(url) => setLightboxPhoto(url)}
        onSubmitAction={handleSubmitReturnReviewAction}
      />

      {/* Compact 80mm Thermal POS Receipt Modal */}
      {posReceiptOrder && (
        <PosReceiptModal
          order={posReceiptOrder}
          store={store}
          lang={lang}
          onClose={() => setPosReceiptOrder(null)}
        />
      )}
    </div>
  );
}
