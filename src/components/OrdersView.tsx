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
  Lock,
  MapPin,
  MessageSquare,
  Minus,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Trash2,
  Truck,
  User,
  Wallet,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor } from '../lib/colorUtils';
import {
  COPY,
  formatDateTime,
  formatTaka,
  getPending12hRemaining,
  ORDER_STATUS_META,
} from '../lib/i18n';
import { formatStoreSubdomain } from '../lib/storeUrl';
import {
  createStoreOrder,
  decrementStoreProductsStock,
  deleteStoreOrder,
  formatSupabaseError,
  insertAutomatedSellerOrderMessage,
  insertCustomerStoreNotification,
  saveSellerReviewReply,
  updateOrderStatus,
  updateReturnRequestStatus,
  upsertStoreCustomerFromOrder,
} from '../lib/supabase';
import {
  CourierProviderId,
  getPrimaryProductImage,
  getProductImages,
  getStorefrontSettings,
  Language,
  normalizeCourierConfig,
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
import { CustomSelect } from './CustomSelect';
import { ResilientProductImage } from './ResilientProductImage';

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
}

const COURIER_LABELS: Record<CourierProviderId, { en: string; bn: string }> = {
  steadfast: { en: 'Steadfast Courier', bn: 'Steadfast কুরিয়ার' },
  pathao: { en: 'Pathao Courier', bn: 'Pathao কুরিয়ার' },
  redx: { en: 'RedX', bn: 'RedX কুরিয়ার' },
  paperfly: { en: 'Paperfly', bn: 'Paperfly কুরিয়ার' },
  ecourier: { en: 'eCourier', bn: 'eCourier কুরিয়ার' },
};

type DateFilterKey = 'all' | 'today' | '7d' | '30d';

