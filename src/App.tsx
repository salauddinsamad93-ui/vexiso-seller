import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, BellRing, RefreshCw, X } from 'lucide-react';
import { AccountProfileView } from './components/AccountProfileView';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DashboardView } from './components/DashboardView';
import { DesignView } from './components/DesignView';
import { HelpSupportView } from './components/HelpSupportView';
import { LandingPagesView } from './components/LandingPagesView';
import {
  BlockListView,
  CouponsView,
  CustomersView,
  MarketingPoliciesView,
} from './components/ManageShopViews';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { OnboardingWizard } from './components/OnboardingWizard';
import { OrdersView } from './components/OrdersView';
import { PaymentsView } from './components/PaymentsView';
import { ProductsView } from './components/ProductsView';
import { ReviewsView } from './components/ReviewsView';
import { SubscriptionModal } from './components/SubscriptionModal';
import { VexisoAiDrawer } from './components/VexisoAiDrawer';
import { VexisoTermsModal } from './components/VexisoTermsModal';
import { useBackLayer, useBackNav } from './lib/backNavigation';
import {
  applyDynamicFavicon,
  cacheLastStoreColor,
  cachePlatformBranding,
  getCachedLastStoreColor,
  getCachedPlatformBranding,
  PlatformBrandingCache,
  resolveLoadingAccentColor,
} from './lib/branding';
import { getContrastTextColor, hexToRgba } from './lib/colorUtils';
import {
  clearStoreDemoData,
  hasAnyDemoRecords,
  seedStoreDemoData,
} from './lib/demoData';
import { formatTaka, serializeStoreCategories } from './lib/i18n';
import {
  BrowserNotificationState,
  getBrowserNotificationState,
  isCategoryEnabled,
  loadNotificationPrefs,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  triggerOrderPushNotification,
} from './lib/notifications';
import {
  autoConfirmPendingOrder,
  clearAllStoreNotifications,
  clearReadStoreNotifications,
  deleteStoreNotifications,
  deleteStoreOrder,
  deleteStoreProduct,
  fetchSellerStore,
  fetchPlatformSettings,
  fetchPlatformSupportMessages,
  fetchStoreLandingPages,
  fetchStoreMessages,
  fetchStoreNotifications,
  fetchStoreOrders,
  fetchStoreProducts,
  fetchStoreReturnRequests,
  fetchStoreReviews,
  fetchStoreSubscriptionRequests,
  fetchSubscriptionPlans,
  formatSupabaseError,
  insertCustomerStoreNotification,
  insertSellerNotificationRecord,
  markAllStoreNotificationsRead,
  markNotificationRead,
  normalizeLandingPageRow,
  normalizeOrderRow,
  normalizePlatformSupportMessageRow,
  normalizeReturnRequestRow,
  normalizeReviewRow,
  normalizeStoreMessageRow,
  normalizeStoreRow,
  runDailyStorageAndDbCleanup,
  supabase,
} from './lib/supabase';
import { useSellerTheme } from './lib/theme';
import {
  AdminSection,
  DEFAULT_NOTIFICATION_PREFS,
  isVipStore,
  LandingPageRecord,
  Language,
  LiveToastAlert,
  NotificationCategory,
  NotificationPreferences,
  NotificationRecord,
  OrderRecord,
  parseCustomCategoriesField,
  PlatformSettingsRecord,
  PlatformSupportMessageRecord,
  ProductRecord,
  ReturnRequestRecord,
  ReviewRecord,
  StoreMessageRecord,
  StoreRecord,
  SubscriptionPlanRecord,
  SubscriptionRequestRecord,
} from './types/vexiso';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('vexiso_lang');
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const { themeMode, setThemeMode } = useSellerTheme();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [store, setStore] = useState<StoreRecord | null>(null);
  const [storeLoading, setStoreLoading] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);

  const { canGoBack, pushLayer, removeLayer, stepBack, resetToRoot } = useBackNav();

  const [activeSection, setActiveSection] = useState<AdminSection>('dashboard');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [platformTermsOpen, setPlatformTermsOpen] = useState(false);
  const [notifInitialTab, setNotifInitialTab] = useState<'alerts' | 'settings'>('alerts');

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [messages, setMessages] = useState<StoreMessageRecord[]>([]);
  const [messagesTableMissing, setMessagesTableMissing] = useState(false);
  const [supportMessages, setSupportMessages] = useState<PlatformSupportMessageRecord[]>([]);
  const [supportTableMissing, setSupportTableMissing] = useState(false);
  const [returnRequests, setReturnRequests] = useState<ReturnRequestRecord[]>([]);
  const [returnRequestsTableMissing, setReturnRequestsTableMissing] = useState(false);
  const [landingPages, setLandingPages] = useState<LandingPageRecord[]>([]);
  const [landingPagesTableMissing, setLandingPagesTableMissing] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettingsRecord | null>(null);
  const [platformBranding, setPlatformBranding] = useState<PlatformBrandingCache | null>(() =>
    getCachedPlatformBranding()
  );
  const [cachedStoreColor, setCachedStoreColor] = useState<string | null>(() =>
    getCachedLastStoreColor()
  );
  const [loadingLogoFailed, setLoadingLogoFailed] = useState(false);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [subscriptionRequests, setSubscriptionRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [clearDemoConfirmOpen, setClearDemoConfirmOpen] = useState(false);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFS
  );
  const [pushPermission, setPushPermission] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationState()
  );
  const [activeToast, setActiveToast] = useState<LiveToastAlert | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const knownReviewIdsRef = useRef<Set<string>>(new Set());
  const knownMessageIdsRef = useRef<Set<string>>(new Set());
  const knownSupportMsgIdsRef = useRef<Set<string>>(new Set());
  const knownReturnIdsRef = useRef<Set<string>>(new Set());
  const autoConfirmInFlightRef = useRef<Set<string>>(new Set());
  const emittedAlertIdsRef = useRef<Set<string>>(new Set());
  const ordersRef = useRef<OrderRecord[]>(orders);
  const notifPrefsRef = useRef<NotificationPreferences>(notifPrefs);
  const moreLayerTokenRef = useRef<string>('');

  useBackLayer(clearDemoConfirmOpen, () => setClearDemoConfirmOpen(false), {
    modalKey: 'clear-demo-confirm',
  });
  useBackLayer(bellOpen, () => setBellOpen(false), { bellOpen: true });

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    notifPrefsRef.current = notifPrefs;
  }, [notifPrefs]);

  // Load saved notification preferences & cache active store color whenever store changes
  useEffect(() => {
    if (store?.id) {
      setNotifPrefs(loadNotificationPrefs(store.id));
    }
    if (store?.primary_color) {
      const saved = cacheLastStoreColor(store.primary_color);
      if (saved) setCachedStoreColor(saved);
    }
  }, [store?.id, store?.primary_color]);

  // Apply cached favicon immediately and fetch Vexiso platform branding on mount
  useEffect(() => {
    if (platformBranding?.platform_logo_url) {
      applyDynamicFavicon(platformBranding.platform_logo_url);
    }
    let mounted = true;
    fetchPlatformSettings()
      .then((settings) => {
        if (!mounted || !settings) return;
        setPlatformSettings(settings);
        setPlatformBranding(cachePlatformBranding(settings));
        setLoadingLogoFailed(false);
        applyDynamicFavicon(settings.platform_logo_url);
      })
      .catch(() => {
        // Ignore transient network errors; cached branding stays active
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleToggleLang = () => {
    setLang((prev) => {
      const next = prev === 'en' ? 'bn' : 'en';
      try {
        localStorage.setItem('vexiso_lang', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleOpenMobileMore = useCallback(() => {
    if (mobileMoreOpen) return;
    setMobileMoreOpen(true);
    moreLayerTokenRef.current = pushLayer(
      () => {
        moreLayerTokenRef.current = '';
        setMobileMoreOpen(false);
      },
      { moreSubSection: 'menu' }
    );
  }, [mobileMoreOpen, pushLayer]);

  const handleCloseMobileMore = useCallback(() => {
    if (!mobileMoreOpen) return;
    setMobileMoreOpen(false);
    if (moreLayerTokenRef.current) {
      const tok = moreLayerTokenRef.current;
      moreLayerTokenRef.current = '';
      removeLayer(tok);
    }
  }, [mobileMoreOpen, removeLayer]);

  /**
   * Direct navigation from Bottom Tabs or Desktop Sidebar jumps straight to that section
   * and clears any accumulated history entries via window.history.go(-navDepth).
   */
  const handleJumpToSection = useCallback(
    (next: AdminSection) => {
      setBellOpen(false);
      setMobileMoreOpen(false);
      setSubscriptionModalOpen(false);
      setPlatformTermsOpen(false);
      setClearDemoConfirmOpen(false);
      moreLayerTokenRef.current = '';
      resetToRoot();
      setActiveSection(next);
    },
    [resetToRoot]
  );

  /**
   * Deeper drill-down navigation from Dashboard quick actions / in-page links
   * pushes 1 history entry so the top-left Back arrow and hardware Back return cleanly.
   */
  const handleDrillDownSection = useCallback(
    (next: AdminSection) => {
      if (next === activeSection) return;
      const previous = activeSection;
      pushLayer(
        () => {
          setActiveSection(previous);
        },
        { activeTab: next }
      );
      setActiveSection(next);
    },
    [activeSection, pushLayer]
  );

  /**
   * Selecting an item inside Mobile More keeps the More layer in the stack
   * so stepping back returns `Sub-screen -> More -> Underlying Tab`.
   */
  const handleSelectFromMore = useCallback(
    (next: AdminSection) => {
      if (next === activeSection) {
        handleCloseMobileMore();
        return;
      }
      const previous = activeSection;
      const hadMoreLayer = Boolean(moreLayerTokenRef.current);
      setMobileMoreOpen(false);

      pushLayer(
        () => {
          setActiveSection(previous);
          if (hadMoreLayer) {
            setMobileMoreOpen(true);
          }
        },
        { activeTab: next, moreSubSection: next }
      );
      setActiveSection(next);
    },
    [activeSection, handleCloseMobileMore, pushLayer]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    setNotifications((prev) =>
      prev.some((n) => !n.is_read) ? prev.map((n) => ({ ...n, is_read: true })) : prev
    );
    if (store?.id) {
      markAllStoreNotificationsRead(store.id).catch(() => {});
    }
  }, [store?.id]);

  const handleToggleBell = useCallback(() => {
    setBellOpen((prev) => {
      const next = !prev;
      if (next) {
        handleMarkAllNotificationsRead();
      }
      return next;
    });
  }, [handleMarkAllNotificationsRead]);

  const handleOpenNotifications = useCallback(
    (tab: 'alerts' | 'settings' = 'alerts') => {
      setNotifInitialTab(tab);
      if (tab === 'alerts') {
        handleMarkAllNotificationsRead();
      }
      if (bellOpen) {
        setBellOpen(false);
        window.setTimeout(() => {
          handleDrillDownSection('notifications');
        }, 40);
        return;
      }
      if (mobileMoreOpen) {
        handleSelectFromMore('notifications');
      } else {
        handleDrillDownSection('notifications');
      }
    },
    [
      bellOpen,
      mobileMoreOpen,
      handleSelectFromMore,
      handleDrillDownSection,
      handleMarkAllNotificationsRead,
    ]
  );

  useEffect(() => {
    if (
      activeSection === 'notifications' &&
      notifInitialTab === 'alerts' &&
      notifications.some((n) => !n.is_read)
    ) {
      handleMarkAllNotificationsRead();
    }
  }, [activeSection, notifInitialTab, notifications, handleMarkAllNotificationsRead]);

  const handleGoBack = useCallback(() => {
    if (!stepBack()) {
      setMobileMoreOpen(false);
      setPlatformTermsOpen(false);
      setActiveSection('dashboard');
    }
  }, [stepBack]);

  // Emit a live notification (chime + floating top toast + bell unread entry + optional browser push)
  const emitLiveAlert = useCallback(
    (
      category: NotificationCategory,
      title: string,
      message: string,
      options?: {
        force?: boolean;
        id?: string;
        skipAddToList?: boolean;
        variant?: 'info' | 'error';
      }
    ) => {
      const prefs = notifPrefsRef.current;
      if (!options?.force && !isCategoryEnabled(prefs, category)) {
        return;
      }

      const alertId = options?.id || `live-${category}-${Date.now()}`;
      const nowIso = new Date().toISOString();
      emittedAlertIdsRef.current.add(alertId);

      if (options?.variant !== 'error') {
        triggerOrderPushNotification(title, message, prefs.sound_enabled);
      }

      setActiveToast({
        id: alertId,
        category,
        title,
        message,
        createdAt: nowIso,
        variant: options?.variant || 'info',
      });

      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setActiveToast((curr) => (curr?.id === alertId ? null : curr));
      }, 6000);

      if (!options?.skipAddToList && store?.id) {
        const entry: NotificationRecord = {
          id: alertId,
          store_id: store.id,
          title,
          message,
          type: category,
          is_read: false,
          created_at: nowIso,
        };
        setNotifications((prev) =>
          prev.some((n) => n.id === entry.id) ? prev : [entry, ...prev].slice(0, 40)
        );
      }
    },
    [store?.id]
  );

  // 12-Hour Automatic Confirmation Engine:
  // Confirms expired Pending (12h) orders atomically in Supabase, notifies customer & seller,
  // and logs an automated seller chat message in store_messages.
  const runAutoConfirmSweep = useCallback(async () => {
    if (!store?.id) return;
    const storeId = store.id;
    const storeName = store.name;
    const now = Date.now();
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

    const dueOrders = ordersRef.current.filter((o) => {
      if (o.store_id !== storeId || o.status !== 'pending_12h') return false;
      if (autoConfirmInFlightRef.current.has(o.id)) return false;
      const createdMs = new Date(o.created_at).getTime();
      return Number.isFinite(createdMs) && now >= createdMs + TWELVE_HOURS_MS;
    });

    if (dueOrders.length === 0) return;

    for (const pendingOrder of dueOrders) {
      autoConfirmInFlightRef.current.add(pendingOrder.id);
      try {
        const updatedOrder = await autoConfirmPendingOrder(storeId, pendingOrder.id);
        if (!updatedOrder) continue;

        setOrders((prev) =>
          prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
        );

        const orderCode =
          updatedOrder.order_number || updatedOrder.order_code || updatedOrder.id.slice(0, 8);
        const custPhone = updatedOrder.sender_phone || updatedOrder.customer_phone || null;

        void insertCustomerStoreNotification({
          store_id: storeId,
          customer_phone: custPhone,
          customer_name: updatedOrder.customer_name,
          order_id: updatedOrder.id,
          title: `অর্ডার কনফার্ম হয়েছে / Order Confirmed (#${orderCode})`,
          message: `আপনার অর্ডার #${orderCode} ১২ ঘণ্টা পূর্ণ হওয়ায় স্বয়ংক্রিয়ভাবে কনফার্ম হয়েছে। Your order #${orderCode} has been auto-confirmed after 12 hours.`,
          type: 'order',
          source: 'auto_order',
        });

        const sellerNotifTitle = storeName;
        const sellerNotifBody = `অর্ডার #${orderCode} ১২ ঘণ্টা পূর্ণ হওয়ায় অটো-কনফার্ম হয়েছে!`;
        const persistedNotif = await insertSellerNotificationRecord({
          store_id: storeId,
          title: sellerNotifTitle,
          message: sellerNotifBody,
          type: 'new_orders',
        });

        const alertId = persistedNotif?.id || `auto-confirm-${updatedOrder.id}`;
        emittedAlertIdsRef.current.add(alertId);

        if (persistedNotif) {
          setNotifications((prev) =>
            prev.some((n) => n.id === persistedNotif.id)
              ? prev
              : [persistedNotif, ...prev].slice(0, 40)
          );
        }

        emitLiveAlert('new_orders', sellerNotifTitle, sellerNotifBody, {
          force: true,
          id: alertId,
          skipAddToList: Boolean(persistedNotif),
        });
      } catch {
        // Silent retry on next 15s tick if transient network error
      } finally {
        autoConfirmInFlightRef.current.delete(pendingOrder.id);
      }
    }
  }, [store?.id, store?.name, emitLiveAlert]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Subscribe to Supabase Auth state
  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setAuthReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (!nextSession) {
        setStore(null);
        setProducts([]);
        setOrders([]);
        setReviews([]);
        setMessages([]);
        setMessagesTableMissing(false);
        setSupportMessages([]);
        setSupportTableMissing(false);
        setReturnRequests([]);
        setReturnRequestsTableMissing(false);
        setLandingPages([]);
        setLandingPagesTableMissing(false);
        setNotifications([]);
        knownOrderIdsRef.current.clear();
        knownReviewIdsRef.current.clear();
        knownMessageIdsRef.current.clear();
        knownSupportMsgIdsRef.current.clear();
        knownReturnIdsRef.current.clear();
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load the logged-in seller's store
  const loadStoreForUser = useCallback(
    async (userId: string) => {
      setStoreLoading(true);
      setStoreError(null);
      try {
        const found = await fetchSellerStore(userId);
        setStore(found);
      } catch (err) {
        setStoreError(formatSupabaseError(err, lang));
      } finally {
        setStoreLoading(false);
      }
    },
    [lang]
  );

  useEffect(() => {
    if (session?.user?.id) {
      loadStoreForUser(session.user.id);
    }
  }, [session?.user?.id, loadStoreForUser]);

  // Load store-isolated tables once store.id is resolved
  const loadStoreData = useCallback(async (storeId: string) => {
    setDataLoading(true);
    try {
      const [
        prodsRes,
        ordersRes,
        reviewsRes,
        messagesRes,
        returnsRes,
        landingRes,
        notifRes,
        platformRes,
        plansRes,
        subReqsRes,
        supportRes,
      ] = await Promise.allSettled([
        fetchStoreProducts(storeId),
        fetchStoreOrders(storeId),
        fetchStoreReviews(storeId),
        fetchStoreMessages(storeId),
        fetchStoreReturnRequests(storeId),
        fetchStoreLandingPages(storeId),
        fetchStoreNotifications(storeId),
        fetchPlatformSettings(),
        fetchSubscriptionPlans(),
        fetchStoreSubscriptionRequests(storeId),
        fetchPlatformSupportMessages(storeId),
      ]);

      if (prodsRes.status === 'fulfilled') setProducts(prodsRes.value);
      if (ordersRes.status === 'fulfilled') {
        setOrders(ordersRes.value);
        knownOrderIdsRef.current = new Set(ordersRes.value.map((o) => o.id));
      }
      if (reviewsRes.status === 'fulfilled') {
        setReviews(reviewsRes.value);
        knownReviewIdsRef.current = new Set(reviewsRes.value.map((r) => r.id));
      }
      if (messagesRes.status === 'fulfilled') {
        const { messages: loadedMessages, tableMissing } = messagesRes.value;
        setMessages(loadedMessages);
        setMessagesTableMissing(tableMissing);
        knownMessageIdsRef.current = new Set(loadedMessages.map((m) => m.id));
      }
      if (returnsRes.status === 'fulfilled') {
        const { requests, tableMissing } = returnsRes.value;
        setReturnRequests(requests);
        setReturnRequestsTableMissing(tableMissing);
        knownReturnIdsRef.current = new Set(requests.map((r) => r.id));
      }
      if (landingRes.status === 'fulfilled') {
        setLandingPages(landingRes.value.landingPages);
        setLandingPagesTableMissing(landingRes.value.tableMissing);
      }
      if (notifRes.status === 'fulfilled') setNotifications(notifRes.value);
      if (platformRes.status === 'fulfilled' && platformRes.value) {
        setPlatformSettings(platformRes.value);
        setPlatformBranding(cachePlatformBranding(platformRes.value));
        setLoadingLogoFailed(false);
        applyDynamicFavicon(platformRes.value.platform_logo_url);
      }
      if (plansRes.status === 'fulfilled') setSubscriptionPlans(plansRes.value);
      if (subReqsRes.status === 'fulfilled') setSubscriptionRequests(subReqsRes.value);
      if (supportRes.status === 'fulfilled') {
        setSupportMessages(supportRes.value.messages);
        setSupportTableMissing(supportRes.value.tableMissing);
        knownSupportMsgIdsRef.current = new Set(supportRes.value.messages.map((m) => m.id));
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!store?.id) return;
    loadStoreData(store.id);
    void runDailyStorageAndDbCleanup(store.id);
  }, [store?.id, loadStoreData]);

  // Run 12-hour auto-confirm sweep immediately on orders load/change AND every 15 seconds
  useEffect(() => {
    if (!store?.id) return;
    void runAutoConfirmSweep();
  }, [store?.id, orders, runAutoConfirmSweep]);

  useEffect(() => {
    if (!store?.id) return;
    const sweepInterval = window.setInterval(() => {
      void runAutoConfirmSweep();
    }, 15000);
    return () => window.clearInterval(sweepInterval);
  }, [store?.id, runAutoConfirmSweep]);

  // Realtime Supabase subscription + gentle 25s polling fallback for live notifications
  useEffect(() => {
    if (!store?.id) return;
    const storeId = store.id;
    const storeName = store.name;

    const channel = supabase
      .channel(`vexiso-store-${storeId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'orders',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const newOrder = normalizeOrderRow(payload.new as Record<string, unknown>);
          const isNew = !knownOrderIdsRef.current.has(newOrder.id);
          knownOrderIdsRef.current.add(newOrder.id);
          setOrders((prev) =>
            prev.some((o) => o.id === newOrder.id) ? prev : [newOrder, ...prev]
          );

          if (isNew) {
            emitLiveAlert(
              'new_orders',
              lang === 'bn' ? `নতুন অর্ডার — ${storeName}` : `New Order — ${storeName}`,
              `${newOrder.customer_name} · ${formatTaka(newOrder.total_amount, lang)}`,
              { id: `order-in-${newOrder.id}` }
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const updated = normalizeOrderRow(payload.new as Record<string, unknown>);
          setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));

          if (
            updated.status === 'cancelled' ||
            updated.status === 'returned' ||
            updated.status === 'refunded'
          ) {
            emitLiveAlert(
              'cancellations_returns',
              lang === 'bn'
                ? updated.status === 'cancelled'
                  ? 'অর্ডার বাতিল হয়েছে'
                  : updated.status === 'refunded'
                    ? 'অর্ডার রিফান্ড সম্পন্ন হয়েছে'
                    : 'অর্ডার রিটার্ন হয়েছে'
                : updated.status === 'cancelled'
                  ? 'Order Cancelled'
                  : updated.status === 'refunded'
                    ? 'Order Refunded'
                    : 'Order Returned',
              `#${updated.order_number || updated.id.slice(0, 8)} · ${updated.customer_name}`,
              { id: `order-upd-${updated.id}-${updated.status}` }
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'orders',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          knownOrderIdsRef.current.delete(deletedId);
          setOrders((prev) => prev.filter((o) => o.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'reviews',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const newReview = normalizeReviewRow(payload.new as Record<string, unknown>);
          if (newReview.hidden_from_seller) return;
          const isNew = !knownReviewIdsRef.current.has(newReview.id);
          knownReviewIdsRef.current.add(newReview.id);
          setReviews((prev) =>
            prev.some((r) => r.id === newReview.id) ? prev : [newReview, ...prev]
          );

          if (isNew) {
            emitLiveAlert(
              'new_reviews',
              lang === 'bn' ? 'নতুন কাস্টমার রিভিউ' : 'New Customer Review',
              `${newReview.customer_name} (${newReview.rating}★): ${newReview.comment.slice(0, 60)}`,
              { id: `review-in-${newReview.id}` }
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'reviews',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const updatedReview = normalizeReviewRow(payload.new as Record<string, unknown>);
          if (updatedReview.hidden_from_seller) {
            knownReviewIdsRef.current.delete(updatedReview.id);
            setReviews((prev) => prev.filter((r) => r.id !== updatedReview.id));
            return;
          }
          setReviews((prev) =>
            prev.map((r) => (r.id === updatedReview.id ? updatedReview : r))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'reviews',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          knownReviewIdsRef.current.delete(deletedId);
          setReviews((prev) => prev.filter((r) => r.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'store_messages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const incoming = normalizeStoreMessageRow(payload.new as Record<string, unknown>);
          const isNew = !knownMessageIdsRef.current.has(incoming.id);
          knownMessageIdsRef.current.add(incoming.id);
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [incoming, ...prev]
          );

          if (isNew && incoming.sender_type === 'customer') {
            emitLiveAlert(
              'new_messages',
              lang === 'bn'
                ? `নতুন মেসেজ — ${incoming.customer_name}`
                : `New Message — ${incoming.customer_name}`,
              incoming.message.slice(0, 80),
              { id: `msg-in-${incoming.id}` }
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'store_messages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const updatedMsg = normalizeStoreMessageRow(payload.new as Record<string, unknown>);
          setMessages((prev) =>
            prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'store_messages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          knownMessageIdsRef.current.delete(deletedId);
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'return_requests',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const incoming = normalizeReturnRequestRow(payload.new as Record<string, unknown>);
          const isNew = !knownReturnIdsRef.current.has(incoming.id);
          knownReturnIdsRef.current.add(incoming.id);
          setReturnRequestsTableMissing(false);
          setReturnRequests((prev) =>
            prev.some((r) => r.id === incoming.id) ? prev : [incoming, ...prev]
          );

          if (isNew) {
            emitLiveAlert(
              'cancellations_returns',
              lang === 'bn'
                ? `নতুন রিটার্ন অনুরোধ — ${incoming.customer_name}`
                : `New Return Request — ${incoming.customer_name}`,
              incoming.reason.slice(0, 80) ||
                `#${incoming.order_number || incoming.order_id?.slice(0, 8) || incoming.id.slice(0, 8)}`,
              { id: `ret-in-${incoming.id}` }
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'return_requests',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const updatedReq = normalizeReturnRequestRow(payload.new as Record<string, unknown>);
          setReturnRequests((prev) =>
            prev.map((r) => (r.id === updatedReq.id ? updatedReq : r))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'return_requests',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          knownReturnIdsRef.current.delete(deletedId);
          setReturnRequests((prev) => prev.filter((r) => r.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'landing_pages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const incoming = normalizeLandingPageRow(payload.new as Record<string, unknown>);
          setLandingPagesTableMissing(false);
          setLandingPages((prev) =>
            prev.some((p) => p.id === incoming.id) ? prev : [incoming, ...prev]
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'landing_pages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const updated = normalizeLandingPageRow(payload.new as Record<string, unknown>);
          setLandingPages((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'landing_pages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          setLandingPages((prev) => prev.filter((p) => p.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'stores',
          filter: `id=eq.${storeId}`,
        },
        (payload) => {
          const updatedStore = normalizeStoreRow(payload.new as Record<string, unknown>);
          setStore((prev) => (prev && prev.id === updatedStore.id ? updatedStore : prev));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const newNotif = payload.new as NotificationRecord;
          setNotifications((prev) =>
            prev.some((n) => n.id === newNotif.id) ? prev : [newNotif, ...prev]
          );
          if (!emittedAlertIdsRef.current.has(newNotif.id)) {
            emitLiveAlert('new_orders', newNotif.title, newNotif.message, {
              id: newNotif.id,
              skipAddToList: true,
            });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'notifications',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          setNotifications((prev) => prev.filter((n) => n.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'store_notifications',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const raw = payload.new as Record<string, unknown>;
          if (raw.customer_phone) return;
          const entry: NotificationRecord = {
            id: String(raw.id || ''),
            store_id: storeId,
            title: String(raw.title || 'Notification'),
            message: String(raw.message ?? raw.body ?? ''),
            type: raw.type ? String(raw.type) : 'new_orders',
            is_read: Boolean(raw.is_read ?? raw.read ?? false),
            created_at: String(raw.created_at || new Date().toISOString()),
          };
          if (!entry.id) return;
          setNotifications((prev) =>
            prev.some((n) => n.id === entry.id) ? prev : [entry, ...prev]
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'store_notifications',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          setNotifications((prev) => prev.filter((n) => n.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'platform_support_messages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const incoming = normalizePlatformSupportMessageRow(
            payload.new as Record<string, unknown>
          );
          const isNew = !knownSupportMsgIdsRef.current.has(incoming.id);
          knownSupportMsgIdsRef.current.add(incoming.id);
          setSupportTableMissing(false);
          setSupportMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );

          if (isNew && incoming.sender_role === 'admin') {
            emitLiveAlert(
              'new_messages',
              lang === 'bn' ? 'Vexiso সাপোর্ট থেকে উত্তর এসেছে' : 'Reply from Vexiso Support',
              incoming.message.slice(0, 80),
              { force: true, id: `sup-in-${incoming.id}`, skipAddToList: true }
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'platform_support_messages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const updated = normalizePlatformSupportMessageRow(
            payload.new as Record<string, unknown>
          );
          setSupportMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'platform_support_messages',
          filter: `store_id=eq.${storeId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          knownSupportMsgIdsRef.current.delete(deletedId);
          setSupportMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .subscribe();

    // Gentle polling fallback (25s) so live alerts & bidirectional sync work even if WebSockets are blocked
    const pollInterval = window.setInterval(async () => {
      try {
        const [ordersRes, reviewsRes, messagesRes, returnsRes, supportRes] =
          await Promise.allSettled([
            fetchStoreOrders(storeId),
            fetchStoreReviews(storeId),
            fetchStoreMessages(storeId),
            fetchStoreReturnRequests(storeId),
            fetchPlatformSupportMessages(storeId),
          ]);

        if (ordersRes.status === 'fulfilled') {
          const latestOrders = ordersRes.value;
          const brandNewOrders = latestOrders.filter((o) => !knownOrderIdsRef.current.has(o.id));
          if (brandNewOrders.length > 0) {
            brandNewOrders.forEach((o) => knownOrderIdsRef.current.add(o.id));
            const newest = brandNewOrders[0];
            emitLiveAlert(
              'new_orders',
              lang === 'bn' ? `নতুন অর্ডার — ${storeName}` : `New Order — ${storeName}`,
              `${newest.customer_name} · ${formatTaka(newest.total_amount, lang)}`,
              { id: `order-poll-${newest.id}` }
            );
          }
          setOrders(latestOrders);
        }

        if (reviewsRes.status === 'fulfilled') {
          const latestReviews = reviewsRes.value;
          const brandNewReviews = latestReviews.filter((r) => !knownReviewIdsRef.current.has(r.id));
          if (brandNewReviews.length > 0) {
            brandNewReviews.forEach((r) => knownReviewIdsRef.current.add(r.id));
            const newest = brandNewReviews[0];
            emitLiveAlert(
              'new_reviews',
              lang === 'bn' ? 'নতুন কাস্টমার রিভিউ' : 'New Customer Review',
              `${newest.customer_name} (${newest.rating}★): ${newest.comment.slice(0, 60)}`,
              { id: `review-poll-${newest.id}` }
            );
          }
          setReviews(latestReviews);
        }

        if (messagesRes.status === 'fulfilled') {
          const { messages: latestMessages, tableMissing } = messagesRes.value;
          setMessagesTableMissing(tableMissing);
          const brandNewCustomerMessages = latestMessages.filter(
            (m) => !knownMessageIdsRef.current.has(m.id) && m.sender_type === 'customer'
          );
          latestMessages.forEach((m) => knownMessageIdsRef.current.add(m.id));
          if (brandNewCustomerMessages.length > 0) {
            const newest = brandNewCustomerMessages[0];
            emitLiveAlert(
              'new_messages',
              lang === 'bn'
                ? `নতুন মেসেজ — ${newest.customer_name}`
                : `New Message — ${newest.customer_name}`,
              newest.message.slice(0, 80),
              { id: `msg-poll-${newest.id}` }
            );
          }
          setMessages(latestMessages);
        }

        if (returnsRes.status === 'fulfilled') {
          const { requests: latestReturns, tableMissing } = returnsRes.value;
          setReturnRequestsTableMissing(tableMissing);
          const brandNewReturns = latestReturns.filter((r) => !knownReturnIdsRef.current.has(r.id));
          latestReturns.forEach((r) => knownReturnIdsRef.current.add(r.id));
          if (brandNewReturns.length > 0) {
            const newest = brandNewReturns[0];
            emitLiveAlert(
              'cancellations_returns',
              lang === 'bn'
                ? `নতুন রিটার্ন অনুরোধ — ${newest.customer_name}`
                : `New Return Request — ${newest.customer_name}`,
              newest.reason.slice(0, 80) ||
                `#${newest.order_number || newest.order_id?.slice(0, 8) || newest.id.slice(0, 8)}`,
              { id: `ret-poll-${newest.id}` }
            );
          }
          setReturnRequests(latestReturns);
        }

        if (supportRes.status === 'fulfilled') {
          const { messages: latestSupport, tableMissing } = supportRes.value;
          setSupportTableMissing(tableMissing);
          const brandNewReplies = latestSupport.filter(
            (m) => !knownSupportMsgIdsRef.current.has(m.id) && m.sender_role === 'admin'
          );
          latestSupport.forEach((m) => knownSupportMsgIdsRef.current.add(m.id));
          if (brandNewReplies.length > 0) {
            const newest = brandNewReplies[0];
            emitLiveAlert(
              'new_messages',
              lang === 'bn' ? 'Vexiso সাপোর্ট থেকে উত্তর এসেছে' : 'Reply from Vexiso Support',
              newest.message.slice(0, 80),
              { force: true, id: `sup-poll-${newest.id}`, skipAddToList: true }
            );
          }
          setSupportMessages(latestSupport);
        }
      } catch {
        // Silent fallback
      }
    }, 25000);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(pollInterval);
    };
  }, [store?.id, store?.name, lang, emitLiveAlert]);

  const handleUpdateNotifPrefs = (next: NotificationPreferences) => {
    setNotifPrefs(next);
    saveNotificationPrefs(next, store?.id);
  };

  const handleRequestBrowserPush = async () => {
    const perm = await requestBrowserNotificationPermission();
    setPushPermission(perm);
  };

  const handleSendTestNotification = () => {
    emitLiveAlert(
      'new_orders',
      lang === 'bn'
        ? `টেস্ট নোটিফিকেশন — ${store?.name || 'Vexiso'}`
        : `Test Notification — ${store?.name || 'Vexiso'}`,
      lang === 'bn'
        ? 'সাউন্ড এবং লাইভ অ্যালার্ট একদম ঠিকভাবে কাজ করছে!'
        : 'Chime sound and live alert banners are working smoothly!',
      { force: true }
    );
  };

  const handleMarkNotificationRead = async (id: string) => {
    if (!store?.id) return;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    if (!id.startsWith('live-') && !id.startsWith('order-') && !id.startsWith('review-')) {
      try {
        await markNotificationRead(store.id, id);
      } catch {
        // Keep UI responsive even if table policy denies update
      }
    }
  };

  const handleDeleteNotifications = async (ids: string[]) => {
    if (!ids.length) return;
    if (store?.id) {
      try {
        await deleteStoreNotifications(store.id, ids);
      } catch (err) {
        const msg = formatSupabaseError(err, lang);
        emitLiveAlert(
          'daily_summary',
          lang === 'bn' ? 'নোটিফিকেশন মুছা যায়নি' : 'Could not delete notifications',
          msg,
          { force: true, skipAddToList: true, variant: 'error' }
        );
        throw new Error(msg);
      }
    }
    const idSet = new Set(ids);
    setNotifications((prev) => prev.filter((n) => !idSet.has(n.id)));
  };

  const handleClearReadNotifications = async () => {
    if (!store?.id) return;
    try {
      await clearReadStoreNotifications(store.id);
      setNotifications((prev) => prev.filter((n) => !n.is_read));
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'পড়া নোটিফিকেশন মুছা যায়নি' : 'Could not clear read notifications',
        msg,
        { force: true, skipAddToList: true, variant: 'error' }
      );
      throw new Error(msg);
    }
  };

  const handleClearAllNotifications = async () => {
    if (!store?.id) return;
    try {
      await clearAllStoreNotifications(store.id);
      setNotifications([]);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'সব নোটিফিকেশন মুছা যায়নি' : 'Could not clear all notifications',
        msg,
        { force: true, skipAddToList: true, variant: 'error' }
      );
      throw new Error(msg);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!store?.id) return;
    const targetOrder = orders.find((o) => o.id === orderId) ?? null;
    try {
      const res = await deleteStoreOrder(store.id, orderId, targetOrder);
      knownOrderIdsRef.current.delete(orderId);
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      if (res.deletedReturnRequestIds.length > 0) {
        const reqSet = new Set(res.deletedReturnRequestIds);
        res.deletedReturnRequestIds.forEach((id) => knownReturnIdsRef.current.delete(id));
        setReturnRequests((prev) => prev.filter((r) => !reqSet.has(r.id)));
      }
    } catch (err) {
      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'অর্ডার মুছে ফেলা যায়নি' : 'Could not delete order',
        formatSupabaseError(err, lang),
        { force: true, skipAddToList: true, variant: 'error' }
      );
      throw err;
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!store?.id) return;
    const targetProduct = products.find((p) => p.id === productId) ?? null;
    try {
      const cascade = await deleteStoreProduct(store.id, productId, {
        product: targetProduct,
        otherProducts: products.filter((p) => p.id !== productId),
      });
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      if (cascade.deletedLandingPageIds.length > 0) {
        const lpSet = new Set(cascade.deletedLandingPageIds);
        setLandingPages((prev) => prev.filter((lp) => !lpSet.has(lp.id)));
      }
      if (cascade.deletedReviewIds.length > 0) {
        const revSet = new Set(cascade.deletedReviewIds);
        cascade.deletedReviewIds.forEach((id) => knownReviewIdsRef.current.delete(id));
        setReviews((prev) => prev.filter((r) => !revSet.has(r.id)));
      }
    } catch (err) {
      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'পণ্য মুছে ফেলা যায়নি' : 'Could not delete product',
        formatSupabaseError(err, lang),
        { force: true, skipAddToList: true, variant: 'error' }
      );
      throw err;
    }
  };

  const handleProductsChange = (nextProducts: ProductRecord[]) => {
    // Trigger Low Stock alert if a newly added/edited product has <= 5 units
    const prevMap = new Map(products.map((p) => [p.id, p]));
    for (const p of nextProducts) {
      const old = prevMap.get(p.id);
      if (Number(p.stock) <= 5 && (!old || Number(old.stock) > 5)) {
        emitLiveAlert(
          'low_stock',
          lang === 'bn' ? 'কম স্টক সতর্কতা' : 'Low Stock Alert',
          lang === 'bn'
            ? `"${p.title}" এর স্টক মাত্র ${p.stock}টি বাকি আছে।`
            : `"${p.title}" only has ${p.stock} unit(s) left in stock.`,
          { id: `live-lowstock-${p.id}-${p.stock}` }
        );
        break;
      }
    }
    setProducts(nextProducts);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const handleLoadDemoData = async () => {
    if (!store?.id || demoBusy) return;
    setDemoBusy(true);
    try {
      const seeded = await seedStoreDemoData(store.id);

      seeded.orders.forEach((o) => knownOrderIdsRef.current.add(o.id));
      seeded.reviews.forEach((r) => knownReviewIdsRef.current.add(r.id));

      setProducts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const fresh = seeded.products.filter((p) => !existingIds.has(p.id));
        return [...fresh, ...prev];
      });
      setOrders((prev) => {
        const existingIds = new Set(prev.map((o) => o.id));
        const fresh = seeded.orders.filter((o) => !existingIds.has(o.id));
        return [...fresh, ...prev].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
      setReviews((prev) => {
        const existingIds = new Set(prev.map((r) => r.id));
        const fresh = seeded.reviews.filter((r) => !existingIds.has(r.id));
        return [...fresh, ...prev].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });

      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'ডেমো ডেটা সফলভাবে লোড হয়েছে' : 'Demo Data Loaded',
        lang === 'bn'
          ? `${seeded.products.length}টি পণ্য, ${seeded.orders.length}টি অর্ডার এবং ${seeded.reviews.length}টি রিভিউ যোগ করা হয়েছে।`
          : `Added ${seeded.products.length} products, ${seeded.orders.length} orders, and ${seeded.reviews.length} reviews.`,
        { force: true }
      );
    } catch (err) {
      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'ডেমো ডেটা লোড করা যায়নি' : 'Could not load demo data',
        formatSupabaseError(err, lang),
        { force: true, skipAddToList: true }
      );
    } finally {
      setDemoBusy(false);
    }
  };

  const handleConfirmClearDemoData = async () => {
    if (!store?.id || demoBusy) return;
    setDemoBusy(true);
    try {
      const { deletedProductIds, deletedOrderIds, deletedReviewIds } = await clearStoreDemoData(
        store.id,
        products,
        orders,
        reviews
      );

      setProducts((prev) => prev.filter((p) => !deletedProductIds.has(p.id)));
      setOrders((prev) => prev.filter((o) => !deletedOrderIds.has(o.id)));
      setReviews((prev) => prev.filter((r) => !deletedReviewIds.has(r.id)));
      setClearDemoConfirmOpen(false);
      void loadStoreData(store.id);

      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'ডেমো ডেটা মুছে ফেলা হয়েছে' : 'Demo Data Cleared',
        lang === 'bn'
          ? `${deletedProductIds.size}টি ডেমো পণ্য, ${deletedOrderIds.size}টি অর্ডার ও ${deletedReviewIds.size}টি রিভিউ মুছে ফেলা হয়েছে।`
          : `Removed ${deletedProductIds.size} demo products, ${deletedOrderIds.size} orders, and ${deletedReviewIds.size} reviews.`,
        { force: true, skipAddToList: true }
      );
    } catch (err) {
      emitLiveAlert(
        'daily_summary',
        lang === 'bn' ? 'ডেমো ডেটা মুছা যায়নি' : 'Could not clear demo data',
        formatSupabaseError(err, lang),
        { force: true, skipAddToList: true }
      );
    } finally {
      setDemoBusy(false);
    }
  };

  // Floating Top Live Toast Alert (renders smoothly above both Admin Panel, Modals & Live Storefront)
  const toastNode = activeToast ? (
    <div
      role={activeToast.variant === 'error' ? 'alert' : 'status'}
      aria-live={activeToast.variant === 'error' ? 'assertive' : 'polite'}
      className={`fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[80] text-white rounded-xl shadow-2xl border p-3.5 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-200 ${
        activeToast.variant === 'error'
          ? 'bg-rose-950 border-rose-500/70'
          : 'bg-slate-900 border-slate-700/80'
      }`}
    >
      <div
        className={`w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 ${
          activeToast.variant === 'error' ? 'bg-rose-600' : 'bg-teal-600'
        }`}
      >
        {activeToast.variant === 'error' ? (
          <AlertCircle className="w-4 h-4" />
        ) : (
          <BellRing className="w-4 h-4" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-xs font-bold text-white leading-snug">{activeToast.title}</p>
        <p
          className={`text-xs leading-relaxed ${
            activeToast.variant === 'error' ? 'text-rose-100' : 'text-slate-300'
          }`}
        >
          {activeToast.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setActiveToast(null)}
        aria-label="Dismiss notification"
        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer ${
          activeToast.variant === 'error'
            ? 'text-rose-200 hover:text-white hover:bg-rose-900'
            : 'text-slate-400 hover:text-white hover:bg-slate-800'
        }`}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  const loadingAccentColor = resolveLoadingAccentColor(
    cachedStoreColor,
    platformSettings?.platform_brand_color ?? platformBranding?.platform_brand_color
  );
  const loadingLogoUrl =
    platformSettings?.platform_logo_url ?? platformBranding?.platform_logo_url ?? null;
  const loadingPlatformName =
    platformSettings?.platform_name ?? platformBranding?.platform_name ?? 'Vexiso';
  const aiLogoUrl =
    platformSettings?.ai_logo_url ?? platformBranding?.ai_logo_url ?? null;

  const renderWorkspaceLoader = (message: string) => (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <div
          className="relative w-20 h-20 rounded-3xl bg-white dark:bg-slate-900 flex items-center justify-center border transition-colors"
          style={{
            borderColor: hexToRgba(loadingAccentColor, 0.28),
            boxShadow: `0 0 0 6px ${hexToRgba(loadingAccentColor, 0.08)}, 0 10px 26px -8px ${hexToRgba(loadingAccentColor, 0.2)}`,
          }}
        >
          <span
            className="absolute inset-0 rounded-3xl border-2 animate-pulse pointer-events-none"
            style={{ borderColor: hexToRgba(loadingAccentColor, 0.32) }}
            aria-hidden="true"
          />
          {loadingLogoUrl && !loadingLogoFailed ? (
            <img
              src={loadingLogoUrl}
              alt={loadingPlatformName}
              referrerPolicy="no-referrer"
              onError={() => setLoadingLogoFailed(true)}
              className="w-14 h-14 rounded-2xl object-contain"
            />
          ) : (
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center font-display text-2xl font-extrabold tracking-tight"
              style={{
                backgroundColor: loadingAccentColor,
                color: getContrastTextColor(loadingAccentColor),
              }}
              aria-label={loadingPlatformName}
            >
              V
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-2">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{message}</p>
          <div
            className="w-28 h-1 rounded-full overflow-hidden"
            style={{ backgroundColor: hexToRgba(loadingAccentColor, 0.16) }}
            aria-hidden="true"
          >
            <div
              className="h-full w-1/2 rounded-full animate-pulse"
              style={{ backgroundColor: loadingAccentColor }}
            />
          </div>
        </div>
      </div>
    </div>
  );

  // Initial auth loading screen
  if (!authReady) {
    return renderWorkspaceLoader(
      lang === 'bn' ? `${loadingPlatformName} লোড হচ্ছে...` : `Loading ${loadingPlatformName}...`
    );
  }

  // Unauthenticated -> Seller Sign Up / Login
  if (!session) {
    return <AuthScreen lang={lang} onToggleLang={handleToggleLang} />;
  }

  // Fetching seller's store row
  if (storeLoading) {
    return renderWorkspaceLoader(
      lang === 'bn' ? 'আপনার দোকানের তথ্য লোড হচ্ছে...' : 'Loading your store workspace...'
    );
  }

  // Store lookup error state with retry
  if (storeError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3 text-rose-700 dark:text-rose-400">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h1 className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'দোকানের তথ্য লোড করা যায়নি' : 'Could not load store'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">{storeError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => loadStoreForUser(session.user.id)}
              style={{
                backgroundColor: loadingAccentColor,
                color: getContrastTextColor(loadingAccentColor),
              }}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer hover:opacity-95 transition-opacity"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'লগ আউট' : 'Sign Out'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // First login -> Onboarding Wizard
  if (!store) {
    return (
      <OnboardingWizard
        userId={session.user.id}
        userEmail={session.user.email}
        lang={lang}
        onToggleLang={handleToggleLang}
        onSignOut={handleSignOut}
        onStoreCreated={(created) => setStore(created)}
      />
    );
  }

  const isVip = isVipStore(store);
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending_12h').length;
  const unreadMessagesCount = messages.filter(
    (m) => m.sender_type === 'customer' && !m.is_read && !m.seller_reply
  ).length;
  const unreadSupportCount = supportMessages.filter(
    (m) => m.sender_role === 'admin' && !m.is_read
  ).length;
  const hasDemoData = hasAnyDemoRecords(store.id, products, orders, reviews);

  return (
    <>
      {toastNode}
      <AppShell
        store={store}
        lang={lang}
        isVip={isVip}
        themeMode={themeMode}
        onChangeThemeMode={setThemeMode}
        activeSection={activeSection}
        canGoBack={canGoBack}
        onGoBack={handleGoBack}
        mobileMoreOpen={mobileMoreOpen}
        onOpenMobileMore={handleOpenMobileMore}
        onCloseMobileMore={handleCloseMobileMore}
        onSelectFromMore={handleSelectFromMore}
        hasDemoData={hasDemoData}
        demoBusy={demoBusy}
        onLoadDemoData={handleLoadDemoData}
        onRequestClearDemoData={() => setClearDemoConfirmOpen(true)}
        pendingOrdersCount={pendingOrdersCount}
        unreadMessagesCount={unreadMessagesCount}
        unreadSupportCount={unreadSupportCount}
        notifications={notifications}
        bellOpen={bellOpen}
        onToggleBell={handleToggleBell}
        onCloseBell={() => setBellOpen(false)}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onDeleteNotifications={handleDeleteNotifications}
        onClearReadNotifications={handleClearReadNotifications}
        onClearAllNotifications={handleClearAllNotifications}
        onSelectSection={handleJumpToSection}
        onOpenNotifications={handleOpenNotifications}
        onOpenSupport={() => handleDrillDownSection('support')}
        aiLogoUrl={aiLogoUrl}
        onOpenAiAssistant={() => setAiDrawerOpen(true)}
        onOpenSubscription={isVip ? undefined : () => setSubscriptionModalOpen(true)}
        onOpenPlatformTerms={() => setPlatformTermsOpen(true)}
        onToggleLang={handleToggleLang}
        onSignOut={handleSignOut}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            store={store}
            lang={lang}
            isVip={isVip}
            products={products}
            orders={orders}
            loading={dataLoading}
            platformSettings={platformSettings}
            onOpenSubscription={isVip ? undefined : () => setSubscriptionModalOpen(true)}
            onNavigate={handleDrillDownSection}
            onDeleteOrder={handleDeleteOrder}
            onDeleteProduct={handleDeleteProduct}
          />
        )}

        {activeSection === 'products' && (
          <ProductsView
            storeId={store.id}
            storeCategory={
              parseCustomCategoriesField(store.custom_categories).length > 0
                ? serializeStoreCategories(parseCustomCategoriesField(store.custom_categories))
                : store.category
            }
            primaryColor={store.primary_color}
            lang={lang}
            products={products}
            loading={dataLoading}
            onProductsChange={handleProductsChange}
            onProductCascadeDeleted={(_productId, cascade) => {
              if (cascade.deletedLandingPageIds.length > 0) {
                const lpSet = new Set(cascade.deletedLandingPageIds);
                setLandingPages((prev) => prev.filter((lp) => !lpSet.has(lp.id)));
              }
              if (cascade.deletedReviewIds.length > 0) {
                const revSet = new Set(cascade.deletedReviewIds);
                cascade.deletedReviewIds.forEach((id) => knownReviewIdsRef.current.delete(id));
                setReviews((prev) => prev.filter((r) => !revSet.has(r.id)));
              }
            }}
            onManageStoreCategories={() => handleDrillDownSection('design')}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'landing_pages' && (
          <LandingPagesView
            store={store}
            lang={lang}
            products={products}
            landingPages={landingPages}
            tableMissing={landingPagesTableMissing}
            loading={dataLoading}
            onLandingPagesChange={setLandingPages}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'orders' && (
          <OrdersView
            storeId={store.id}
            store={store}
            lang={lang}
            orders={orders}
            products={products}
            reviews={reviews}
            returnRequests={returnRequests}
            returnRequestsTableMissing={returnRequestsTableMissing}
            loading={dataLoading}
            onOrdersChange={setOrders}
            onProductsChange={handleProductsChange}
            onManualOrderCreated={(createdOrder) => {
              knownOrderIdsRef.current.add(createdOrder.id);
            }}
            onReviewsChange={setReviews}
            onReturnRequestsChange={setReturnRequests}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'reviews' && (
          <ReviewsView
            storeId={store.id}
            storeName={store.name}
            lang={lang}
            reviews={reviews}
            products={products}
            loading={dataLoading}
            onReviewsChange={setReviews}
            onReviewHidden={(msg) =>
              emitLiveAlert(
                'new_reviews',
                lang === 'bn' ? 'প্যানেল থেকে রিভিউ সরানো হয়েছে' : 'Review Hidden from Seller Panel',
                msg,
                { force: true, skipAddToList: true }
              )
            }
          />
        )}

        {activeSection === 'messages' && (
          <MessagesView
            store={store}
            lang={lang}
            messages={messages}
            loading={dataLoading}
            tableMissing={messagesTableMissing}
            onMessagesChange={setMessages}
            onRefresh={async () => {
              const { messages: refreshed, tableMissing } = await fetchStoreMessages(store.id);
              setMessages(refreshed);
              setMessagesTableMissing(tableMissing);
              knownMessageIdsRef.current = new Set(refreshed.map((m) => m.id));
            }}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'design' && (
          <DesignView
            store={store}
            lang={lang}
            products={products}
            themeMode={themeMode}
            onChangeThemeMode={setThemeMode}
            onStoreUpdated={(updated) => setStore(updated)}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'payments' && (
          <PaymentsView
            store={store}
            lang={lang}
            onStoreUpdated={(updated) => setStore(updated)}
          />
        )}

        {activeSection === 'notifications' && (
          <NotificationsView
            lang={lang}
            initialTab={notifInitialTab}
            notifications={notifications}
            notifPrefs={notifPrefs}
            browserPushPermission={pushPermission}
            onMarkRead={handleMarkNotificationRead}
            onMarkAllRead={handleMarkAllNotificationsRead}
            onDeleteNotifications={handleDeleteNotifications}
            onClearReadNotifications={handleClearReadNotifications}
            onClearAllNotifications={handleClearAllNotifications}
            onUpdatePrefs={handleUpdateNotifPrefs}
            onSendTestNotification={handleSendTestNotification}
            onRequestBrowserPush={handleRequestBrowserPush}
          />
        )}

        {activeSection === 'coupons' && (
          <CouponsView
            store={store}
            lang={lang}
            onStoreUpdated={(updated) => setStore(updated)}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'customers' && (
          <CustomersView
            store={store}
            lang={lang}
            orders={orders}
            reviews={reviews}
            onStoreUpdated={(updated) => setStore(updated)}
            onMessagesDeleted={(deletedIds) => {
              const idSet = new Set(deletedIds);
              deletedIds.forEach((id) => knownMessageIdsRef.current.delete(id));
              setMessages((prev) => prev.filter((m) => !idSet.has(m.id)));
            }}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'blocklist' && (
          <BlockListView
            store={store}
            lang={lang}
            onStoreUpdated={(updated) => setStore(updated)}
          />
        )}

        {activeSection === 'marketing' && (
          <MarketingPoliciesView
            store={store}
            lang={lang}
            onStoreUpdated={(updated) => setStore(updated)}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'account' && (
          <AccountProfileView
            store={store}
            lang={lang}
            session={session}
            onStoreUpdated={(updated) => setStore(updated)}
            onSignOut={handleSignOut}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}

        {activeSection === 'support' && (
          <HelpSupportView
            store={store}
            lang={lang}
            platformSettings={platformSettings}
            supportMessages={supportMessages}
            loading={dataLoading}
            tableMissing={supportTableMissing}
            onSupportMessagesChange={setSupportMessages}
            onRefresh={async () => {
              const { messages: refreshed, tableMissing } = await fetchPlatformSupportMessages(
                store.id
              );
              setSupportMessages(refreshed);
              setSupportTableMissing(tableMissing);
              knownSupportMsgIdsRef.current = new Set(refreshed.map((m) => m.id));
            }}
            onErrorToast={(title, message) =>
              emitLiveAlert('daily_summary', title, message, {
                force: true,
                skipAddToList: true,
                variant: 'error',
              })
            }
          />
        )}
      </AppShell>

      <ConfirmDialog
        open={clearDemoConfirmOpen}
        title={lang === 'bn' ? 'ডেমো ডেটা মুছে ফেলবেন?' : 'Clear Demo Data?'}
        message={
          lang === 'bn'
            ? 'এতে টেস্ট মোডে তৈরি করা সব স্যাম্পল পণ্য, ডেমো অর্ডার এবং ডেমো রিভিউ আপনার Supabase ডেটাবেজ থেকে স্থায়ীভাবে মুছে যাবে। আপনার নিজস্ব আসল পণ্য বা অর্ডার অক্ষুণ্ণ থাকবে।'
            : 'This will permanently delete all Test Mode sample products, demo orders, and demo reviews from your Supabase database. Your own real products and orders will remain untouched.'
        }
        confirmLabel={lang === 'bn' ? 'ডেমো মুছে ফেলুন' : 'Clear Demo Data'}
        cancelLabel={lang === 'bn' ? 'বাতিল' : 'Cancel'}
        loading={demoBusy}
        onConfirm={handleConfirmClearDemoData}
        onCancel={() => setClearDemoConfirmOpen(false)}
      />

      <VexisoTermsModal
        open={platformTermsOpen}
        lang={lang}
        onClose={() => setPlatformTermsOpen(false)}
      />

      {!isVip && (
        <SubscriptionModal
          open={subscriptionModalOpen}
          store={store}
          lang={lang}
          platformSettings={platformSettings}
          plans={subscriptionPlans}
          requests={subscriptionRequests}
          onClose={() => setSubscriptionModalOpen(false)}
          onRequestSubmitted={(created) => {
            setSubscriptionRequests((prev) => [created, ...prev]);
          }}
        />
      )}

      <VexisoAiDrawer
        open={aiDrawerOpen}
        store={store}
        lang={lang}
        aiLogoUrl={aiLogoUrl}
        onClose={() => setAiDrawerOpen(false)}
      />
    </>
  );
}
