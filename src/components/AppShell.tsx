import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CreditCard,
  Crown,
  Database,
  ExternalLink,
  FileText,
  Globe,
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
  ShieldAlert,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  getContrastTextColor,
  getReadableAccentText,
  hexToRgba,
  isLightHexColor,
} from '../lib/colorUtils';
import { COPY, PLAN_META } from '../lib/i18n';
import { formatStoreSubdomain, getSellerStorefrontUrl } from '../lib/storeUrl';
import {
  AdminSection,
  Language,
  NotificationRecord,
  StoreRecord,
} from '../types/vexiso';

interface AppShellProps {
  store: StoreRecord;
  lang: Language;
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
  notifications: NotificationRecord[];
  onSelectSection: (section: AdminSection) => void;
  onOpenNotifications: (tab?: 'alerts' | 'settings') => void;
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
  notifications,
  onSelectSection,
  onOpenNotifications,
  onOpenSubscription,
  onOpenPlatformTerms,
  onToggleLang,
  onSignOut,
  children,
}: AppShellProps) {
  const t = COPY[lang];
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  React.useEffect(() => {
    setLogoImgFailed(false);
  }, [store.logo_url]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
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
    activeSection === 'marketing';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-slate-200 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {/* Brand Row */}
        <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${
                (store.logo_url && !logoImgFailed) || brandIsLight ? 'border border-slate-200/90' : ''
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
              <span className="font-display font-bold text-base text-slate-900 truncate">
                Vexiso
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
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
          <div className="px-4 py-3.5 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900 truncate">{store.name}</p>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <span className="truncate">{subdomainPreview}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-medium text-slate-700">
                {lang === 'bn' ? planMeta.bn : planMeta.en}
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
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? '' : 'text-slate-500'}`}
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
          <div className="pt-3 mt-2 border-t border-slate-100 space-y-0.5">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? '' : 'text-slate-500'}`}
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
        <div className="p-2.5 border-t border-slate-200 space-y-1">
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

          {onOpenSubscription && (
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
              className="w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium text-amber-800 bg-amber-50/70 hover:bg-amber-100/80 border border-amber-200/80 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-4 h-4 shrink-0 text-amber-600" />
              {!sidebarCollapsed && (
                <span>{lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}</span>
              )}
            </button>
          )}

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
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && (
              <span>{lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}</span>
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
              className="w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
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
            className="w-full min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{t.nav.signOut}</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Left Zone: Universal Top-Left Back Arrow (on every non-Dashboard section) + Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {activeSection !== 'dashboard' || canGoBack ? (
              <button
                type="button"
                onClick={onGoBack}
                aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-[0.94] transition-all duration-150 ease-out shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div
                className={`lg:hidden w-7 h-7 rounded-md flex items-center justify-center shrink-0 overflow-hidden ${
                  (store.logo_url && !logoImgFailed) || brandIsLight ? 'border border-slate-200/90' : ''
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
              <span className="hidden sm:inline text-slate-400 truncate max-w-[160px]">
                {store.name}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-900 truncate">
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
              className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg active:scale-[0.96] transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            {/* Notifications Bell -> Opens Clean Full-Screen Notifications View */}
            <button
              type="button"
              onClick={() => onOpenNotifications('alerts')}
              aria-label={t.header.notifications}
              style={activeSection === 'notifications' ? activeTabStyle : undefined}
              className={`relative min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg active:scale-[0.94] transition-all duration-150 ease-out cursor-pointer ${
                activeSection === 'notifications'
                  ? ''
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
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
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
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
                  active ? 'font-semibold' : 'text-slate-500'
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
              isMoreSectionActive ? 'font-semibold' : 'text-slate-500'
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
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono tabular-nums font-bold flex items-center justify-center">
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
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
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-end"
          onClick={onCloseMobileMore}
        >
          <div
            className="w-full max-h-[88vh] overflow-y-auto bg-white rounded-t-2xl p-5 pb-8 space-y-4 border-t border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onCloseMobileMore}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="font-display font-semibold text-base text-slate-900 truncate">
                    {store.name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {subdomainPreview} · {lang === 'bn' ? planMeta.bn : planMeta.en}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobileMore}
                aria-label="Close menu"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer Engagement: Customers & Messages */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectFromMore('customers')}
                style={activeSection === 'customers' ? activeTabStyle : undefined}
                className={`min-h-[54px] px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  activeSection === 'customers'
                    ? 'border-transparent font-semibold'
                    : 'bg-cyan-50/70 border-cyan-200/80 text-slate-800 hover:bg-cyan-50'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {lang === 'bn' ? 'কাস্টমার' : 'Customers'}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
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
                    : 'bg-teal-50/70 border-teal-200/80 text-slate-800 hover:bg-teal-50'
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
                  <p className="text-[10px] text-slate-500 truncate">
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
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {lang === 'bn' ? 'দোকান সেটিংস' : 'Store Settings'}
              </p>
              <button
                type="button"
                onClick={() => onSelectFromMore('design')}
                style={activeSection === 'design' ? activeTabStyle : undefined}
                className={`w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium ${
                  activeSection === 'design'
                    ? 'font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: hexToRgba(brandColor, brandIsLight ? 0.24 : 0.12),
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
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </span>
                <span>{lang === 'bn' ? 'পেমেন্ট ও ডেলিভারি' : 'Payments & Delivery'}</span>
              </button>
              {onOpenSubscription && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobileMore();
                    onOpenSubscription();
                  }}
                  className="w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-semibold text-amber-900 bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/80 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4" />
                  </span>
                  <span>{lang === 'bn' ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plan'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenNotifications('settings');
                }}
                className="w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </span>
                <span>{lang === 'bn' ? 'নোটিফিকেশন সেটিংস' : 'Notification Settings'}</span>
              </button>
            </div>

            {/* Manage Shop / Growth Tools (excluding duplicate 'customers' shown above) */}
            <div className="pt-3 border-t border-slate-100 space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                          : 'text-slate-700 hover:bg-slate-100'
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
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {lang === 'bn' ? 'টেস্ট মোড ও ডেমো ডেটা' : 'Test Mode & Demo Data'}
              </p>
              <button
                type="button"
                disabled={demoBusy}
                onClick={() => {
                  onCloseMobileMore();
                  if (hasDemoData) {
                    onRequestClearDemoData();
                  } else {
                    onLoadDemoData();
                  }
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold border transition-colors disabled:opacity-60 cursor-pointer ${
                  hasDemoData
                    ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200'
                    : 'text-teal-800 bg-teal-50 hover:bg-teal-100 border-teal-200'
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

            <div className="pt-3 border-t border-slate-100 space-y-1">
              {onOpenPlatformTerms && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobileMore();
                    onOpenPlatformTerms();
                  }}
                  className="w-full min-h-[46px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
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
                className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
                <span>{t.nav.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
