import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CreditCard,
  Crown,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  LayoutDashboard,
  LayoutTemplate,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquare,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  getContrastTextColor,
  getReadableAccentText,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import { COPY, formatDateTime, PLAN_META } from '../lib/i18n';
import { formatStoreSubdomain, getSellerStorefrontUrl } from '../lib/storeUrl';
import type { SellerThemeMode } from '../lib/theme';
import {
  AdminSection,
  isVipStore,
  Language,
  NotificationRecord,
  StoreRecord,
} from '../types/vexiso';
import { AppearanceSelector } from './AppearanceSelector';

interface AppShellProps {
  store: StoreRecord;
  lang: Language;
  isVip?: boolean;
  themeMode?: SellerThemeMode;
  onChangeThemeMode?: (mode: SellerThemeMode) => void;
  activeSection: AdminSection;
  canGoBack: boolean;
  onGoBack: () => void;
  mobileMoreOpen: boolean;
  onOpenMobileMore: () => void;
  onCloseMobileMore: () => void;
  onSelectFromMore: (section: AdminSection) => void;
  hasDemoData: boolean;
  demoBusy: boolean;
  onLoadDemoData: () => void;
  onRequestClearDemoData: () => void;
  pendingOrdersCount: number;
  unreadMessagesCount?: number;
  unreadSupportCount?: number;
  notifications: NotificationRecord[];
  bellOpen: boolean;
  onToggleBell: () => void;
  onCloseBell: () => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onDeleteNotifications: (ids: string[]) => Promise<void>;
  onClearReadNotifications: () => Promise<void>;
  onClearAllNotifications: () => Promise<void>;
  onSelectSection: (section: AdminSection) => void;
  onOpenNotifications: (tab?: 'alerts' | 'settings') => void;
  onOpenSupport?: () => void;
  aiLogoUrl?: string | null;
  onOpenAiAssistant?: () => void;
  onOpenSubscription?: () => void;
  onOpenPlatformTerms?: () => void;
  onToggleLang: () => void;
  onOpenStorePreview?: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell({
  store,
  lang,
  isVip = false,
  themeMode = 'system',
  onChangeThemeMode,
  activeSection,
  canGoBack,
  onGoBack,
  mobileMoreOpen,
  onOpenMobileMore,
  onCloseMobileMore,
  onSelectFromMore,
  hasDemoData,
  demoBusy,
  onLoadDemoData,
  onRequestClearDemoData,
  pendingOrdersCount,
  unreadMessagesCount = 0,
  unreadSupportCount = 0,
  notifications,
  bellOpen,
  onToggleBell,
  onCloseBell,
  onMarkNotificationRead,
  onDeleteNotifications,
  onClearReadNotifications,
  onClearAllNotifications,
  onSelectSection,
  onOpenNotifications,
  onOpenSupport,
  aiLogoUrl,
  onOpenAiAssistant,
  onOpenSubscription,
  onOpenPlatformTerms,
  onToggleLang,
  onSignOut,
  children,
}: AppShellProps) {
  const t = COPY[lang];
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [aiLogoImgFailed, setAiLogoImgFailed] = useState(false);
  const [deletingBellId, setDeletingBellId] = useState<string | null>(null);
  const [clearingBellRead, setClearingBellRead] = useState(false);
  const [clearingBellAll, setClearingBellAll] = useState(false);
  const [bellError, setBellError] = useState<string | null>(null);

  React.useEffect(() => {
    setAiLogoImgFailed(false);
  }, [aiLogoUrl]);

  React.useEffect(() => {
    setLogoImgFailed(false);
  }, [store.logo_url]);

  React.useEffect(() => {
    if (!bellOpen) setBellError(null);
  }, [bellOpen]);

  const readCount = notifications.filter((n) => n.is_read).length;

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const vipAccount = Boolean(isVip || isVipStore(store));
  const hideSubscription = vipAccount || !onOpenSubscription;
  const planMeta = PLAN_META[store.plan || 'starter'] ?? PLAN_META.starter;
  const brandColor = store.primary_color || '#0F766E';
  const brandContrastText = getContrastTextColor(brandColor);
  const brandIsLight = isLightHexColor(brandColor);
  const brandAccentText = getReadableAccentText(brandColor);
  const activeTabStyle: React.CSSProperties = {
    backgroundColor: hexToRgba(brandColor, brandIsLight ? 0.22 : 0.11),
    color: brandAccentText,
    boxShadow: `inset 0 0 0 1px ${hexToRgba(brandColor, brandIsLight ? 0.48 : 0.25)}`,
  };
  const brandButtonStyle: React.CSSProperties = {
    backgroundColor: brandColor,
    color: brandContrastText,
    boxShadow: `0 2px 10px ${hexToRgba(brandColor, 0.28)}`,
    border: brandIsLight ? `1px solid ${hexToRgba(brandColor, 0.65)}` : '1px solid transparent',
  };
  const subdomainPreview = formatStoreSubdomain(store.subdomain, store.name);
  const sellerStorefrontUrl = getSellerStorefrontUrl(store);

  const navItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'products', label: t.nav.products, icon: Package },
    {
      id: 'orders',
      label: t.nav.orders,
      icon: ShoppingBag,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { id: 'reviews', label: t.nav.reviews, icon: MessageSquare },
    {
      id: 'messages',
      label: lang === 'bn' ? 'মেসেজ' : 'Messages',
      icon: MessageCircle,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    {
      id: 'design',
      label: lang === 'bn' ? 'দোকান ডিজাইন' : 'Store Design',
      icon: Palette,
    },
    {
      id: 'payments',
      label: lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery',
      icon: CreditCard,
    },
  ];

  const manageShopItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    iconTint: string;
  }> = [
    {
      id: 'landing_pages',
      label: lang === 'bn' ? 'ল্যান্ডিং পেজ বিল্ডার' : 'Landing Page Builder',
      icon: LayoutTemplate,
      iconTint: 'text-teal-700 bg-teal-50',
    },
    {
      id: 'coupons',
      label: lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes',
      icon: Tag,
      iconTint: 'text-indigo-600 bg-indigo-50',
    },
    {
      id: 'customers',
      label: lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers',
      icon: Users,
      iconTint: 'text-cyan-600 bg-cyan-50',
    },
    {
      id: 'blocklist',
      label: lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fake Order Block List',
      icon: ShieldAlert,
      iconTint: 'text-rose-600 bg-rose-50',
    },
    {
      id: 'marketing',
      label: lang === 'bn' ? 'মার্কেটিং ও পলিসি' : 'Marketing & Policies',
      icon: Megaphone,
      iconTint: 'text-violet-600 bg-violet-50',
    },
  ];

