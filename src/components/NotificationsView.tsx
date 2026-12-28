import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckSquare,
  MessageCircle,
  MessageSquare,
  RotateCcw,
  Settings2,
  ShoppingBag,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { formatDateTime } from '../lib/i18n';
import { BrowserNotificationState } from '../lib/notifications';
import {
  Language,
  NotificationCategory,
  NotificationPreferences,
  NotificationRecord,
} from '../types/vexiso';

interface NotificationsViewProps {
  lang: Language;
  initialTab?: 'alerts' | 'settings';
  notifications: NotificationRecord[];
  notifPrefs: NotificationPreferences;
  browserPushPermission: BrowserNotificationState;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDeleteNotifications: (ids: string[]) => Promise<void>;
  onClearReadNotifications?: () => Promise<void>;
  onClearAllNotifications?: () => Promise<void>;
  onUpdatePrefs: (next: NotificationPreferences) => void;
  onSendTestNotification: () => void;
  onRequestBrowserPush: () => void;
}

const CATEGORY_OPTIONS: Array<{
  id: NotificationCategory;
  en: string;
  bn: string;
  hintEn: string;
  hintBn: string;
  accentBg: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'new_orders',
    en: 'New Orders',
    bn: 'নতুন অর্ডার',
    hintEn: 'Instant chime & alert on new customer orders',
    hintBn: 'নতুন অর্ডার এলেই সাথে সাথে অ্যালার্ট',
    accentBg: 'bg-indigo-100 text-indigo-700',
    icon: ShoppingBag,
  },
  {
    id: 'cancellations_returns',
    en: 'Cancellations & Returns',
    bn: 'বাতিল ও রিটার্ন',
    hintEn: 'Alert when an order is cancelled or returned',
    hintBn: 'অর্ডার বাতিল বা রিটার্ন হলে জানাবে',
    accentBg: 'bg-rose-100 text-rose-700',
    icon: RotateCcw,
  },
  {
    id: 'low_stock',
    en: 'Low Stock Alerts',
    bn: 'কম স্টক অ্যালার্ট',
    hintEn: 'Notify when stock drops to 5 units or less',
    hintBn: 'স্টক ৫টি বা তার কম হলে সতর্ক করবে',
    accentBg: 'bg-amber-100 text-amber-700',
    icon: AlertTriangle,
  },
  {
    id: 'new_reviews',
    en: 'Customer Reviews',
    bn: 'নতুন কাস্টমার রিভিউ',
    hintEn: 'Alert when a buyer posts a product rating',
    hintBn: 'কাস্টমার নতুন রিভিউ দিলে জানাবে',
    accentBg: 'bg-emerald-100 text-emerald-700',
    icon: MessageSquare,
  },
  {
    id: 'new_messages',
    en: 'Customer Messages',
    bn: 'নতুন কাস্টমার মেসেজ',
    hintEn: 'Alert when a customer sends an inquiry or chat message',
    hintBn: 'কাস্টমার মেসেজ বা প্রশ্ন পাঠালে সাথে সাথে জানাবে',
    accentBg: 'bg-cyan-100 text-cyan-700',
    icon: MessageCircle,
  },
  {
    id: 'daily_summary',
    en: 'Store Updates & Summaries',
    bn: 'দৈনিক আপডেট ও সারসংক্ষেপ',
    hintEn: 'Daily sales recap & store status alerts',
    hintBn: 'বিক্রির সারসংক্ষেপ ও স্টোর আপডেট',
    accentBg: 'bg-violet-100 text-violet-700',
    icon: Sparkles,
  },
];

function getNotifVisual(type?: string | null) {
  switch (type) {
    case 'new_orders':
      return { icon: ShoppingBag, bg: 'bg-indigo-100 text-indigo-700' };
    case 'cancellations_returns':
      return { icon: RotateCcw, bg: 'bg-rose-100 text-rose-700' };
    case 'low_stock':
      return { icon: AlertTriangle, bg: 'bg-amber-100 text-amber-700' };
    case 'new_reviews':
      return { icon: MessageSquare, bg: 'bg-emerald-100 text-emerald-700' };
    case 'new_messages':
      return { icon: MessageCircle, bg: 'bg-cyan-100 text-cyan-700' };
    default:
      return { icon: Bell, bg: 'bg-teal-100 text-teal-700' };
  }
}