const ALL_STATUSES: OrderStatus[] = [
  'pending_12h',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

const STATUS_DOT_CLASS: Record<OrderStatus, string> = {
  pending_12h: 'bg-amber-500',
  confirmed: 'bg-blue-500',
  packed: 'bg-indigo-500',
  shipped: 'bg-purple-500',
  delivered: 'bg-emerald-500',
  cancelled: 'bg-rose-500',
  returned: 'bg-slate-500',
};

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
        title: `অর্ডার কনফার্ম হয়েছে (${orderCode})`,
        message: `${shop} আপনার অর্ডার ${orderCode} কনফার্ম করেছে।`,
      };
    case 'packed':
      return {
        title: `অর্ডার প্যাক করা হয়েছে (${orderCode})`,
        message: `${shop}-এ আপনার অর্ডার ${orderCode} প্যাকিং সম্পন্ন হয়েছে।`,
      };
    case 'shipped':
      return {
        title: `অর্ডার ডেলিভারিতে পাঠানো হয়েছে (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode} কুরিয়ারে পাঠানো হয়েছে।`,
      };
    case 'delivered':
      return {
        title: `অর্ডার ডেলিভারি সম্পন্ন (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode} সফলভাবে ডেলিভারি হয়েছে। রিভিউ দিতে ভুলবেন না!`,
      };
    case 'cancelled':
      return {
        title: `অর্ডার বাতিল করা হয়েছে (${orderCode})`,
        message: `দুঃখিত, আপনার অর্ডার ${orderCode} বাতিল করা হয়েছে।`,
      };
    case 'returned':
      return {
        title: `অর্ডার রিটার্ন আপডেট (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode} রিটার্ন হিসেবে মার্ক করা হয়েছে।`,
      };
    default:
      return {
        title: `অর্ডার স্ট্যাটাস আপডেট (${orderCode})`,
        message: `আপনার অর্ডার ${orderCode}-এর স্ট্যাটাস আপডেট হয়েছে।`,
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
}: OrdersViewProps) {
  const t = COPY[lang];
  const { stepBack } = useBackNav();

  const dynamicStoreName =
    (store?.name || formatStoreSubdomain(store?.subdomain, '') || 'Store').trim();

  const [sectionTab, setSectionTab] = useState<'orders' | 'returns'>('orders');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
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

  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);
  const [invoiceLogoFailed, setInvoiceLogoFailed] = useState(false);

  // Send to Courier Modal state
  const [courierOrder, setCourierOrder] = useState<OrderRecord | null>(null);
  const [selectedCourierId, setSelectedCourierId] = useState<CourierProviderId>('steadfast');
  const [courierNote, setCourierNote] = useState('');
  const [courierSending, setCourierSending] = useState(false);

  // Return Requests state
  const [returnUpdatingId, setReturnUpdatingId] = useState<string | null>(null);
  const [returnSellerNotes, setReturnSellerNotes] = useState<Record<string, string>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Manual / Walk-in / Phone Order (POS & Offline Sales) modal state
  type ManualOrderSource = 'walk_in' | 'phone_inbox' | 'relative_special';
  type ManualPaymentMethod = 'Cash' | 'bKash' | 'Nagad' | 'Due / Unpaid';
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualOrderSource, setManualOrderSource] = useState<ManualOrderSource>('walk_in');
  const [manualProductSearch, setManualProductSearch] = useState('');
  const [manualCartQty, setManualCartQty] = useState<Record<string, number>>({});
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualCustomerPhone, setManualCustomerPhone] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [manualDeliveryKey, setManualDeliveryKey] = useState<string>('pickup');
  const [manualDeliveryFeeInput, setManualDeliveryFeeInput] = useState<string>('0');
  const [manualDiscountInput, setManualDiscountInput] = useState<string>('0');
  const [manualPaymentMethod, setManualPaymentMethod] = useState<ManualPaymentMethod>('Cash');
  const [manualInitialStatus, setManualInitialStatus] = useState<'delivered' | 'confirmed'>(
    'delivered'
  );
  const [manualSaving, setManualSaving] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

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

  // Step-by-step Back Navigation layers
  useBackLayer(Boolean(expandedOrderId), () => {
    setExpandedOrderId(null);
    setExpandedReviewsOrderId(null);
  });
  useBackLayer(Boolean(expandedReviewsOrderId), () => setExpandedReviewsOrderId(null));
  useBackLayer(Boolean(longPressedOrderId), () => setLongPressedOrderId(null));
  useBackLayer(Boolean(invoiceOrder), () => setInvoiceOrder(null));
  useBackLayer(Boolean(courierOrder), () => setCourierOrder(null));
  useBackLayer(Boolean(lightboxPhoto), () => setLightboxPhoto(null));
  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null));
  useBackLayer(manualModalOpen, () => setManualModalOpen(false));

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

  const pendingReturnCount = useMemo(
    () => returnRequests.filter((r) => r.status === 'pending').length,
    [returnRequests]
  );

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

  const resolveProductForItem = (item: OrderItem): ProductRecord | undefined => {
    if (item.product_id) {
      const byId = productById.get(item.product_id);
      if (byId) return byId;
    }
    const cleanTitle = (item.title || '').trim().toLowerCase();
    if (cleanTitle) return productByTitle.get(cleanTitle);
    return undefined;
  };

  const resolveItemThumbnail = (item: OrderItem): string | undefined => {
    const prod = resolveProductForItem(item);
    return (
      item.thumbnail_url ||
      item.image ||
      item.image_url ||
      getPrimaryProductImage(prod) ||
      undefined
    );
  };

  const statusSelectOptions = useMemo(
    () =>
      ALL_STATUSES.map((st) => ({
        value: st,
        label: lang === 'bn' ? ORDER_STATUS_META[st].bn : ORDER_STATUS_META[st].en,
        dotClass: STATUS_DOT_CLASS[st],
      })),
    [lang]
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

  const dateFilteredOrders = useMemo(() => {
    if (hasCustomDateRange) {
      let sBound = startDate ? new Date(`${startDate}T00:00:00`) : null;
      let eBound = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
      if (sBound && eBound && sBound > eBound) {
        sBound = new Date(`${endDate}T00:00:00`);
        eBound = new Date(`${startDate}T23:59:59.999`);
      }
      return orders.filter((o) => {
        const dt = new Date(o.created_at);
        if (Number.isNaN(dt.getTime())) return false;
        if (sBound && dt < sBound) return false;
        if (eBound && dt > eBound) return false;
        return true;
      });
    }
    if (!dateCutoff) return orders;
    return orders.filter((o) => new Date(o.created_at) >= dateCutoff);
  }, [orders, hasCustomDateRange, startDate, endDate, dateCutoff]);

  const countsByStatus = useMemo(() => {
    const map: Record<string, number> = { all: dateFilteredOrders.length };
    for (const s of ALL_STATUSES) map[s] = 0;
    for (const o of dateFilteredOrders) {
      map[o.status] = (map[o.status] || 0) + 1;
    }
    return map;
  }, [dateFilteredOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateFilteredOrders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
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
        title: notif.title,
        message: notif.message,
        type: 'order',
      });
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteStoreOrder(storeId, deleteTarget.id);
      onOrdersChange(orders.filter((o) => o.id !== deleteTarget.id));
      if (expandedOrderId === deleteTarget.id) setExpandedOrderId(null);
      if (longPressedOrderId === deleteTarget.id) setLongPressedOrderId(null);
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setDeleting(false);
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
      setErrorMsg(formatSupabaseError(err, lang));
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
        title: `${providerMeta.en} — #${orderCode}`,
        message: `${dynamicStoreName} আপনার অর্ডার #${orderCode} ${providerMeta.en}-এর মাধ্যমে ডেলিভারিতে পাঠিয়েছে${trackingInfo}।`,
        type: 'order',
      });

      void insertAutomatedSellerOrderMessage({
        store_id: storeId,
        customer_name: updated.customer_name,
        customer_phone: updated.customer_phone || updated.sender_phone || null,
        order_id: updated.id,
        message: `আপনার অর্ডার #${orderCode} ${providerMeta.en}-এ বুকিং করা হয়েছে${trackingInfo}। শীঘ্রই ডেলিভারিম্যান যোগাযোগ করবে।`,
      });

      setCourierOrder(null);
      setCourierNote('');
      setBannerMsg(
        lang === 'bn'
          ? `অর্ডার #${orderCode} ${providerMeta.bn}-এ পাঠানো হয়েছে এবং Shipped হিসেবে আপডেট হয়েছে!`
          : `Order #${orderCode} dispatched via ${providerMeta.en} and marked Shipped!`
      );
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setCourierSending(false);
    }
  };

  const handleUpdateReturnStatus = async (
    req: ReturnRequestRecord,
    nextStatus: ReturnRequestStatus
  ) => {
    if (returnUpdatingId) return;
    setReturnUpdatingId(req.id);
    setErrorMsg(null);
    setBannerMsg(null);
    const note = (returnSellerNotes[req.id] || '').trim();
    const orderCode = req.order_number || req.order_id?.slice(0, 8) || req.id.slice(0, 8);

    try {
      const updatedReq = await updateReturnRequestStatus(storeId, req.id, nextStatus, note);
      onReturnRequestsChange?.(
        returnRequests.map((r) => (r.id === req.id ? updatedReq : r))
      );

      if (nextStatus === 'approved' && req.order_id) {
        const matchedOrder = orders.find((o) => o.id === req.order_id);
        if (matchedOrder && matchedOrder.status !== 'returned') {
          try {
            const updatedOrder = await updateOrderStatus(storeId, matchedOrder.id, 'returned');
            onOrdersChange(orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)));
          } catch {
            // Keep return request approval even if order status update fails
          }
        }
      }

      void insertCustomerStoreNotification({
        store_id: storeId,
        customer_phone: req.customer_phone || null,
        title:
          nextStatus === 'approved'
            ? lang === 'bn'
              ? `রিটার্ন অনুরোধ অনুমোদিত হয়েছে (#${orderCode})`
              : `Return Request Approved (#${orderCode})`
            : lang === 'bn'
              ? `রিটার্ন অনুরোধ বাতিল হয়েছে (#${orderCode})`
              : `Return Request Rejected (#${orderCode})`,
        message:
          nextStatus === 'approved'
            ? `${dynamicStoreName} আপনার রিটার্ন/রিফান্ড অনুরোধ (#${orderCode}) অনুমোদন করেছে।${note ? ` নোট: ${note}` : ''}`
            : `${dynamicStoreName} আপনার রিটার্ন অনুরোধ (#${orderCode}) গ্রহণ করেনি।${note ? ` কারণ: ${note}` : ''}`,
        type: 'order',
      });

      setBannerMsg(
        nextStatus === 'approved'
          ? lang === 'bn'
            ? `রিটার্ন অনুরোধ (#${orderCode}) অনুমোদিত হয়েছে।`
            : `Return request (#${orderCode}) approved.`
          : lang === 'bn'
            ? `রিটার্ন অনুরোধ (#${orderCode}) প্রত্যাখ্যান করা হয়েছে।`
            : `Return request (#${orderCode}) rejected.`
      );
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setReturnUpdatingId(null);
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

  const storefrontDeliveryConfig = useMemo(
    () =>
      store
        ? getStorefrontSettings(store)
        : {
            delivery_inside_dhaka: 60,
            delivery_outside_dhaka: 120,
            custom_delivery_areas: [] as Array<{ area: string; charge: number }>,
          },
    [store]
  );

  const manualDeliveryOptions = useMemo(() => {
    const insideFee = Math.max(0, Number(storefrontDeliveryConfig.delivery_inside_dhaka ?? 60));
    const outsideFee = Math.max(0, Number(storefrontDeliveryConfig.delivery_outside_dhaka ?? 120));
    const customAreas = Array.isArray(storefrontDeliveryConfig.custom_delivery_areas)
      ? storefrontDeliveryConfig.custom_delivery_areas
      : [];

    const options: Array<{
      key: string;
      labelEn: string;
      labelBn: string;
      charge: number;
      areaName: string;
    }> = [
      {
        key: 'pickup',
        labelEn: 'In-Shop Pickup',
        labelBn: 'দোকান থেকে পিকআপ',
        charge: 0,
        areaName: 'In-Shop Pickup',
      },
      {
        key: 'inside_dhaka',
        labelEn: 'Inside Dhaka',
        labelBn: 'ঢাকার ভেতরে',
        charge: insideFee,
        areaName: 'Dhaka',
      },
      {
        key: 'outside_dhaka',
        labelEn: 'Outside Dhaka',
        labelBn: 'ঢাকার বাইরে',
        charge: outsideFee,
        areaName: 'Outside Dhaka',
      },
      ...customAreas.map((item, idx) => ({
        key: `custom:${idx}:${item.area}`,
        labelEn: item.area,
        labelBn: item.area,
        charge: Math.max(0, Number(item.charge || 0)),
        areaName: item.area,
      })),
    ];

    return options;
  }, [storefrontDeliveryConfig]);

  const manualFilteredProducts = useMemo(() => {
    const q = manualProductSearch.trim().toLowerCase();
    const list = products.slice().sort((a, b) => {
      const aQty = manualCartQty[a.id] || 0;
      const bQty = manualCartQty[b.id] || 0;
      if (aQty > 0 && bQty === 0) return -1;
      if (bQty > 0 && aQty === 0) return 1;
      return a.title.localeCompare(b.title);
    });
    if (!q) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
    );
  }, [products, manualProductSearch, manualCartQty]);

  const manualSelectedLines = useMemo(() => {
    const lines: Array<{ product: ProductRecord; quantity: number; unitPrice: number; unitCost: number }> =
      [];
    for (const p of products) {
      const qty = Math.max(0, Math.floor(manualCartQty[p.id] || 0));
      if (qty <= 0) continue;
      const unitPrice = Number(p.selling_price ?? p.price ?? 0);
      const unitCost = Number(
        p.cost_price ?? p.buying_price ?? p.purchase_price ?? p.cost ?? 0
      );
      lines.push({
        product: p,
        quantity: qty,
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
        unitCost: Number.isFinite(unitCost) ? unitCost : 0,
      });
    }
    return lines;
  }, [products, manualCartQty]);

  const manualTotals = useMemo(() => {
    const subtotal = manualSelectedLines.reduce(
      (sum, line) => sum + line.unitPrice * line.quantity,
      0
    );
    const totalBuyingCost = manualSelectedLines.reduce(
      (sum, line) => sum + line.unitCost * line.quantity,
      0
    );
    const totalUnits = manualSelectedLines.reduce((sum, line) => sum + line.quantity, 0);
    const discount = Math.max(0, Number(manualDiscountInput || 0) || 0);
    const deliveryFee = Math.max(0, Number(manualDeliveryFeeInput || 0) || 0);
    const grandTotal = Math.max(0, subtotal - discount + deliveryFee);
    const netProfit = subtotal - totalBuyingCost - discount;
    return {
      subtotal,
      totalBuyingCost,
      totalUnits,
      discount,
      deliveryFee,
      grandTotal,
      netProfit,
    };
  }, [manualSelectedLines, manualDiscountInput, manualDeliveryFeeInput]);

  const openManualOrderModal = () => {
    setManualOrderSource('walk_in');
    setManualProductSearch('');
    setManualCartQty({});
    setManualCustomerName('');
    setManualCustomerPhone('');
    setManualAddress('');
    setManualDeliveryKey('pickup');
    setManualDeliveryFeeInput('0');
    setManualDiscountInput('0');
    setManualPaymentMethod('Cash');
    setManualInitialStatus('delivered');
    setManualError(null);
    setManualModalOpen(true);
  };

  const handleManualSourceSelect = (nextSource: ManualOrderSource) => {
    setManualOrderSource(nextSource);
    setManualError(null);
    if (nextSource === 'phone_inbox') {
      const insideOpt = manualDeliveryOptions.find((o) => o.key === 'inside_dhaka');
      setManualDeliveryKey('inside_dhaka');
      setManualDeliveryFeeInput(String(insideOpt?.charge ?? 60));
      setManualInitialStatus('confirmed');
    } else {
      setManualDeliveryKey('pickup');
      setManualDeliveryFeeInput('0');
      setManualInitialStatus('delivered');
    }
  };

  const handleManualDeliverySelect = (key: string) => {
    setManualDeliveryKey(key);
    setManualError(null);
    const opt = manualDeliveryOptions.find((o) => o.key === key);
    if (opt) {
      setManualDeliveryFeeInput(String(opt.charge));
    }
  };

  const adjustManualQty = (product: ProductRecord, delta: number) => {
    const maxStock = Math.max(0, Math.floor(Number(product.stock ?? 0)));
    setManualCartQty((prev) => {
      const current = prev[product.id] || 0;
      const next = Math.max(0, Math.min(maxStock, current + delta));
      if (next === 0) {
        if (!(product.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      }
      return { ...prev, [product.id]: next };
    });
    setManualError(null);
  };

  const generateManualOrderCode = (isPickup: boolean): string => {
    const prefix = isPickup ? 'POS' : 'ORD';
    const existingCodes = new Set(
      orders.map((o) => String(o.order_number || o.order_code || '').toUpperCase())
    );
    for (let i = 0; i < 20; i++) {
      const num = 1000 + Math.floor(Math.random() * 9000);
      const candidate = `${prefix}-${num}`;
      if (!existingCodes.has(candidate)) return candidate;
    }
    return `${prefix}-${Date.now().toString().slice(-5)}`;
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manualSaving) return;

    if (manualSelectedLines.length === 0) {
      setManualError(
        lang === 'bn'
          ? 'অর্ডার তৈরি করতে অন্তত ১টি প্রোডাক্ট বাছাই করুন।'
          : 'Select at least one product to create the order.'
      );
      return;
    }

    const isPickup = manualDeliveryKey === 'pickup';
    const cleanPhone = manualCustomerPhone.trim();
    if (!isPickup && !cleanPhone) {
      setManualError(
        lang === 'bn'
          ? 'ডেলিভারি অর্ডারের জন্য কাস্টমারের মোবাইল নম্বর দিন।'
          : 'Customer phone number is required for delivery orders.'
      );
      return;
    }

    const selectedArea = manualDeliveryOptions.find((o) => o.key === manualDeliveryKey);
    const cleanName =
      manualCustomerName.trim() ||
      (lang === 'bn' ? 'দোকানের ক্রেতা' : 'Walk-in Customer');
    const cleanAddress =
      manualAddress.trim() ||
      (isPickup
        ? lang === 'bn'
          ? 'দোকান থেকে সরাসরি ক্রয় (Walk-in)'
          : 'In-Shop Walk-in Pickup'
        : '');

    const orderItems: OrderItem[] = manualSelectedLines.map(({ product, quantity, unitPrice }) => {
      const thumb = getPrimaryProductImage(product) || null;
      return {
        product_id: product.id,
        title: product.title,
        thumbnail_url: thumb,
        image: thumb,
        image_url: thumb,
        quantity,
        price: unitPrice,
      };
    });

    const orderCode = generateManualOrderCode(isPickup);
    const divisionLabel = isPickup
      ? 'In-Shop Pickup'
      : selectedArea?.key === 'inside_dhaka'
        ? 'Dhaka'
        : selectedArea?.areaName || 'Bangladesh';
    const districtLabel = isPickup ? '' : selectedArea?.areaName || '';

    setManualSaving(true);
    setManualError(null);

    try {
      const createdOrder = await createStoreOrder(storeId, {
        order_code: orderCode,
        order_number: orderCode,
        customer_name: cleanName,
        customer_phone: cleanPhone,
        division: divisionLabel,
        district: districtLabel,
        upazila: '',
        address_detail: cleanAddress,
        delivery_address: [cleanAddress, districtLabel].filter(Boolean).join(', ') || cleanAddress,
        items: orderItems,
        subtotal: manualTotals.subtotal,
        delivery_charge: manualTotals.deliveryFee,
        discount_amount: manualTotals.discount,
        grand_total: manualTotals.grandTotal,
        total_amount: manualTotals.grandTotal,
        payment_method: manualPaymentMethod,
        status: manualInitialStatus,
        order_source: manualOrderSource,
      });

      const updatedProducts = await decrementStoreProductsStock(
        storeId,
        manualSelectedLines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        products
      );
      onProductsChange?.(updatedProducts);

      if (cleanPhone) {
        void upsertStoreCustomerFromOrder(storeId, {
          full_name: cleanName,
          phone: cleanPhone,
          address: cleanAddress || null,
          district: districtLabel || null,
        });
      }

      onManualOrderCreated?.(createdOrder);
      onOrdersChange([createdOrder, ...orders]);
      setManualModalOpen(false);
      setSectionTab('orders');
      setBannerMsg(
        lang === 'bn'
          ? `অর্ডার #${createdOrder.order_number || orderCode} সফলভাবে তৈরি হয়েছে এবং স্টক আপডেট করা হয়েছে।`
          : `Manual order #${createdOrder.order_number || orderCode} created and stock updated.`
      );
    } catch (err) {
      setManualError(formatSupabaseError(err, lang));
    } finally {
      setManualSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            {t.orders.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {sectionTab === 'returns'
              ? lang === 'bn'
                ? 'কাস্টমারদের পাঠানো রিটার্ন ও রিফান্ড অনুরোধ, কারণ এবং ছবি যাচাই করে সিদ্ধান্ত নিন'
                : 'Review customer return & refund reasons, inspect photos, and approve or reject requests'
              : lang === 'bn'
                ? 'যেকোনো অর্ডারে ক্লিক করে বিস্তারিত দেখুন · মুছতে চাইলে চেপে ধরে রাখুন'
                : 'Tap any order row to view details · Press & hold row to delete'}
          </p>
        </div>

        {/* Orders vs Return Requests Top Switcher + Square "+" Button + Date Filter */}
        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <div className="flex items-center gap-2 flex-nowrap">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
              <button
                type="button"
                onClick={() => setSectionTab('orders')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  sectionTab === 'orders'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'অর্ডার' : 'Orders'}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {orders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSectionTab('returns')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  sectionTab === 'returns'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'রিটার্ন অনুরোধ' : 'Return Requests'}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {pendingReturnCount}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={openManualOrderModal}
              title={
                lang === 'bn'
                  ? 'নতুন অফলাইন / দোকান অর্ডার'
                  : 'Create Manual / Walk-in Order'
              }
              aria-label={
                lang === 'bn'
                  ? 'নতুন অফলাইন / দোকান অর্ডার'
                  : 'Create Manual Order'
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
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-xs">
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
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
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
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {sectionTab === 'returns' ? (
        returnRequestsTableMissing ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <RotateCcw className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-900">
              {lang === 'bn' ? 'রিটার্ন রিকোয়েস্ট ইনবক্স প্রস্তুত' : 'Return Requests Ready'}
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {lang === 'bn'
                ? 'কাস্টমাররা স্টোরফ্রন্ট থেকে কোনো পণ্যের রিটার্ন বা রিফান্ড আবেদন করলেই এখানে ছবি ও কারণসহ দেখাবে।'
                : 'When shoppers submit a return or refund request from your storefront, their reason and verification photos will appear here.'}
            </p>
          </div>
        ) : returnRequests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <RotateCcw className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-900">
              {lang === 'bn' ? 'এখনো কোনো রিটার্ন অনুরোধ আসেনি' : 'No return requests yet'}
            </p>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              {lang === 'bn'
                ? 'কোনো ক্রেতা রিটার্ন/রিফান্ড আবেদন করলে এখানে বিস্তারিত ও ছবি দেখা যাবে।'
                : 'Any return or refund request submitted by customers will sync here automatically.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {returnRequests.map((req) => {
              const reqCode = req.order_number || req.order_id?.slice(0, 8) || req.id.slice(0, 8);
              const isPending = req.status === 'pending';
              const isBusy = returnUpdatingId === req.id;

              return (
                <div
                  key={req.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-slate-900">
                          #{reqCode}
                        </span>
                        <span className="text-sm font-semibold text-slate-800">
                          {req.customer_name}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border ${
                            req.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : req.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-[#EF4444] text-white border-[#EF4444]'
                          }`}
                        >
                          {req.status === 'approved'
                            ? lang === 'bn'
                              ? 'অনুমোদিত'
                              : 'Approved'
                            : req.status === 'rejected'
                              ? lang === 'bn'
                                ? 'বাতিল'
                                : 'Rejected'
                              : lang === 'bn'
                                ? 'অপেক্ষমাণ'
                                : 'Pending Review'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                        {req.customer_phone && (
                          <a
                            href={`tel:${req.customer_phone}`}
                            className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 hover:underline"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{req.customer_phone}</span>
                          </a>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{formatDateTime(req.created_at, lang)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Customer's Written Reason */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {lang === 'bn' ? 'ক্রেতার রিটার্ন কারণ' : 'Customer Return Reason'}
                    </p>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                      {req.reason || (lang === 'bn' ? 'কোনো লিখিত কারণ দেওয়া হয়নি।' : 'No written reason provided.')}
                    </p>
                  </div>

                  {/* Multi-angle Photo Verification */}
                  {req.photos.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {lang === 'bn'
                          ? `যাচাইকরণ ছবি (${req.photos.length}টি)`
                          : `Verification Photos (${req.photos.length})`}
                      </p>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {req.photos.map((photoUrl, idx) => (
                          <button
                            key={`${req.id}-photo-${idx}`}
                            type="button"
                            onClick={() => setLightboxPhoto(photoUrl)}
                            className="group relative w-20 h-20 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden cursor-pointer hover:border-teal-500 transition-colors"
                            aria-label={lang === 'bn' ? 'ছবি বড় করে দেখুন' : 'Zoom verification photo'}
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
                    </div>
                  )}

                  {req.seller_note && !isPending && (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                      <span className="font-semibold">
                        {lang === 'bn' ? 'আপনার নোট: ' : 'Seller Note: '}
                      </span>
                      {req.seller_note}
                    </p>
                  )}

                  {isPending && (
                    <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <input
                        type="text"
                        value={returnSellerNotes[req.id] ?? ''}
                        onChange={(e) =>
                          setReturnSellerNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder={
                          lang === 'bn'
                            ? 'ঐচ্ছিক নোট লিখুন (যেমন: কুরিয়ারে পিকআপ হবে)...'
                            : 'Optional note to customer (e.g., pickup schedule or reason)...'
                        }
                        className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateReturnStatus(req, 'rejected')}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'প্রত্যাখ্যান (Reject)' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateReturnStatus(req, 'approved')}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn'
                              ? 'রিটার্ন/রিফান্ড অনুমোদন'
                              : 'Approve Return/Refund'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <>
          {/* Start Date & End Date Filter Bar */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-2.5 sm:p-3 shadow-xs flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="grid grid-cols-2 gap-2.5 flex-1">
              <label
                htmlFor="orders-start-date"
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/15 transition-all cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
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
                    className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
                  />
                </span>
              </label>

              <label
                htmlFor="orders-end-date"
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-teal-400 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/15 transition-all cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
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
                    className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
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
                className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 border border-slate-200/80 hover:border-rose-200 rounded-xl active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'মুছুন' : 'Clear'}</span>
              </button>
            )}
          </div>

          {/* Status Filter Bar + Search */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{t.orders.all}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold bg-[#EF4444] text-white leading-none">
                  {countsByStatus.all}
                </span>
              </button>
              {ALL_STATUSES.map((status) => {
                const meta = ORDER_STATUS_META[status];
                const count = countsByStatus[status] || 0;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === status
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{lang === 'bn' ? meta.bn : meta.en}</span>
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
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          {/* Compact Line-by-Line Orders List */}
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="p-4 flex items-center justify-between gap-3 animate-pulse">
                  <div className="h-4 w-48 bg-slate-200/80 rounded" />
                  <div className="h-4 w-24 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900">{t.orders.emptyTitle}</p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">{t.orders.emptyDesc}</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 shadow-2xs">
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
              items.length === 1 ? resolveItemThumbnail(items[0]) : undefined;

            const isExpanded = expandedOrderId === order.id;
            const isLongPressed = longPressedOrderId === order.id;
            const matchedOrderReviews =
              isExpanded && order.status === 'delivered' ? getReviewsForOrder(order) : [];
            const reviewsExpanded = expandedReviewsOrderId === order.id;

            // Seller-only private cost & profit math (never exposed to customer storefront or invoice)
            const itemsSellingSum = items.reduce(
              (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 1),
              0
            );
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
            const totalBuyingCost = items.reduce((sum, it) => {
              const prod = resolveProductForItem(it);
              const unitCost = Number(
                prod?.cost_price || prod?.buying_price || prod?.purchase_price || prod?.cost || 0
              );
              return sum + (Number.isFinite(unitCost) ? unitCost : 0) * Number(it.quantity || 1);
            }, 0);
            const orderDiscount = Number(order.discount_amount || 0);
            const netProfit = sellingSubtotal - orderDiscount - totalBuyingCost;
            const isProfitPositive = netProfit >= 0;

            return (
              <div
                key={order.id}
                className={`transition-colors ${
                  isLongPressed ? 'bg-rose-50/70' : isExpanded ? 'bg-slate-50/60' : 'hover:bg-slate-50/70'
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
                        className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center shrink-0"
                        title={
                          lang === 'bn'
                            ? `${items.length}টি আলাদা পণ্য`
                            : `${items.length} cart items`
                        }
                      >
                        <ShoppingCart className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                        <ResilientProductImage
                          src={singleItemThumb}
                          alt={items[0]?.title || orderCode}
                          iconClassName="w-4 h-4 text-slate-400"
                        />
                      </div>
                    )}

                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 shrink-0">
                      #{orderCode}
                    </span>
                    <span className="font-semibold text-xs sm:text-sm text-slate-800 truncate max-w-[95px] sm:max-w-[155px]">
                      {order.customer_name}
                    </span>
                    <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-500 truncate flex-1 min-w-0">
                      {itemSummary}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {pending12h && (
                      <span
                        className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold tabular-nums rounded-md border whitespace-nowrap ${
                          pending12h.isUrgent
                            ? 'text-rose-700 bg-rose-50 border-rose-200'
                            : 'text-amber-700 bg-amber-50 border-amber-200'
                        }`}
                        title={pending12h.label}
                      >
                        <Clock className="w-3 h-3" />
                        {pending12h.compactLabel}
                      </span>
                    )}
                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 tabular-nums">
                      {formatTaka(order.total_amount, lang)}
                    </span>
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
                  <div className="px-4 py-2.5 bg-rose-50 border-y border-rose-200 flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-rose-800">
                      {lang === 'bn'
                        ? `অর্ডার #${orderCode} মুছে ফেলতে চান?`
                        : `Delete order #${orderCode}?`}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLongPressedOrderId(null)}
                        className="min-h-[32px] px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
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
                  <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-200/80 bg-white space-y-4">
                    {/* Meta + Status Selector + Invoice Button */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5 text-xs text-slate-500 flex-wrap">
                        {order.customer_phone && (
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 hover:underline"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {order.customer_phone}
                          </a>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formatDateTime(order.created_at, lang)}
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
                        <CustomSelect
                          ariaLabel={t.orders.updateStatus}
                          value={order.status}
                          disabled={updatingId === order.id}
                          options={statusSelectOptions}
                          onChange={(nextStatus) =>
                            handleStatusChange(order.id, nextStatus as OrderStatus)
                          }
                          align="right"
                          className="min-w-[148px]"
                          buttonClassName="min-h-[38px] rounded-lg"
                        />
                        {order.status === 'confirmed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setCopiedSlip(false);
                                setInvoiceOrder(order);
                              }}
                              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg active:scale-[0.96] transition-all cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'ইনভয়েস / প্রিন্ট' : 'Invoice'}</span>
                            </button>

                            {activeCouriers.length > 0 && (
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
                        {items.length > 0 ? (
                          items.map((item, idx) => {
                            const itemThumb = resolveItemThumbnail(item);
                            return (
                              <div key={idx} className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                  <ResilientProductImage
                                    src={itemThumb}
                                    alt={item.title}
                                    iconClassName="w-4 h-4 text-slate-400"
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-slate-900 truncate">
                                    {item.title}
                                  </p>
                                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                                    {item.quantity} × {formatTaka(item.price, lang)}
                                    {item.variant ? ` · ${item.variant}` : ''}
                                  </p>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <p className="text-xs text-slate-500">
                            {lang === 'bn' ? 'অর্ডার আইটেম বিস্তারিত নেই' : 'No line-item details'}
                          </p>
                        )}
                      </div>

                      {/* BD Delivery Address */}
                      <div className="lg:col-span-4 space-y-1 text-sm">
                        <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />
                          {t.orders.deliveryAddress}
                        </p>
                        {fullBdLocation && (
                          <p className="font-medium text-slate-900">{fullBdLocation}</p>
                        )}
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {order.address_detail || '—'}
                        </p>
                      </div>

                      {/* Payment & Total */}
                      <div className="lg:col-span-3 space-y-1.5 text-sm lg:text-right">
                        <p className="text-xs font-medium text-slate-500 flex items-center lg:justify-end gap-1.5">
                          <CreditCard className="w-3.5 h-3.5" />
                          {t.orders.paymentInfo}
                        </p>
                        <p className="font-semibold text-slate-900">
                          {isCod ? t.orders.cod : `${t.orders.advance} (${order.payment_method})`}
                        </p>
                        {!isCod && (order.trx_id || order.sender_phone) && (
                          <div className="text-xs font-mono text-slate-600 space-y-0.5">
                            {order.trx_id && (
                              <p>
                                {t.orders.trxId}:{' '}
                                <span className="font-semibold text-slate-900">{order.trx_id}</span>
                              </p>
                            )}
                            {order.sender_phone && (
                              <p>
                                {t.orders.senderPhone}: {order.sender_phone}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="pt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                          {t.orders.total}: {formatTaka(order.total_amount, lang)}
                        </p>
                      </div>
                    </div>

                    {/* Seller-Only Private Buying Cost & Net Profit Breakdown (NEVER shown to customers or invoices) */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <Lock className="w-3.5 h-3.5 text-slate-500" />
                          <span>সেলার হিসাব (শুধুমাত্র আপনার জন্য)</span>
                        </p>
                        {orderDiscount > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {lang === 'bn' ? 'ডিসকাউন্ট বাদ:' : 'Discount:'}{' '}
                            -{formatTaka(orderDiscount, lang)}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between">
                          <p className="text-[11px] font-medium text-slate-500">
                            বিক্রয় মূল্য (Selling Subtotal)
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-900 tabular-nums sm:mt-0.5">
                            {formatTaka(sellingSubtotal, lang)}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 flex sm:block items-center justify-between">
                          <p className="text-[11px] font-medium text-slate-500">
                            আসল ক্রয়মূল্য (Buying Cost)
                          </p>
                          <p className="font-mono text-sm font-bold text-slate-700 tabular-nums sm:mt-0.5">
                            {formatTaka(totalBuyingCost, lang)}
                          </p>
                        </div>

                        <div
                          className={`rounded-lg border px-3 py-2 flex sm:block items-center justify-between ${
                            isProfitPositive
                              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800'
                              : 'border-rose-200 bg-rose-50/80 text-rose-800'
                          }`}
                        >
                          <p className="text-[11px] font-semibold">
                            সব বাদে মোট লাভ (Net Profit)
                          </p>
                          <p
                            className={`font-mono text-sm font-bold tabular-nums sm:mt-0.5 ${
                              isProfitPositive ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {netProfit < 0 ? '-' : ''}
                            {formatTaka(Math.abs(netProfit), lang)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Delivered Order -> Product Reviews Section */}
                    {order.status === 'delivered' && (
                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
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
                              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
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
                          <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2">
                            {lang === 'bn'
                              ? 'এই অর্ডারের পণ্যে এখনো কোনো রিভিউ আসেনি।'
                              : 'No reviews submitted for these products yet.'}
                          </p>
                        ) : !reviewsExpanded ? (
                          // Initial 1-line compact preview
                          <div
                            onClick={() => setExpandedReviewsOrderId(order.id)}
                            className="flex items-center justify-between gap-3 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-lg px-3 py-2 cursor-pointer transition-colors"
                          >
                            <div className="min-w-0 flex items-center gap-2 text-xs">
                              <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-600 shrink-0">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                {matchedOrderReviews[0].rating}
                              </span>
                              <span className="font-semibold text-slate-800 shrink-0">
                                {matchedOrderReviews[0].customer_name}:
                              </span>
                              <span className="text-slate-600 truncate">
                                {matchedOrderReviews[0].comment}
                              </span>
                            </div>
                            <span className="text-[11px] font-semibold text-teal-700 shrink-0">
                              {lang === 'bn' ? 'উত্তর দিন →' : 'Reply →'}
                            </span>
                          </div>
                        ) : (
                          // Expanded all reviews for this order's products with inline Reply
                          <div className="space-y-2.5 bg-slate-50/70 border border-slate-200 rounded-xl p-3">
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
                                  className="bg-white border border-slate-200/90 rounded-xl p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                        <ResilientProductImage
                                          src={thumb}
                                          alt={prodTitle || 'Product'}
                                          iconClassName="w-3.5 h-3.5 text-slate-400"
                                        />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900 truncate">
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
                                        className="text-xs font-semibold text-teal-700 hover:underline shrink-0 cursor-pointer"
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

                                  <p className="text-xs text-slate-700 leading-relaxed">
                                    {rev.comment}
                                  </p>

                                  {rev.seller_reply && !isReplying && (
                                    <p className="text-xs text-teal-800 bg-teal-50/70 rounded-lg p-2">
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
                                        className="flex-1 min-w-0 min-h-[36px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReplyingReviewId(null);
                                          setReplyDraft('');
                                        }}
                                        className="min-h-[36px] px-2.5 text-xs text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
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
            ? `আপনি কি নিশ্চিতভাবে অর্ডার #${deleteTarget?.order_number || deleteTarget?.id.slice(0, 8)} (${deleteTarget?.customer_name}) স্থায়ীভাবে Supabase থেকে মুছে ফেলতে চান?`
            : `Are you sure you want to permanently delete order #${deleteTarget?.order_number || deleteTarget?.id.slice(0, 8)} (${deleteTarget?.customer_name}) from Supabase?`
        }
        confirmLabel={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Order'}
        cancelLabel={t.products.cancel}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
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
                    invoiceOrder.total_amount - subtotal + Number(invoiceOrder.discount_amount || 0)
                  );
            const discountAmt = Number(invoiceOrder.discount_amount || 0);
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
                className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-label={lang === 'bn' ? 'অর্ডার ইনভয়েস' : 'Order Invoice'}
                onClick={() => setInvoiceOrder(null)}
              >
                <div
                  id="printable-invoice"
                  className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header (Hidden on Print) */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50 print:hidden">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!stepBack()) setInvoiceOrder(null);
                        }}
                        aria-label={lang === 'bn' ? 'পিছনে যান' : 'Back'}
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                          {lang === 'bn' ? 'ইনভয়েস ও প্যাকিং স্লিপ' : 'Invoice & Packing Slip'}
                        </h2>
                        <p className="text-[11px] font-mono text-slate-500 truncate">#{invCode}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(null)}
                      aria-label="Close invoice"
                      className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Printable Sheet Body (Customer-facing ONLY — no status badge, no cost/profit) */}
                  <div className="p-5 sm:p-7 space-y-5 max-h-[72vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0 print:space-y-3">
                    {/* Store Brand Header */}
                    <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 print:pb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {store?.logo_url && !invoiceLogoFailed ? (
                          <img
                            src={store.logo_url}
                            alt={store.name}
                            referrerPolicy="no-referrer"
                            onError={() => setInvoiceLogoFailed(true)}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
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
                          <p className="font-display text-lg font-bold text-slate-900 truncate">
                            {dynamicStoreName}
                          </p>
                          {store?.subdomain && (
                            <p className="text-xs font-mono text-slate-500">
                              {store.custom_domain || formatStoreSubdomain(store.subdomain, store.name)}
                            </p>
                          )}
                          {store?.whatsapp_number && (
                            <p className="text-xs font-mono text-slate-500">
                              WhatsApp: {store.whatsapp_number}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'bn' ? 'ইনভয়েস' : 'INVOICE'}
                        </p>
                        <p className="font-mono text-sm font-bold text-slate-900">#{invCode}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatDateTime(invoiceOrder.created_at, lang)}
                        </p>
                      </div>
                    </div>

                    {/* Ship To & Payment Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200/80 print:grid-cols-2 print:p-3 print:gap-3">
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'bn' ? 'ক্রেতার তথ্য ও ডেলিভারি ঠিকানা' : 'Bill & Ship To'}
                        </p>
                        <p className="text-sm font-bold text-slate-900">{invoiceOrder.customer_name}</p>
                        {invoiceOrder.customer_phone && (
                          <p className="text-xs font-mono text-slate-700">{invoiceOrder.customer_phone}</p>
                        )}
                        {invLocation && (
                          <p className="text-xs font-medium text-slate-700">{invLocation}</p>
                        )}
                        {invoiceOrder.address_detail && (
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {invoiceOrder.address_detail}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1 sm:text-right print:text-right">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {lang === 'bn' ? 'পেমেন্ট বিবরণ' : 'Payment Details'}
                        </p>
                        <p className="text-sm font-semibold text-slate-900">
                          {invIsCod
                            ? t.orders.cod
                            : `${t.orders.advance} (${invoiceOrder.payment_method})`}
                        </p>
                        {!invIsCod && invoiceOrder.trx_id && (
                          <p className="text-xs font-mono text-slate-700">
                            TrxID: <span className="font-semibold">{invoiceOrder.trx_id}</span>
                          </p>
                        )}
                        {!invIsCod && invoiceOrder.sender_phone && (
                          <p className="text-xs font-mono text-slate-600">
                            {t.orders.senderPhone}: {invoiceOrder.sender_phone}
                          </p>
                        )}
                        <p className="text-xs font-semibold text-teal-700 pt-1">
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
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 px-3.5">{lang === 'bn' ? 'পণ্য' : 'Item'}</th>
                            <th className="py-2.5 px-2.5 text-center">{lang === 'bn' ? 'পরিমাণ' : 'Qty'}</th>
                            <th className="py-2.5 px-2.5 text-right">{lang === 'bn' ? 'দর' : 'Price'}</th>
                            <th className="py-2.5 px-3.5 text-right">{lang === 'bn' ? 'মোট' : 'Amount'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {invItems.length > 0 ? (
                            invItems.map((it, i) => (
                              <tr key={i}>
                                <td className="py-2.5 px-3.5 print:py-2">
                                  <p className="font-semibold text-slate-900">{it.title}</p>
                                  {it.variant && (
                                    <p className="text-[11px] text-slate-500">{it.variant}</p>
                                  )}
                                </td>
                                <td className="py-2.5 px-2.5 print:py-2 text-center font-mono tabular-nums text-slate-700">
                                  {it.quantity}
                                </td>
                                <td className="py-2.5 px-2.5 print:py-2 text-right font-mono tabular-nums text-slate-700">
                                  {formatTaka(it.price, lang)}
                                </td>
                                <td className="py-2.5 px-3.5 print:py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                                  {formatTaka(it.price * it.quantity, lang)}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-4 px-3.5 text-center text-slate-500">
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
                        <div className="flex items-center justify-between text-slate-600">
                          <span>{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                          <span className="font-mono tabular-nums">{formatTaka(subtotal, lang)}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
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
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                          <span>{lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}</span>
                          <span className="font-mono tabular-nums">
                            {formatTaka(invoiceOrder.total_amount, lang)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-center text-slate-400 pt-2 border-t border-dashed border-slate-200">
                      {lang === 'bn'
                        ? `${dynamicStoreName}-এর সাথে কেনাকাটার জন্য ধন্যবাদ!`
                        : `Thank you for shopping with ${dynamicStoreName}!`}
                    </p>
                  </div>

                  {/* Modal Footer Actions (Hidden on Print) */}
                  <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50 print:hidden">
                    <button
                      type="button"
                      onClick={() => handleCopyPackingSlip(invoiceOrder)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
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
                          <span>{lang === 'bn' ? 'টেক্সট কপি করুন' : 'Copy Slip'}</span>
                        </>
                      )}
                    </button>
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
              className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                    <Truck className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      {lang === 'bn' ? 'কুরিয়ারে পার্সেল পাঠান' : 'Send Order to Courier'}
                    </h2>
                    <p className="text-[11px] font-mono text-slate-500">
                      #{courierOrder.order_number || courierOrder.order_code || courierOrder.id.slice(0, 8)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCourierOrder(null)}
                  className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-900">{courierOrder.customer_name}</p>
                  {courierOrder.customer_phone && (
                    <p className="font-mono text-slate-600">{courierOrder.customer_phone}</p>
                  )}
                  <p className="text-slate-600">
                    {[courierOrder.address_detail, courierOrder.upazila, courierOrder.district, courierOrder.division]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </p>
                  <p className="font-mono font-bold text-teal-700 pt-1">
                    {(courierOrder.payment_method || 'cod').toLowerCase() === 'cod'
                      ? `COD: ${formatTaka(courierOrder.total_amount, lang)}`
                      : `Paid (${courierOrder.payment_method}) · ${formatTaka(courierOrder.total_amount, lang)}`}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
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
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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
                  <label htmlFor="courier-parcel-note" className="block text-xs font-medium text-slate-700">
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
                    className="w-full min-h-[40px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCourierOrder(null)}
                  className="min-h-[40px] px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer"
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
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxPhoto(null)}
          >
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

      {/* Create Manual / Walk-in / Phone Order Modal */}
      {manualModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => !manualSaving && setManualModalOpen(false)}
          >
            <form
              onSubmit={handleCreateManualOrder}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh]"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    style={{
                      backgroundColor: store?.primary_color || '#F85606',
                      color: '#FFFFFF',
                    }}
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
                  >
                    <Plus className="w-5 h-5 text-white stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {lang === 'bn' ? 'নতুন অফলাইন / দোকান অর্ডার' : 'Create Manual Order'}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">
                      {lang === 'bn'
                        ? 'দোকানে বিক্রি, ফোন অর্ডার বা পরিচিত ক্রেতার অর্ডার যোগ করুন'
                        : 'Log walk-in shop sales, phone/inbox orders, or special customer orders'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !manualSaving && setManualModalOpen(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-slate-50/50">
                {manualError && (
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{manualError}</span>
                  </div>
                )}

                {/* 1. Order Type / Source Pills */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    {lang === 'bn' ? 'অর্ডারের ধরন' : 'Order Type / Source'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        {
                          key: 'walk_in',
                          en: 'Walk-in Shop',
                          bn: 'দোকানে বিক্রি',
                          icon: Store,
                        },
                        {
                          key: 'phone_inbox',
                          en: 'Phone / Inbox',
                          bn: 'ফোন অর্ডার',
                          icon: Phone,
                        },
                        {
                          key: 'relative_special',
                          en: 'Relative / Special',
                          bn: 'আত্মীয় / পরিচিত',
                          icon: User,
                        },
                      ] as const
                    ).map((src) => {
                      const active = manualOrderSource === src.key;
                      const Icon = src.icon;
                      return (
                        <button
                          key={src.key}
                          type="button"
                          onClick={() => handleManualSourceSelect(src.key)}
                          className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{lang === 'bn' ? src.bn : src.en}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Select Products from Store Inventory */}
                <div className="space-y-2.5 bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-slate-600" />
                      <span>
                        {lang === 'bn'
                          ? 'স্টোর থেকে প্রোডাক্ট বাছাই করুন'
                          : 'Select Products from Inventory'}
                      </span>
                    </label>
                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                      {manualTotals.totalUnits > 0
                        ? lang === 'bn'
                          ? `${manualTotals.totalUnits}টি নির্বাচিত`
                          : `${manualTotals.totalUnits} selected`
                        : lang === 'bn'
                          ? `মোট ${products.length}টি পণ্য`
                          : `${products.length} in stock`}
                    </span>
                  </div>

                  {/* Quick Product Search */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={manualProductSearch}
                      onChange={(e) => setManualProductSearch(e.target.value)}
                      placeholder={
                        lang === 'bn' ? 'প্রোডাক্টের নাম বা SKU খুঁজুন...' : 'Search products by name or SKU...'
                      }
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-slate-400"
                    />
                  </div>

                  {/* Product List */}
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl bg-white">
                    {manualFilteredProducts.length === 0 ? (
                      <div className="py-6 px-4 text-center text-xs text-slate-500">
                        {products.length === 0
                          ? lang === 'bn'
                            ? 'আপনার স্টোরে এখনো কোনো প্রোডাক্ট যোগ করা হয়নি।'
                            : 'No products in your store yet.'
                          : lang === 'bn'
                            ? 'কোনো প্রোডাক্ট খুঁজে পাওয়া যায়নি।'
                            : 'No matching products found.'}
                      </div>
                    ) : (
                      manualFilteredProducts.map((product) => {
                        const qty = manualCartQty[product.id] || 0;
                        const stockNum = Math.max(0, Math.floor(Number(product.stock ?? 0)));
                        const outOfStock = stockNum <= 0;
                        const unitPrice = Number(product.selling_price ?? product.price ?? 0);

                        return (
                          <div
                            key={product.id}
                            className={`p-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                              qty > 0 ? 'bg-emerald-50/50' : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <ResilientProductImage
                                src={getPrimaryProductImage(product)}
                                alt={product.title}
                                className="w-11 h-11 rounded-lg border border-slate-200 shrink-0"
                                iconClassName="w-4 h-4 text-slate-300"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {product.title}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                  <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                                    {formatTaka(unitPrice, lang)}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                                      outOfStock
                                        ? 'bg-rose-100 text-rose-700'
                                        : stockNum <= 5
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {outOfStock
                                      ? lang === 'bn'
                                        ? 'স্টক শেষ'
                                        : 'Out of stock'
                                      : lang === 'bn'
                                        ? `স্টক: ${stockNum}`
                                        : `Stock: ${stockNum}`}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Quantity Stepper */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {qty > 0 ? (
                                <div className="inline-flex items-center border border-slate-200 bg-white rounded-xl overflow-hidden shadow-2xs">
                                  <button
                                    type="button"
                                    onClick={() => adjustManualQty(product, -1)}
                                    aria-label={lang === 'bn' ? 'পরিমাণ কমান' : 'Decrease quantity'}
                                    className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-7 text-center font-mono text-xs font-bold text-slate-900 tabular-nums">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => adjustManualQty(product, 1)}
                                    disabled={qty >= stockNum}
                                    aria-label={lang === 'bn' ? 'পরিমাণ বাড়ান' : 'Increase quantity'}
                                    className="w-8 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={outOfStock}
                                  onClick={() => adjustManualQty(product, 1)}
                                  className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{lang === 'bn' ? 'যোগ' : 'Add'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 3. Customer Details */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3 shadow-2xs">
                  <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-600" />
                    <span>{lang === 'bn' ? 'কাস্টমারের তথ্য' : 'Customer Details'}</span>
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="manual-customer-name" className="block text-[11px] font-semibold text-slate-600">
                        {lang === 'bn' ? 'কাস্টমারের নাম (ঐচ্ছিক)' : 'Customer Name (Optional)'}
                      </label>
                      <input
                        id="manual-customer-name"
                        type="text"
                        value={manualCustomerName}
                        onChange={(e) => setManualCustomerName(e.target.value)}
                        placeholder={lang === 'bn' ? 'যেমন: দোকানের ক্রেতা / রাকিব' : 'Default: Walk-in Customer'}
                        className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="manual-customer-phone" className="block text-[11px] font-semibold text-slate-600">
                        {manualDeliveryKey === 'pickup'
                          ? lang === 'bn'
                            ? 'মোবাইল নম্বর (ঐচ্ছিক)'
                            : 'Phone Number (Optional)'
                          : lang === 'bn'
                            ? 'মোবাইল নম্বর *'
                            : 'Phone Number *'}
                      </label>
                      <input
                        id="manual-customer-phone"
                        type="tel"
                        value={manualCustomerPhone}
                        onChange={(e) => {
                          setManualCustomerPhone(e.target.value);
                          setManualError(null);
                        }}
                        placeholder="01XXXXXXXXX"
                        className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="manual-customer-address" className="block text-[11px] font-semibold text-slate-600">
                      {lang === 'bn' ? 'ডেলিভারি ঠিকানা (ঐচ্ছিক)' : 'Delivery Address (Optional)'}
                    </label>
                    <input
                      id="manual-customer-address"
                      type="text"
                      value={manualAddress}
                      onChange={(e) => setManualAddress(e.target.value)}
                      placeholder={
                        manualDeliveryKey === 'pickup'
                          ? lang === 'bn'
                            ? 'দোকান থেকে পিকআপ (খালি রাখতে পারেন)'
                            : 'In-shop pickup (leave blank if walk-in)'
                          : lang === 'bn'
                            ? 'বাসা, রোড, এলাকা লিখুন...'
                            : 'House, road, area...'
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
                    />
                  </div>
                </div>

                {/* 4. Delivery Area, Delivery Fee & Discount */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3 shadow-2xs">
                  <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-600" />
                    <span>{lang === 'bn' ? 'ডেলিভারি ও ছাড়' : 'Delivery & Discount'}</span>
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {manualDeliveryOptions.map((opt) => {
                      const active = manualDeliveryKey === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleManualDeliverySelect(opt.key)}
                          className={`min-h-[34px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {lang === 'bn' ? opt.labelBn : opt.labelEn} (৳{opt.charge})
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label htmlFor="manual-delivery-fee" className="block text-[11px] font-semibold text-slate-600">
                        {lang === 'bn' ? 'ডেলিভারি চার্জ (৳)' : 'Delivery Fee (৳)'}
                      </label>
                      <input
                        id="manual-delivery-fee"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={manualDeliveryFeeInput}
                        onChange={(e) => setManualDeliveryFeeInput(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="manual-discount" className="block text-[11px] font-semibold text-slate-600">
                        {lang === 'bn' ? 'ছাড় (৳)' : 'Discount (৳)'}
                      </label>
                      <input
                        id="manual-discount"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={manualDiscountInput}
                        onChange={(e) => setManualDiscountInput(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Payment Method & Initial Status */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3.5 shadow-2xs">
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-slate-600" />
                      <span>{lang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}</span>
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { value: 'Cash', en: 'Cash', bn: 'ক্যাশ (নগদ)' },
                          { value: 'bKash', en: 'bKash', bn: 'বিকাশ' },
                          { value: 'Nagad', en: 'Nagad', bn: 'নগদ (Nagad)' },
                          { value: 'Due / Unpaid', en: 'Due / Unpaid', bn: 'বাকি (Due)' },
                        ] as const
                      ).map((pm) => {
                        const active = manualPaymentMethod === pm.value;
                        return (
                          <button
                            key={pm.value}
                            type="button"
                            onClick={() => setManualPaymentMethod(pm.value)}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {lang === 'bn' ? pm.bn : pm.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-800">
                      {lang === 'bn' ? 'অর্ডারের প্রাথমিক স্ট্যাটাস' : 'Initial Order Status'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setManualInitialStatus('delivered')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          manualInitialStatus === 'delivered'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'ডেলিভার্ড (সম্পন্ন)' : 'Delivered'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setManualInitialStatus('confirmed')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          manualInitialStatus === 'confirmed'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'কনফার্মড' : 'Confirmed'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 6. Live Summary & Estimated Net Profit Preview */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatTaka(manualTotals.subtotal, lang)}
                    </span>
                  </div>
                  {manualTotals.discount > 0 && (
                    <div className="flex items-center justify-between text-xs text-rose-600">
                      <span>{lang === 'bn' ? 'ছাড়' : 'Discount'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        -{formatTaka(manualTotals.discount, lang)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      +{formatTaka(manualTotals.deliveryFee, lang)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {lang === 'bn' ? 'সর্বমোট বিল' : 'Grand Total'}
                    </span>
                    <span className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                      {formatTaka(manualTotals.grandTotal, lang)}
                    </span>
                  </div>
                  <div
                    className={`mt-1 px-3 py-2 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                      manualTotals.netProfit >= 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn' ? 'সম্ভাব্য নিট লাভ (আপনার হিসাব)' : 'Estimated Net Profit'}
                      </span>
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {manualTotals.netProfit < 0 ? '-' : ''}
                      {formatTaka(Math.abs(manualTotals.netProfit), lang)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sticky Footer */}
              <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  disabled={manualSaving}
                  onClick={() => setManualModalOpen(false)}
                  className="min-h-[42px] px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={manualSaving || manualSelectedLines.length === 0}
                  style={{
                    backgroundColor: store?.primary_color || '#F85606',
                    color: '#FFFFFF',
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 text-xs font-bold rounded-xl shadow-md hover:brightness-105 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {manualSaving
                      ? lang === 'bn'
                        ? 'অর্ডার সেভ হচ্ছে...'
                        : 'Saving Order...'
                      : lang === 'bn'
                        ? `অর্ডার নিশ্চিত করুন (${formatTaka(manualTotals.grandTotal, lang)})`
                        : `Confirm Order (${formatTaka(manualTotals.grandTotal, lang)})`}
                  </span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