  const allSectionLabels: Record<AdminSection, string> = {
    dashboard: t.nav.dashboard,
    products: t.nav.products,
    landing_pages: lang === 'bn' ? 'ল্যান্ডিং পেজ বিল্ডার' : 'Landing Page Builder',
    orders: t.nav.orders,
    reviews: t.nav.reviews,
    messages: lang === 'bn' ? 'কাস্টমার মেসেজ' : 'Customer Messages',
    design: lang === 'bn' ? 'দোকান ডিজাইন ও সেটিংস' : 'Store Design & Settings',
    payments: lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery',
    notifications: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
    coupons: lang === 'bn' ? 'প্রোমো কোড ও কুপন' : 'Promo Codes',
    customers: lang === 'bn' ? 'কাস্টমার তালিকা' : 'Customers',
    blocklist: lang === 'bn' ? 'ফেক অর্ডার ব্লক লিস্ট' : 'Fake Order Block List',
    marketing: lang === 'bn' ? 'মার্কেটিং ও পলিসি' : 'Marketing & Policies',
    account: lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile',
    support: lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support',
  };

  const activeNavLabel = allSectionLabels[activeSection] ?? t.nav.dashboard;

  const isMoreSectionActive =
    activeSection === 'landing_pages' ||
    activeSection === 'messages' ||
    activeSection === 'design' ||
    activeSection === 'payments' ||
    activeSection === 'coupons' ||
    activeSection === 'customers' ||
    activeSection === 'blocklist' ||
    activeSection === 'marketing' ||
    activeSection === 'account' ||
    activeSection === 'support';