export function NotificationsView({
  lang,
  initialTab = 'alerts',
  notifications,
  notifPrefs,
  browserPushPermission,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotifications,
  onClearReadNotifications,
  onClearAllNotifications,
  onUpdatePrefs,
  onSendTestNotification,
  onRequestBrowserPush,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<'alerts' | 'settings'>(initialTab);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [deletingSingleId, setDeletingSingleId] = useState<string | null>(null);
  const [clearingRead, setClearingRead] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const pressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const readCount = notifications.filter((n) => n.is_read).length;
  const allSelected = notifications.length > 0 && selectedIds.size === notifications.length;

  const clearPressTimer = () => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(notifications.map((n) => n.id)));
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0 || deleting) return;
    setDeleting(true);
    setActionError(null);
    try {
      await onDeleteNotifications(Array.from(selectedIds));
      exitSelectionMode();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'নোটিফিকেশন মুছে ফেলা যায়নি।'
            : 'Could not delete notifications.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleClearRead = async () => {
    if (!onClearReadNotifications || clearingRead || readCount === 0) return;
    setClearingRead(true);
    setActionError(null);
    try {
      await onClearReadNotifications();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'পড়া নোটিফিকেশন পরিষ্কার করা যায়নি।'
            : 'Could not clear read notifications.'
      );
    } finally {
      setClearingRead(false);
    }
  };

  const handleClearAll = async () => {
    if (!onClearAllNotifications || clearingAll || notifications.length === 0) return;
    setClearingAll(true);
    setActionError(null);
    try {
      await onClearAllNotifications();
      exitSelectionMode();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'সব নোটিফিকেশন পরিষ্কার করা যায়নি।'
            : 'Could not clear all notifications.'
      );
    } finally {
      setClearingAll(false);
    }
  };

  const handleDeleteSingle = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (deletingSingleId) return;
    setDeletingSingleId(id);
    setActionError(null);
    try {
      await onDeleteNotifications([id]);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'নোটিফিকেশন মুছে ফেলা যায়নি।'
            : 'Could not delete notification.'
      );
    } finally {
      setDeletingSingleId(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent, id: string) => {
    if (selectionMode) return;
    didLongPressRef.current = false;
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    clearPressTimer();
    pressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      setSelectionMode(true);
      setSelectedIds(new Set([id]));
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(18);
        } catch {
          // ignore vibration restrictions
        }
      }
    }, 430);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 8 || dy > 8) {
      clearPressTimer();
    }
  };

  const handleItemClick = (n: NotificationRecord) => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (selectionMode) {
      toggleSelect(n.id);
      return;
    }
    if (!n.is_read) {
      onMarkRead(n.id);
    }
  };

  const toggleCategory = (cat: NotificationCategory) => {
    onUpdatePrefs({
      ...notifPrefs,
      categories: {
        ...notifPrefs.categories,
        [cat]: !notifPrefs.categories[cat],
      },
    });
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Top Heading + Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
            {lang === 'bn' ? 'নোটিফিকেশন সেন্টার' : 'Notifications'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 dark:text-slate-400">
            {lang === 'bn'
              ? 'মুছতে যেকোনো নোটিফিকেশনে চেপে ধরুন অথবা Select চাপুন'
              : 'Long-press any alert or tap Select to multi-delete'}
          </p>
        </div>

        {/* Clean 2-Tab Switcher */}
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl self-start sm:self-auto dark:bg-slate-900 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg active:scale-[0.96] transition-all duration-150 ease-out flex items-center gap-1.5 cursor-pointer${
              tab === 'alerts'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {lang === 'bn' ? 'অ্যালার্ট' : 'Alerts'}
              {unreadCount > 0 ? ` (${unreadCount})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              exitSelectionMode();
              setTab('settings');
            }}
            className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg active:scale-[0.96] transition-all duration-150 ease-out flex items-center gap-1.5 cursor-pointer${
              tab === 'settings'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সেটিংস' : 'Settings'}</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Full-Screen Alerts Feed with Long-Press Multi-Select */}
      {tab === 'alerts' ? (
        <div className="space-y-3">
          {/* Contextual Action Bar */}
          {selectionMode ? (
            <div className="bg-slate-900 text-white rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap shadow-md">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={exitSelectionMode}
                  aria-label="Cancel selection"
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
                <span className="text-xs sm:text-sm font-semibold tabular-nums">
                  {selectedIds.size} {lang === 'bn' ? 'টি নির্বাচিত' : 'selected'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
                >
                  {allSelected
                    ? lang === 'bn'
                      ? 'সব বাদ দিন'
                      : 'Deselect All'
                    : lang === 'bn'
                      ? 'সব নির্বাচন'
                      : 'Select All'}
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || deleting}
                  onClick={handleDeleteSelected}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {deleting
                      ? lang === 'bn'
                        ? 'মুছছে...'
                        : 'Deleting...'
                      : lang === 'bn'
                        ? 'মুছুন'
                        : 'Delete'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSendTestNotification}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg hover:shadow-xs active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-800/70"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'টেস্ট অ্যালার্ট' : 'Test Alert'}</span>
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg hover:shadow-xs active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    <span>{lang === 'bn' ? 'সব পড়া হয়েছে' : 'Mark all read'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {readCount > 0 && onClearReadNotifications && (
                  <button
                    type="button"
                    disabled={clearingRead || clearingAll}
                    onClick={handleClearRead}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg hover:shadow-xs active:scale-[0.96] disabled:opacity-50 transition-all duration-150 ease-out cursor-pointer dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/70"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {clearingRead
                        ? lang === 'bn'
                          ? 'মুছছে...'
                          : 'Clearing...'
                        : lang === 'bn'
                          ? 'পড়া হয়েছে মুছুন'
                          : 'Clear Read'}
                    </span>
                  </button>
                )}

                {notifications.length > 0 && onClearAllNotifications && (
                  <button
                    type="button"
                    disabled={clearingAll || clearingRead}
                    onClick={handleClearAll}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg hover:shadow-xs active:scale-[0.96] disabled:opacity-50 transition-all duration-150 ease-out cursor-pointer dark:bg-rose-950/40 dark:border-rose-900/70"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {clearingAll
                        ? lang === 'bn'
                          ? 'সব মুছছে...'
                          : 'Clearing All...'
                        : lang === 'bn'
                          ? 'সব মুছুন'
                          : 'Clear All'}
                    </span>
                  </button>
                )}

                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectionMode(true)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg hover:shadow-xs active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>{lang === 'bn' ? 'সিলেক্ট করুন' : 'Select'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {actionError && (
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Alerts Card List */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden dark:bg-slate-900 dark:border-slate-700">
            {notifications.length === 0 ? (
              <div className="p-12 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto dark:bg-teal-950/40">
                  <Bell className="w-6 h-6" />
                </div>
                <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'সব পরিষ্কার! কোনো নোটিফিকেশন নেই' : 'All caught up!'}
                </p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto dark:text-slate-400">
                  {lang === 'bn'
                    ? 'নতুন অর্ডার, কাস্টমার রিভিউ এবং কম স্টক অ্যালার্ট এখানে লাইভ দেখাবে।'
                    : 'Live orders, reviews, and low-stock alerts will appear here.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 select-none dark:divide-slate-800">
                {notifications.map((n) => {
                  const visual = getNotifVisual(n.type);
                  const Icon = visual.icon;
                  const isSelected = selectedIds.has(n.id);
                  return (
                    <div
                      key={n.id}
                      onPointerDown={(e) => handlePointerDown(e, n.id)}
                      onPointerUp={clearPressTimer}
                      onPointerLeave={clearPressTimer}
                      onPointerCancel={clearPressTimer}
                      onPointerMove={handlePointerMove}
                      onClick={() => handleItemClick(n)}
                      className={`px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/80'
                          : n.is_read
                            ? 'bg-white hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                            : 'bg-indigo-50/35 hover:bg-indigo-50/60'
                      }`}
                    >
                      {/* Circular Multi-Select Checkbox */}
                      {selectionMode && (
                        <div className="pt-1 shrink-0">
                          <span
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors${
                              isSelected
                                ? 'bg-teal-600 border-teal-600 text-white'
                                : 'bg-white border-slate-300 dark:bg-slate-900 dark:border-slate-600'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </div>
                      )}

                      {/* Category Icon Badge */}
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${visual.bg}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      {/* Alert Content */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-sm leading-snug${
                              n.is_read ? 'font-medium text-slate-800 dark:text-slate-200' : 'font-bold text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {n.title}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!n.is_read && !selectionMode && (
                              <span
                                className="w-2.5 h-2.5 rounded-full bg-teal-600 shrink-0"
                                aria-label="Unread"
                              />
                            )}
                            {!selectionMode && (
                              <button
                                type="button"
                                disabled={deletingSingleId === n.id}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => handleDeleteSingle(e, n.id)}
                                aria-label={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete notification'}
                                className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed dark:text-slate-400">{n.message}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {formatDateTime(n.created_at, lang)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: Notification Preferences */
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 dark:bg-slate-900 dark:border-slate-700">
          {/* Master Sound Chime */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0 dark:text-teal-400">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'অ্যালার্ট সাউন্ড চাইম' : 'Alert Sound Chime'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'নতুন নোটিফিকেশন এলে মৃদু সাউন্ড বাজবে'
                    : 'Play a pleasant chime when new alerts arrive'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notifPrefs.sound_enabled}
              onClick={() =>
                onUpdatePrefs({ ...notifPrefs, sound_enabled: !notifPrefs.sound_enabled })
              }
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                notifPrefs.sound_enabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  notifPrefs.sound_enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* 5 Category Toggles */}
          <div className="space-y-4">
            {CATEGORY_OPTIONS.map((item) => {
              const Icon = item.icon;
              const enabled = Boolean(notifPrefs.categories[item.id]);
              return (
                <div key={item.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.accentBg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? item.bn : item.en}
                      </p>
                      <p className="text-xs text-slate-500 truncate dark:text-slate-400">
                        {lang === 'bn' ? item.hintBn : item.hintEn}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleCategory(item.id)}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                      enabled ? 'bg-teal-700' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={onSendTestNotification}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-xs hover:shadow-md hover:shadow-teal-700/20 active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>
                {lang === 'bn' ? 'টেস্ট নোটিফিকেশন পাঠান' : 'Send Test Notification'}
              </span>
            </button>

            {browserPushPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestBrowserPush}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl active:scale-[0.96] transition-all duration-150 ease-out cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                {lang === 'bn'
                  ? 'ব্রাউজার পুশ চালু করুন (ঐচ্ছিক)'
                  : 'Enable Browser Push (Optional)'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
