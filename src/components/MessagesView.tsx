import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Mail,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Search,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { formatDateTime } from '../lib/i18n';
import {
  deleteStoreMessagesByIds,
  formatSupabaseError,
  insertCustomerStoreNotification,
  markStoreMessagesRead,
  sendSellerMessageReply,
} from '../lib/supabase';
import {
  Language,
  normalizePhoneDigits,
  StoreMessageRecord,
  StoreRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';

interface MessagesViewProps {
  store: StoreRecord;
  lang: Language;
  messages: StoreMessageRecord[];
  loading: boolean;
  tableMissing?: boolean;
  onMessagesChange: (next: StoreMessageRecord[]) => void;
  onRefresh: () => Promise<void>;
  onErrorToast?: (title: string, message: string) => void;
}

interface MessageThread {
  key: string;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  subject: string | null;
  productTitle: string | null;
  unreadCount: number;
  lastMessageAt: string;
  lastPreview: string;
  items: StoreMessageRecord[];
  latestCustomerMessage: StoreMessageRecord | null;
}

function getThreadKey(msg: StoreMessageRecord): string {
  const digits = normalizePhoneDigits(msg.customer_phone);
  if (digits) return `phone:${digits}`;
  if (msg.customer_id) return `id:${msg.customer_id}`;
  if (msg.customer_email) return `email:${msg.customer_email.trim().toLowerCase()}`;
  return `name:${msg.customer_name.trim().toLowerCase() || msg.id}`;
}

export function MessagesView({
  store,
  lang,
  messages,
  loading,
  tableMissing,
  onMessagesChange,
  onRefresh,
  onErrorToast,
}: MessagesViewProps) {
  const { stepBack } = useBackNav();
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendMode, setSendMode] = useState<'chat' | 'notification'>('chat');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifSuccess, setNotifSuccess] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { type: 'thread'; thread: MessageThread }
    | { type: 'message'; message: StoreMessageRecord }
    | null
  >(null);
  const [deletingMsgs, setDeletingMsgs] = useState(false);
  const pollBusyRef = useRef(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useBackLayer(Boolean(selectedKey), () => setSelectedKey(null));
  useBackLayer(Boolean(deleteConfirm), () => setDeleteConfirm(null));

  // Auto-refresh every 5 seconds for live Messenger-style inbox sync
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (pollBusyRef.current) return;
      pollBusyRef.current = true;
      void onRefresh().finally(() => {
        pollBusyRef.current = false;
      });
    }, 5000);
    return () => window.clearInterval(interval);
  }, [onRefresh]);

  const brandColor = store.primary_color || '#0F766E';
  const brandText = getContrastTextColor(brandColor);

  const threads = useMemo<MessageThread[]>(() => {
    const grouped = new Map<string, StoreMessageRecord[]>();
    for (const msg of messages) {
      const k = getThreadKey(msg);
      const existing = grouped.get(k);
      if (existing) existing.push(msg);
      else grouped.set(k, [msg]);
    }

    const result: MessageThread[] = [];
    for (const [key, list] of grouped.entries()) {
      const chronological = [...list].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const latest = chronological[chronological.length - 1];
      const customerMsgs = chronological.filter((m) => m.sender_type === 'customer');
      const latestCustomerMessage =
        customerMsgs.length > 0 ? customerMsgs[customerMsgs.length - 1] : latest;

      const customerName =
        chronological.find((m) => m.sender_type === 'customer' && m.customer_name)?.customer_name ||
        latest.customer_name;
      const customerPhone =
        chronological.find((m) => m.customer_phone)?.customer_phone || null;
      const customerEmail =
        chronological.find((m) => m.customer_email)?.customer_email || null;
      const subject = chronological.find((m) => m.subject)?.subject || null;
      const productTitle = chronological.find((m) => m.product_title)?.product_title || null;

      const unreadCount = customerMsgs.filter((m) => !m.is_read && !m.seller_reply).length;
      const lastPreview = latest.seller_reply || latest.message || subject || '';
      const lastTimestamp = latest.seller_reply_at || latest.created_at;

      result.push({
        key,
        customerName,
        customerPhone,
        customerEmail,
        subject,
        productTitle,
        unreadCount,
        lastMessageAt: lastTimestamp,
        lastPreview,
        items: chronological,
        latestCustomerMessage,
      });
    }

    return result.sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  }, [messages]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (th) =>
        th.customerName.toLowerCase().includes(q) ||
        (th.customerPhone || '').toLowerCase().includes(q) ||
        (th.customerEmail || '').toLowerCase().includes(q) ||
        th.lastPreview.toLowerCase().includes(q)
    );
  }, [threads, search]);

  const activeThread = useMemo(
    () => threads.find((th) => th.key === selectedKey) ?? null,
    [threads, selectedKey]
  );

  // Auto-mark newly arrived customer messages read while thread is open + auto-scroll to newest bubble
  useEffect(() => {
    if (!activeThread) return;
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
    const unreadIds = activeThread.items
      .filter((m) => m.sender_type === 'customer' && !m.is_read)
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      const idSet = new Set(unreadIds);
      onMessagesChange(
        messages.map((m) => (idSet.has(m.id) ? { ...m, is_read: true } : m))
      );
      markStoreMessagesRead(store.id, unreadIds).catch(() => {});
    }
  }, [activeThread?.key, activeThread?.unreadCount, activeThread?.items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalUnread = useMemo(
    () => threads.reduce((sum, th) => sum + th.unreadCount, 0),
    [threads]
  );

  const handleSelectThread = (thread: MessageThread) => {
    setSelectedKey(thread.key);
    setErrorMsg(null);

    const unreadIds = thread.items
      .filter((m) => m.sender_type === 'customer' && !m.is_read)
      .map((m) => m.id);

    if (unreadIds.length > 0) {
      const idSet = new Set(unreadIds);
      onMessagesChange(
        messages.map((m) => (idSet.has(m.id) ? { ...m, is_read: true } : m))
      );
      markStoreMessagesRead(store.id, unreadIds).catch(() => {});
    }
  };

  const handleRefresh = async () => {
    if (refreshing || pollBusyRef.current) return;
    setRefreshing(true);
    pollBusyRef.current = true;
    setErrorMsg(null);
    try {
      await onRefresh();
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      pollBusyRef.current = false;
      setRefreshing(false);
    }
  };

  const submitReply = async () => {
    if (!activeThread || sending) return;
    if (sendMode === 'notification') {
      const cleanTitle = notifTitle.trim();
      const cleanBody = replyText.trim();
      if (!cleanTitle || !cleanBody) return;
      setSending(true);
      setErrorMsg(null);
      setNotifSuccess(null);
      try {
        await insertCustomerStoreNotification({
          store_id: store.id,
          customer_phone: activeThread.customerPhone,
          customer_name: activeThread.customerName,
          title: cleanTitle,
          message: cleanBody,
          type: 'seller_manual',
          source: 'seller_manual',
          throwOnError: true,
        });
        setNotifTitle('');
        setReplyText('');
        if (composerRef.current) {
          composerRef.current.style.height = 'auto';
        }
        setNotifSuccess(
          lang === 'bn'
            ? `"${activeThread.customerName}"-এর কাছে নোটিফিকেশন পাঠানো হয়েছে!`
            : `Notification sent to ${activeThread.customerName}!`
        );
      } catch (err) {
        setErrorMsg(formatSupabaseError(err, lang));
      } finally {
        setSending(false);
      }
      return;
    }

    if (!replyText.trim()) return;
    const target =
      activeThread.latestCustomerMessage ?? activeThread.items[activeThread.items.length - 1];
    if (!target) return;

    setSending(true);
    setErrorMsg(null);
    setNotifSuccess(null);
    try {
      const res = await sendSellerMessageReply(store.id, target, replyText);
      if (res.mode === 'updated') {
        onMessagesChange(
          messages.map((m) => (m.id === res.record.id ? res.record : m))
        );
      } else {
        onMessagesChange(
          messages.some((m) => m.id === res.record.id)
            ? messages.map((m) => (m.id === res.record.id ? res.record : m))
            : [res.record, ...messages.map((m) => (m.id === target.id ? { ...m, is_read: true } : m))]
        );
      }
      setReplyText('');
      if (composerRef.current) {
        composerRef.current.style.height = 'auto';
      }
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    void submitReply();
  };

  const handleConfirmDeleteMessages = async () => {
    if (!deleteConfirm || deletingMsgs) return;
    const ids =
      deleteConfirm.type === 'thread'
        ? deleteConfirm.thread.items.map((m) => m.id)
        : [deleteConfirm.message.id];

    setDeletingMsgs(true);
    setErrorMsg(null);
    try {
      await deleteStoreMessagesByIds(store.id, ids);
      const idSet = new Set(ids);
      const remaining = messages.filter((m) => !idSet.has(m.id));
      onMessagesChange(remaining);

      if (deleteConfirm.type === 'thread') {
        if (selectedKey === deleteConfirm.thread.key) {
          setSelectedKey(null);
        }
      } else if (activeThread && activeThread.items.every((m) => idSet.has(m.id))) {
        setSelectedKey(null);
      }
      setDeleteConfirm(null);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      if (onErrorToast) {
        onErrorToast(
          lang === 'bn' ? 'মেসেজ মুছে ফেলা যায়নি' : 'Could not delete messages',
          msg
        );
      }
    } finally {
      setDeletingMsgs(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 dark:text-slate-100">
            <span>{lang === 'bn' ? 'কাস্টমার মেসেজ' : 'Customer Messages'}</span>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 text-xs font-mono tabular-nums font-bold rounded-full bg-[#EF4444] text-white">
                {totalUnread} {lang === 'bn' ? 'নতুন' : 'unread'}
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 dark:text-slate-400">
            {lang === 'bn'
              ? 'কাস্টমার স্টোরফ্রন্ট থেকে আসা সব মেসেজ ও প্রশ্নের উত্তর এখান থেকে দিন'
              : 'Live customer inquiries synced in real time from your storefront'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl active:scale-[0.96] transition-all cursor-pointer self-start sm:self-auto dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse dark:bg-slate-900 dark:border-slate-700"
            />
          ))}
        </div>
      ) : tableMissing ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 dark:bg-slate-900 dark:border-slate-700">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
            <MessageCircle className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'মেসেজ ইনবক্স প্রস্তুত আছে' : 'Customer Messaging Ready'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto dark:text-slate-400">
            {lang === 'bn'
              ? 'স্টোরফ্রন্ট থেকে কোনো কাস্টমার মেসেজ পাঠালেই এখানে রিয়েল-টাইম দেখাবে।'
              : 'As soon as customers send messages from your storefront, conversations will appear here in real time.'}
          </p>
        </div>
      ) : threads.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 dark:bg-slate-900 dark:border-slate-700">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
            <MessageCircle className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'এখনো কোনো মেসেজ আসেনি' : 'No customer messages yet'}
          </p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto dark:text-slate-400">
            {lang === 'bn'
              ? 'আপনার স্টোরফ্রন্ট থেকে ক্রেতারা কোনো প্রশ্ন বা মেসেজ পাঠালে সাথে সাথে এখানে দেখতে পাবেন।'
              : 'When shoppers contact your store from the storefront, their messages sync here automatically.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[480px] dark:bg-slate-900 dark:border-slate-700">
          {/* Left Column: Conversation List */}
          <div
            className={`lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col dark:border-slate-700 ${
              activeThread ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="p-3 border-b border-slate-100 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    lang === 'bn' ? 'নাম, ফোন বা মেসেজ খুঁজুন...' : 'Search name, phone, or message...'
                  }
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 overflow-y-auto max-h-[540px] dark:divide-slate-800">
              {filteredThreads.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'কোনো মিল পাওয়া যায়নি' : 'No matching conversations'}
                </p>
              ) : (
                filteredThreads.map((th) => {
                  const isSelected = activeThread?.key === th.key;
                  return (
                    <button
                      key={th.key}
                      type="button"
                      onClick={() => handleSelectThread(th)}
                      style={
                        isSelected
                          ? { backgroundColor: hexToRgba(brandColor, 0.08) }
                          : undefined
                      }
                      className={`w-full text-left px-4 py-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                        isSelected ? '' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 font-display font-bold text-sm dark:bg-slate-800 dark:text-slate-400">
                        {th.customerName.charAt(0).toUpperCase() || <User className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm truncate ${
                              th.unreadCount > 0
                                ? 'font-bold text-slate-900 dark:text-slate-100'
                                : 'font-semibold text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {th.customerName}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {formatDateTime(th.lastMessageAt, lang)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-slate-500 truncate dark:text-slate-400">{th.lastPreview}</p>
                          {th.unreadCount > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center shrink-0">
                              {th.unreadCount}
                            </span>
                          )}
                        </div>
                        {th.customerPhone && (
                          <p className="text-[11px] font-mono text-slate-400 truncate">
                            {th.customerPhone}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Chat Thread & Reply Composer */}
          <div
            className={`lg:col-span-7 flex flex-col justify-between bg-slate-50/40 dark:bg-slate-950/30 ${
              activeThread ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {!activeThread ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center dark:bg-slate-800">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'bn' ? 'একটি কথোপকথন নির্বাচন করুন' : 'Select a conversation'}
                </p>
                <p className="text-xs text-slate-500 max-w-xs dark:text-slate-400">
                  {lang === 'bn'
                    ? 'বাম দিকের তালিকা থেকে যেকোনো কাস্টমারের মেসেজ খুলে উত্তর দিন।'
                    : 'Choose any customer inquiry on the left to read details and reply.'}
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3 dark:bg-slate-900 dark:border-slate-700">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!stepBack()) setSelectedKey(null);
                      }}
                      aria-label={lang === 'bn' ? 'তালিকায় ফিরুন' : 'Back to list'}
                      className="lg:hidden min-w-[36px] min-h-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate dark:text-slate-100">
                        {activeThread.customerName}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap dark:text-slate-400">
                        {activeThread.customerPhone && (
                          <a
                            href={`tel:${activeThread.customerPhone}`}
                            className="inline-flex items-center gap-1 font-mono text-teal-700 hover:underline dark:text-teal-400"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{activeThread.customerPhone}</span>
                          </a>
                        )}
                        {activeThread.customerEmail && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail className="w-3 h-3" />
                            <span>{activeThread.customerEmail}</span>
                          </span>
                        )}
                        {activeThread.productTitle && (
                          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
                            <Package className="w-3 h-3" />
                            <span>{activeThread.productTitle}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleteConfirm({ type: 'thread', thread: activeThread })}
                    title={lang === 'bn' ? 'পুরো কথোপকথন মুছুন' : 'Delete conversation'}
                    aria-label={lang === 'bn' ? 'পুরো কথোপকথন মুছুন' : 'Delete conversation'}
                    className="min-w-[36px] min-h-[36px] rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors dark:bg-rose-950/40 dark:border-rose-900/70"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Thread Messages */}
                <div
                  ref={chatScrollRef}
                  className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px]"
                >
                  {activeThread.items.map((msg) => {
                    const isSeller = msg.sender_type === 'seller';
                    return (
                      <React.Fragment key={msg.id}>
                        <div className={`group flex items-end gap-1.5 ${isSeller ? 'justify-end' : 'justify-start'}`}>
                          {isSeller && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirm({ type: 'message', message: msg })}
                              title={lang === 'bn' ? 'মেসেজ মুছুন' : 'Delete message'}
                              aria-label={lang === 'bn' ? 'মেসেজ মুছুন' : 'Delete message'}
                              className="opacity-70 sm:opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 cursor-pointer transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <div
                            style={
                              isSeller
                                ? { backgroundColor: brandColor, color: brandText }
                                : undefined
                            }
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm space-y-1 shadow-2xs ${
                              isSeller
                                ? 'rounded-br-sm'
                                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {msg.subject && (
                              <p
                                className={`text-xs font-bold ${
                                  isSeller ? 'opacity-90' : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {msg.subject}
                              </p>
                            )}
                            <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.message}</p>
                            <p
                              className={`text-[10px] inline-flex items-center gap-1 tabular-nums ${
                                isSeller ? 'opacity-80' : 'text-slate-400'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              {formatDateTime(msg.created_at, lang)}
                            </p>
                          </div>
                          {!isSeller && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirm({ type: 'message', message: msg })}
                              title={lang === 'bn' ? 'মেসেজ মুছুন' : 'Delete message'}
                              aria-label={lang === 'bn' ? 'মেসেজ মুছুন' : 'Delete message'}
                              className="opacity-70 sm:opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 cursor-pointer transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Inline seller_reply if the table uses single-row inquiry replies */}
                        {!isSeller && msg.seller_reply && (
                          <div className="flex justify-end">
                            <div
                              style={{ backgroundColor: brandColor, color: brandText }}
                              className="max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-sm space-y-1 shadow-2xs"
                            >
                              <p className="leading-relaxed whitespace-pre-wrap break-words">
                                {msg.seller_reply}
                              </p>
                              {msg.seller_reply_at && (
                                <p className="text-[10px] opacity-80 inline-flex items-center gap-1 tabular-nums">
                                  <Clock className="w-3 h-3" />
                                  {formatDateTime(msg.seller_reply_at, lang)}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Reply Composer with Live Chat / Notification Mode Toggle */}
                <form
                  onSubmit={handleSendReply}
                  className="p-3 bg-white border-t border-slate-200 space-y-2.5 dark:bg-slate-900 dark:border-slate-700"
                >
                  {/* 2-option Segmented Toggle: Live Chat vs Notification */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setSendMode('chat');
                          setNotifSuccess(null);
                        }}
                        style={
                          sendMode === 'chat'
                            ? { backgroundColor: brandColor, color: brandText }
                            : undefined
                        }
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          sendMode === 'chat'
                            ? 'shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'লাইভ চ্যাট' : 'Live Chat'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSendMode('notification');
                          setNotifSuccess(null);
                        }}
                        style={
                          sendMode === 'notification'
                            ? { backgroundColor: brandColor, color: brandText }
                            : undefined
                        }
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          sendMode === 'notification'
                            ? 'shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'নোটিফিকেশন' : 'Notification'}</span>
                      </button>
                    </div>

                    {sendMode === 'notification' && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {lang === 'bn'
                          ? 'শুধুমাত্র কাস্টমারের নোটিফিকেশন বক্সে যাবে'
                          : 'Sent to customer notification inbox only'}
                      </span>
                    )}
                  </div>

                  {notifSuccess && (
                    <div className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium flex items-center gap-2 dark:bg-emerald-950/40 dark:border-emerald-900/70 dark:text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{notifSuccess}</span>
                    </div>
                  )}

                  {sendMode === 'notification' && (
                    <input
                      type="text"
                      value={notifTitle}
                      onChange={(e) => {
                        setNotifTitle(e.target.value);
                        setNotifSuccess(null);
                      }}
                      maxLength={120}
                      placeholder={
                        lang === 'bn'
                          ? 'নোটিফিকেশনের শিরোনাম (যেমন: স্পেশাল ডিসকাউন্ট / আপডেট)'
                          : 'Notification title (e.g., Delivery Update / Special Offer)'
                      }
                      className="w-full min-h-[40px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  )}

                  <div className="flex items-end gap-2">
                    <textarea
                      ref={composerRef}
                      rows={sendMode === 'notification' ? 2 : 1}
                      enterKeyHint="enter"
                      value={replyText}
                      onChange={(e) => {
                        setReplyText(e.target.value);
                        setNotifSuccess(null);
                        const el = e.currentTarget;
                        el.style.height = 'auto';
                        el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          void submitReply();
                        }
                      }}
                      placeholder={
                        sendMode === 'notification'
                          ? lang === 'bn'
                            ? 'কাস্টমারকে পাঠানোর নোটিফিকেশন বার্তা লিখুন...'
                            : 'Write notification message for this customer...'
                          : lang === 'bn'
                            ? 'কাস্টমারকে উত্তর লিখুন... (নতুন লাইনের জন্য Enter, পাঠাতে বোতামে চাপুন)'
                            : 'Write a reply... (Enter for new line, tap Send or Ctrl+Enter)'
                      }
                      className="flex-1 min-w-0 min-h-[42px] max-h-[140px] px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 resize-none overflow-y-auto leading-relaxed dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={
                        sending ||
                        !replyText.trim() ||
                        (sendMode === 'notification' && !notifTitle.trim())
                      }
                      style={{ backgroundColor: brandColor, color: brandText }}
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl hover:brightness-95 active:scale-[0.96] disabled:opacity-50 transition-all shrink-0 cursor-pointer"
                    >
                      {sendMode === 'notification' ? (
                        <Bell className="w-3.5 h-3.5" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {sending
                          ? lang === 'bn'
                            ? 'পাঠানো হচ্ছে...'
                            : 'Sending...'
                          : sendMode === 'notification'
                            ? lang === 'bn'
                              ? 'নোটিফিকেশন পাঠান'
                              : 'Send Alert'
                            : lang === 'bn'
                              ? 'উত্তর পাঠান'
                              : 'Send Reply'}
                      </span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title={
          deleteConfirm?.type === 'thread'
            ? lang === 'bn'
              ? 'কথোপকথন মুছে ফেলবেন?'
              : 'Delete Conversation?'
            : lang === 'bn'
              ? 'মেসেজ মুছে ফেলবেন?'
              : 'Delete Message?'
        }
        message={
          deleteConfirm?.type === 'thread'
            ? lang === 'bn'
              ? `"${deleteConfirm.thread.customerName}"-এর সব চ্যাট মেসেজ স্থায়ীভাবে মুছে যাবে।`
              : `All messages in "${deleteConfirm.thread.customerName}"'s conversation will be permanently deleted.`
            : lang === 'bn'
              ? 'এই মেসেজটি স্থায়ীভাবে ডেটাবেস থেকে মুছে যাবে।'
              : 'This message will be permanently deleted from the database.'
        }
        confirmLabel={lang === 'bn' ? 'স্থায়ীভাবে মুছুন' : 'Delete Permanently'}
        cancelLabel={lang === 'bn' ? 'বাতিল' : 'Cancel'}
        loading={deletingMsgs}
        onConfirm={handleConfirmDeleteMessages}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