  const moreBadgeCount = unreadMessagesCount + unreadSupportCount;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {/* Brand Row */}
        <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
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
                <Store className="w-4 h-4" />
              )}
            </div>
            {!sidebarCollapsed && (
              <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                Vexiso
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Store Identity */}
        {!sidebarCollapsed && (
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800/80">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {store.name}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="truncate">{subdomainPreview}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-medium text-slate-700 dark:text-slate-200">
                {vipAccount ? 'VIP' : lang === 'bn' ? planMeta.bn : planMeta.en}
              </span>
            </div>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                style={active ? activeTabStyle : undefined}
                className={`w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer whitespace-nowrap ${
                  active
                    ? 'font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? '' : 'text-slate-500 dark:text-slate-400'}`}
                />
                {!sidebarCollapsed && <span className="flex-1 text-left truncate">{item.label}</span>}
                {!sidebarCollapsed && item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-bold bg-[#EF4444] text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Manage Shop / Growth Tools */}
          <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {lang === 'bn' ? 'দোকান ম্যানেজ' : 'Manage Shop'}
              </p>
            )}
            {manageShopItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  style={active ? activeTabStyle : undefined}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer whitespace-nowrap ${
                    active
                      ? 'font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? '' : 'text-slate-500 dark:text-slate-400'}`}
                  />
                  {!sidebarCollapsed && (
                    <span className="flex-1 text-left truncate">{item.label}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Sidebar Footer */}
        <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          {!sidebarCollapsed && onChangeThemeMode && (
            <div className="pb-1">
              <AppearanceSelector
                mode={themeMode}
                onChange={onChangeThemeMode}
                lang={lang}
                primaryColor={brandColor}
                compact
              />
            </div>
          )}
          <button
            type="button"
            disabled={demoBusy}
            onClick={() => {
              if (hasDemoData) {
                onRequestClearDemoData();
              } else {
                onLoadDemoData();
              }
            }}
            title={
              sidebarCollapsed
                ? hasDemoData
                  ? lang === 'bn'
                    ? 'ডেমো ডেটা মুছে ফেলুন (টেস্ট মোড বন্ধ)'
                    : 'Clear Demo Data (Exit Test Mode)'
                  : lang === 'bn'
                    ? 'ডেমো ডেটা লোড করুন (টেস্ট মোড)'
                    : 'Load Demo Data (Test Mode)'
                : undefined
            }
            className={`w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
              hasDemoData
                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200'
            }`}
          >
            {demoBusy ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            ) : hasDemoData ? (
              <Trash2 className="w-4 h-4 shrink-0" />
            ) : (
              <Database className="w-4 h-4 shrink-0" />
            )}
            {!sidebarCollapsed && (
              <span className="truncate">
                {demoBusy
                  ? hasDemoData
                    ? lang === 'bn'
                      ? 'ডেমো মুছে ফেলা হচ্ছে...'
                      : 'Clearing Demo Data...'
                    : lang === 'bn'
                      ? 'ডেমো লোড হচ্ছে...'
                      : 'Loading Demo Data...'
                  : hasDemoData
                    ? lang === 'bn'
                      ? 'ডেমো ডেটা মুছে ফেলুন'
                      : 'Clear Demo Data'
                    : lang === 'bn'
                      ? 'ডেমো ডেটা লোড করুন'
                      : 'Load Demo Data'}
              </span>
            )}
          </button>

          {!hideSubscription && (
            <button
              type="button"
              onClick={onOpenSubscription}
              title={
                sidebarCollapsed
                  ? lang === 'bn'
                    ? 'সাবস্ক্রিপশন ও প্ল্যান'
                    : 'Subscription & Plan'
                  : undefined
              }
              className="w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium text-amber-800 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/40 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 border border-amber-200/80 dark:border-amber-800/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              {!sidebarCollapsed && (
                <span>{lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectSection('account')}
            title={
              sidebarCollapsed
                ? lang === 'bn'
                  ? 'আমার অ্যাকাউন্ট ও প্রোফাইল'
                  : 'Account & Profile'
                : undefined
            }
            style={activeSection === 'account' ? activeTabStyle : undefined}
            className={`w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'account'
                ? 'font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {store.owner_avatar_url ? (
              <img
                src={store.owner_avatar_url}
                alt={store.owner_name || 'Account'}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-md object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <User className="w-4 h-4 shrink-0" />
            )}
            {!sidebarCollapsed && (
              <span className="truncate">
                {lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenNotifications('settings')}
            title={
              sidebarCollapsed
                ? lang === 'bn'
                  ? 'নোটিফিকেশন সেটিংস'
                  : 'Notification Settings'
                : undefined
            }
            style={activeSection === 'notifications' ? activeTabStyle : undefined}
            className={`w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'notifications'
                ? 'font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && (
              <span>{lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('support')}
            title={
              sidebarCollapsed
                ? lang === 'bn'
                  ? 'হেল্প ও সাপোর্ট'
                  : 'Help & Support'
                : undefined
            }
            style={activeSection === 'support' ? activeTabStyle : undefined}
            className={`relative w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'support'
                ? 'font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div className="relative shrink-0">
              <Headphones className="w-4 h-4" />
              {sidebarCollapsed && unreadSupportCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#EF4444] text-white text-[9px] font-mono font-bold flex items-center justify-center">
                  {unreadSupportCount > 9 ? '9+' : unreadSupportCount}
                </span>
              )}
            </div>
            {!sidebarCollapsed && (
              <>
                <span className="flex-1 text-left truncate">
                  {lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support'}
                </span>
                {unreadSupportCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-bold bg-[#EF4444] text-white">
                    {unreadSupportCount > 9 ? '9+' : unreadSupportCount}
                  </span>
                )}
              </>
            )}
          </button>

          {onOpenPlatformTerms && (
            <button
              type="button"
              onClick={onOpenPlatformTerms}
              title={
                sidebarCollapsed
                  ? lang === 'bn'
                    ? 'Vexiso প্ল্যাটফর্ম শর্তাবলী'
                    : 'Vexiso Platform Terms'
                  : undefined
              }
              className="w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && (
                <span>{lang === 'bn' ? 'Vexiso প্ল্যাটফর্ম শর্তাবলী' : 'Vexiso Platform Terms'}</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            title={sidebarCollapsed ? t.nav.signOut : undefined}
            className="w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{t.nav.signOut}</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Left Zone: Universal Top-Left Back Arrow (on every non-Dashboard section) + Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {activeSection !== 'dashboard' || canGoBack ? (
              <button
                type="button"
                onClick={onGoBack}
                aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 active:scale-[0.94] transition-all duration-150 ease-out shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div
                className={`lg:hidden w-7 h-7 rounded-md flex items-center justify-center shrink-0 overflow-hidden ${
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
                  <Store className="w-3.5 h-3.5" />
                )}
              </div>
            )}
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 truncate max-w-[160px]">
                {store.name}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          {/* Right Zone: Language, Full-Screen Notifications Bell, View Store */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              aria-label="Toggle language"
              className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            {/* Vexiso Seller AI Assistant Shortcut */}
            <button
              type="button"
              onClick={onOpenAiAssistant ?? onOpenSupport ?? (() => onSelectSection('support'))}
              title={lang === 'bn' ? 'Vexiso সেলার AI' : 'Vexiso Seller AI'}
              aria-label={lang === 'bn' ? 'Vexiso সেলার AI' : 'Vexiso Seller AI'}
              className="relative min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {aiLogoUrl && !aiLogoImgFailed ? (
                <img
                  src={aiLogoUrl}
                  alt="Vexiso Seller AI"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-contain"
                  onError={() => setAiLogoImgFailed(true)}
                />
              ) : (
                <span
                  style={{ color: brandColor }}
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                >
                  <Sparkles className="w-4.5 h-4.5" />
                </span>
              )}
            </button>

            {/* Notifications Bell -> Opens Clean Header Bell Notification Panel */}
            <button
              type="button"
              onClick={onToggleBell}
              aria-label={t.header.notifications}
              aria-expanded={bellOpen}
              style={bellOpen || activeSection === 'notifications' ? activeTabStyle : undefined}
              className={`relative min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer ${
                bellOpen || activeSection === 'notifications'
                  ? ''
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Prominent "View Store" Primary Action */}
            <button
              type="button"
              onClick={() => {
                window.location.href = sellerStorefrontUrl;
              }}
              style={brandButtonStyle}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 sm:px-4 py-1.5 text-xs font-semibold rounded-lg hover:brightness-95 active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {lang === 'en' ? 'View My Store' : 'আমার দোকান দেখুন'}
              </span>
              <span className="sm:hidden">
                {lang === 'en' ? 'View Store' : 'আমার দোকান'}
              </span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (< lg) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe">
        <div className="grid grid-cols-5 h-[56px] items-center">
          {[
            { id: 'dashboard' as const, label: t.nav.dashboard, icon: LayoutDashboard },
            { id: 'products' as const, label: t.nav.products, icon: Package },
            {
              id: 'orders' as const,
              label: t.nav.orders,
              icon: ShoppingBag,
              badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
            },
            { id: 'reviews' as const, label: t.nav.reviews, icon: MessageSquare },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                }}
                style={active ? { color: brandAccentText } : undefined}
                className={`relative min-w-0 min-h-[48px] px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] leading-none font-medium active:scale-[0.92] transition-all duration-150 ease-out cursor-pointer ${
                  active ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 inset-x-3 h-[2.5px] rounded-b-full"
                    style={{ backgroundColor: brandColor }}
                    aria-hidden="true"
                  />
                )}
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono tabular-nums font-bold flex items-center justify-center">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              if (mobileMoreOpen) onCloseMobileMore();
              else onOpenMobileMore();
            }}
            style={isMoreSectionActive ? { color: brandAccentText } : undefined}
            className={`relative min-w-0 min-h-[48px] px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] leading-none font-medium active:scale-[0.92] transition-all duration-150 ease-out cursor-pointer ${
              isMoreSectionActive ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isMoreSectionActive && (
              <span
                className="absolute top-0 inset-x-3 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: brandColor }}
                aria-hidden="true"
              />
            )}
            <div className="relative">
              <Menu className="w-5 h-5" />
              {moreBadgeCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono tabular-nums font-bold flex items-center justify-center">
                  {moreBadgeCount > 9 ? '9+' : moreBadgeCount}
                </span>
              )}
            </div>
            <span className="truncate max-w-full">{t.nav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet Drawer */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end"
          onClick={onCloseMobileMore}
        >
          <div
            className="w-full max-h-[88vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-2xl p-5 pb-8 space-y-4 border-t border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onGoBack}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 truncate">
                    {store.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {subdomainPreview} · {vipAccount ? 'VIP' : lang === 'bn' ? planMeta.bn : planMeta.en}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobileMore}
                aria-label="Close menu"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Appearance Toggle (Light / Dark / System Default) */}
            {onChangeThemeMode && (
              <div className="space-y-1.5">
                <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {lang === 'bn' ? 'অ্যাপিয়ারেন্স (থিম মোড)' : 'Appearance'}
                </p>
                <AppearanceSelector
                  mode={themeMode}
                  onChange={onChangeThemeMode}
                  lang={lang}
                  primaryColor={brandColor}
                />
              </div>
            )}

            {/* Customer Engagement: Customers & Messages */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectFromMore('customers')}
                style={activeSection === 'customers' ? activeTabStyle : undefined}
                className={`min-h-[54px] px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  activeSection === 'customers'
                    ? 'border-transparent font-semibold'
                    : 'bg-cyan-50/70 dark:bg-cyan-950/30 border-cyan-200/80 dark:border-cyan-800/60 text-slate-800 dark:text-slate-100 hover:bg-cyan-50 dark:hover:bg-cyan-950/50'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {lang === 'bn' ? 'কাস্টমার' : 'Customers'}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {lang === 'bn' ? 'তালিকা ও অর্ডার' : 'Directory & orders'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectFromMore('messages')}
                style={activeSection === 'messages' ? activeTabStyle : undefined}
                className={`min-h-[54px] px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  activeSection === 'messages'
                    ? 'border-transparent font-semibold'
                    : 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-800/60 text-slate-800 dark:text-slate-100 hover:bg-teal-50 dark:hover:bg-teal-950/50'
                }`}
              >
                <span className="relative w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                  {unreadMessagesCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono tabular-nums font-bold flex items-center justify-center">
                      {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {lang === 'bn' ? 'মেসেজ' : 'Messages'}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {unreadMessagesCount > 0
                      ? lang === 'bn'
                        ? `${unreadMessagesCount}টি নতুন`
                        : `${unreadMessagesCount} unread`
                      : lang === 'bn'
                        ? 'কাস্টমার চ্যাট'
                        : 'Customer inbox'}
                  </p>
                </div>
              </button>
            </div>

            {/* Store Settings */}
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {lang === 'bn' ? 'দোকান সেটিংস' : 'Store Settings'}
              </p>
              <button
                type="button"
                onClick={() => onSelectFromMore('design')}
                style={activeSection === 'design' ? activeTabStyle : undefined}
                className={`w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium ${
                  activeSection === 'design'
                    ? 'font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: hexToRgba(brandColor, brandIsLight ? 0.24 : 0.14),
                    color: brandAccentText,
                  }}
                >
                  <Palette className="w-4 h-4" />
                </span>
                <span>{lang === 'bn' ? 'দোকান ডিজাইন ও সেটিংস' : 'Store Design & Settings'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectFromMore('payments')}
                style={activeSection === 'payments' ? activeTabStyle : undefined}
                className={`w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium ${
                  activeSection === 'payments'
                    ? 'font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </span>
                <span>{lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery'}</span>
              </button>
              {!hideSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-semibold text-amber-900 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/40 hover:bg-amber-100/70 dark:hover:bg-amber-900/50 border border-amber-200/80 dark:border-amber-800/70 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4" />
                  </span>
                  <span>{lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectFromMore('account')}
                style={activeSection === 'account' ? activeTabStyle : undefined}
                className={`w-full min-h-[50px] px-3 py-1.5 rounded-xl flex items-center gap-3 text-left text-sm font-medium cursor-pointer ${
                  activeSection === 'account'
                    ? 'font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {store.owner_avatar_url ? (
                  <img
                    src={store.owner_avatar_url}
                    alt={store.owner_name || 'Account'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {store.owner_name?.trim() ||
                      (lang === 'bn'
                        ? 'ব্যক্তিগত মালিক প্রোফাইল ও পাসওয়ার্ড'
                        : 'Private owner profile & password')}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenNotifications('settings');
                }}
                className="w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </span>
                <span>{lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectFromMore('support')}
                style={activeSection === 'support' ? activeTabStyle : undefined}
                className={`w-full min-h-[50px] px-3 py-1.5 rounded-xl flex items-center gap-3 text-left text-sm font-medium cursor-pointer ${
                  activeSection === 'support'
                    ? 'font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="relative w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Headphones className="w-4 h-4" />
                  {unreadSupportCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono tabular-nums font-bold flex items-center justify-center">
                      {unreadSupportCount > 9 ? '9+' : unreadSupportCount}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {unreadSupportCount > 0
                      ? lang === 'bn'
                        ? `${unreadSupportCount}টি নতুন সাপোর্ট উত্তর`
                        : `${unreadSupportCount} unread reply`
                      : lang === 'bn'
                        ? 'Vexiso ফাউন্ডার ও সরাসরি চ্যাট'
                        : 'Founder contact & direct chat'}
                  </p>
                </div>
                {unreadSupportCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#EF4444] text-white text-[11px] font-mono tabular-nums font-bold shrink-0">
                    {unreadSupportCount > 9 ? '9+' : unreadSupportCount}
                  </span>
                )}
              </button>
            </div>

            {/* Manage Shop / Growth Tools (excluding duplicate 'customers' shown above) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {lang === 'bn' ? 'দোকান ম্যানেজ ও গ্রোথ টুলস' : 'Manage Shop & Growth Tools'}
              </p>
              {manageShopItems
                .filter((item) => item.id !== 'customers')
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectFromMore(item.id)}
                      style={active ? activeTabStyle : undefined}
                      className={`w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium ${
                        active
                          ? 'font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.iconTint}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </div>

            {/* Smart Toggle Button: Load Demo Data <-> Clear Demo Data */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {lang === 'bn' ? 'টেস্ট মোড ও ডেমো ডেটা' : 'Test Mode & Demo Data'}
              </p>
              <button
                type="button"
                disabled={demoBusy}
                onClick={() => {
                  if (hasDemoData) {
                    onRequestClearDemoData();
                  } else {
                    onCloseMobileMore();
                    onLoadDemoData();
                  }
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold border transition-colors disabled:opacity-60 cursor-pointer ${
                  hasDemoData
                    ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border-rose-200 dark:border-rose-800/70'
                    : 'text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 border-teal-200 dark:border-teal-800/70'
                }`}
              >
                {demoBusy ? (
                  <Loader2 className="w-5 h-5 shrink-0 animate-spin" />
                ) : hasDemoData ? (
                  <Trash2 className="w-5 h-5 shrink-0" />
                ) : (
                  <Database className="w-5 h-5 shrink-0" />
                )}
                <span className="truncate">
                  {demoBusy
                    ? hasDemoData
                      ? lang === 'bn'
                        ? 'ডেমো ডেটা মুছে ফেলা হচ্ছে...'
                        : 'Clearing Demo Data...'
                      : lang === 'bn'
                        ? 'ডেমো ডেটা লোড হচ্ছে...'
                        : 'Loading Demo Data...'
                    : hasDemoData
                      ? lang === 'bn'
                        ? 'ডেমো ডেটা মুছে ফেলুন (টেস্ট মোড বন্ধ)'
                        : 'Clear Demo Data (Exit Test Mode)'
                      : lang === 'bn'
                        ? 'ডেমো ডেটা লোড করুন (টেস্ট মোড)'
                        : 'Load Demo Data (Test Mode)'}
                </span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
              {onOpenPlatformTerms && (
                <button
                  type="button"
                  onClick={onOpenPlatformTerms}
                  className="w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <span>
                    {lang === 'bn' ? 'Vexiso প্ল্যাটফর্ম শর্তাবলী' : 'Vexiso Platform Terms'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
                <span>{t.nav.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Bell Notification Panel */}
      {bellOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[1px] sm:bg-slate-950/30 flex items-end sm:items-start sm:justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t.header.notifications}
          onClick={onCloseBell}
        >
          <div
            className="w-full h-[86dvh] sm:h-auto sm:max-h-[78vh] sm:w-[420px] sm:mt-[60px] sm:mr-6 bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag handle */}
            <div className="pt-2.5 pb-1 flex justify-center bg-white dark:bg-slate-900 sm:hidden shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
            </div>

            {/* Bell Panel Top Header */}
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onGoBack}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
                    </h2>
                    {notifications.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-mono font-bold tabular-nums">
                        {notifications.length}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{store.name}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenNotifications('settings')}
                  title={lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}
                  aria-label={lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <Settings2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCloseBell}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Action Toolbar: Clear Read & Clear All */}
            {notifications.length > 0 && (
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenNotifications('alerts')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 cursor-pointer"
                >
                  {lang === 'bn' ? 'সবগুলো দেখুন' : 'Open Full View'}
                </button>

                <div className="flex items-center gap-2">
                  {readCount > 0 && (
                    <button
                      type="button"
                      disabled={clearingBellRead || clearingBellAll}
                      onClick={async () => {
                        setClearingBellRead(true);
                        setBellError(null);
                        try {
                          await onClearReadNotifications();
                        } catch (err) {
                          setBellError(
                            err instanceof Error
                              ? err.message
                              : lang === 'bn'
                                ? 'পড়া নোটিফিকেশন মুছা যায়নি।'
                                : 'Could not clear read notifications.'
                          );
                        } finally {
                          setClearingBellRead(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/70 rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>
                        {clearingBellRead
                          ? lang === 'bn'
                            ? 'মুছছে...'
                            : 'Clearing...'
                          : lang === 'bn'
                            ? 'পড়া মুছুন'
                            : 'Clear Read'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={clearingBellAll || clearingBellRead}
                    onClick={async () => {
                      setClearingBellAll(true);
                      setBellError(null);
                      try {
                        await onClearAllNotifications();
                      } catch (err) {
                        setBellError(
                          err instanceof Error
                            ? err.message
                            : lang === 'bn'
                              ? 'সব নোটিফিকেশন মুছা যায়নি।'
                              : 'Could not clear all notifications.'
                        );
                      } finally {
                        setClearingBellAll(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800/70 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>
                      {clearingBellAll
                        ? lang === 'bn'
                          ? 'মুছছে...'
                          : 'Clearing...'
                        : lang === 'bn'
                          ? 'সব মুছুন'
                          : 'Clear All'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {bellError && (
              <div className="mx-4 mt-3 p-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2 shrink-0">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bellError}</span>
              </div>
            )}

            {/* Notification Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 pb-safe">
              {notifications.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
                    <Bell className="w-5 h-5" />
                  </div>
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'সব পরিষ্কার! কোনো নোটিফিকেশন নেই' : 'All caught up!'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? 'নতুন অর্ডার, রিটার্ন ও অ্যালার্ট এখানে দেখাবে।'
                      : 'New orders, returns, and store alerts will appear here.'}
                  </p>
                </div>
              ) : (
                notifications.map((n) => {
                  const visual =
                    n.type === 'new_orders'
                      ? { icon: ShoppingBag, bg: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300' }
                      : n.type === 'cancellations_returns'
                        ? { icon: RotateCcw, bg: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300' }
                        : n.type === 'low_stock'
                          ? { icon: AlertTriangle, bg: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300' }
                          : n.type === 'new_reviews'
                            ? { icon: MessageSquare, bg: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' }
                            : n.type === 'new_messages'
                              ? { icon: MessageCircle, bg: 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300' }
                              : n.type === 'daily_summary'
                                ? { icon: Sparkles, bg: 'bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300' }
                                : { icon: Bell, bg: 'bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300' };
                  const ItemIcon = visual.icon;

                  return (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.is_read) onMarkNotificationRead(n.id);
                      }}
                      className={`px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        n.is_read
                          ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          : 'bg-indigo-50/40 dark:bg-indigo-950/30 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/50'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${visual.bg}`}
                      >
                        <ItemIcon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs sm:text-sm leading-snug ${
                              n.is_read
                                ? 'font-medium text-slate-800 dark:text-slate-200'
                                : 'font-bold text-slate-900 dark:text-white'
                            }`}
                          >
                            {n.title}
                          </p>
                          <div className="flex items-center gap-1 shrink-0">
                            {!n.is_read && (
                              <span
                                className="w-2 h-2 rounded-full bg-teal-600 shrink-0"
                                aria-label="Unread"
                              />
                            )}
                            <button
                              type="button"
                              disabled={deletingBellId === n.id}
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (deletingBellId) return;
                                setDeletingBellId(n.id);
                                setBellError(null);
                                try {
                                  await onDeleteNotifications([n.id]);
                                } catch (err) {
                                  setBellError(
                                    err instanceof Error
                                      ? err.message
                                      : lang === 'bn'
                                        ? 'নোটিফিকেশন মুছা যায়নি।'
                                        : 'Could not delete notification.'
                                  );
                                } finally {
                                  setDeletingBellId(null);
                                }
                              }}
                              aria-label={lang === 'bn' ? 'মুছুন' : 'Delete notification'}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                            >
                              {deletingBellId === n.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                          {formatDateTime(n.created_at, lang)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
