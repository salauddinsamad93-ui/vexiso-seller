import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  ExternalLink,
  Globe,
  Headphones,
  ImagePlus,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { formatDateTime } from '../lib/i18n';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  deletePlatformSupportMessage,
  deleteStorageFilesByUrls,
  formatSupabaseError,
  markPlatformSupportMessagesRead,
  sendPlatformSupportMessage,
} from '../lib/supabase';
import {
  Language,
  PlatformSettingsRecord,
  PlatformSupportMessageRecord,
  StoreRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';

interface HelpSupportViewProps {
  store: StoreRecord;
  lang: Language;
  platformSettings: PlatformSettingsRecord | null;
  supportMessages: PlatformSupportMessageRecord[];
  loading: boolean;
  tableMissing?: boolean;
  onSupportMessagesChange: (next: PlatformSupportMessageRecord[]) => void;
  onRefresh: () => Promise<void>;
  onErrorToast?: (title: string, message: string) => void;
}

function safeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
    } catch {
      return null;
    }
  }
  return null;
}

function buildWhatsAppHref(raw: string): string | null {
  const http = safeHttpUrl(raw);
  if (http) return http;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('0') ? `88${digits}` : digits;
  return `https://wa.me/${intl}`;
}

function buildSocialHref(raw: string, base: string): string | null {
  const http = safeHttpUrl(raw);
  if (http) return http;
  const clean = raw.trim().replace(/^@/, '').replace(/^\/+/, '');
  if (!clean || /^(javascript|data|vbscript):/i.test(clean)) return null;
  return `${base}${encodeURIComponent(clean)}`;
}

export function HelpSupportView({
  store,
  lang,
  platformSettings,
  supportMessages,
  loading,
  tableMissing,
  onSupportMessagesChange,
  onRefresh,
  onErrorToast,
}: HelpSupportViewProps) {
  const { stepBack } = useBackNav();

  const [messageText, setMessageText] = useState('');
  const [pendingAttachmentUrl, setPendingAttachmentUrl] = useState<string | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PlatformSupportMessageRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollBusyRef = useRef(false);

  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null), {
    modalKey: 'support-delete-msg',
  });
  useBackLayer(Boolean(lightboxUrl), () => setLightboxUrl(null), {
    modalKey: 'support-photo-zoom',
  });

  const brandColor = store.primary_color || '#F85606';
  const brandText = getContrastTextColor(brandColor);

  // Active 5-second live polling while Help & Support screen is open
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

  // Messenger-style auto-mark unread admin replies as read immediately on open & arrival
  const unreadAdminIds = useMemo(
    () =>
      supportMessages
        .filter((m) => m.sender_role === 'admin' && !m.is_read)
        .map((m) => m.id),
    [supportMessages]
  );

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [supportMessages.length]);

  useEffect(() => {
    if (unreadAdminIds.length === 0) return;
    const idSet = new Set(unreadAdminIds);
    onSupportMessagesChange(
      supportMessages.map((m) => (idSet.has(m.id) ? { ...m, is_read: true } : m))
    );
    void markPlatformSupportMessagesRead(store.id, unreadAdminIds).catch(() => {});
  }, [store.id, unreadAdminIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Direct founder contact channels from platform_settings ('main')
  const contactChannels = useMemo(() => {
    if (!platformSettings) return [];
    const list: Array<{
      id: string;
      label: string;
      sub: string;
      href: string;
      external: boolean;
      icon: React.ComponentType<{ className?: string }>;
      tintClass: string;
    }> = [];

    if (platformSettings.support_whatsapp) {
      const href = buildWhatsAppHref(platformSettings.support_whatsapp);
      if (href) {
        list.push({
          id: 'whatsapp',
          label: 'WhatsApp',
          sub: platformSettings.support_whatsapp,
          href,
          external: true,
          icon: MessageCircle,
          tintClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70',
        });
      }
    }

    if (platformSettings.support_phone) {
      const cleanPhone = platformSettings.support_phone.replace(/[^\d+]/g, '');
      if (cleanPhone) {
        list.push({
          id: 'phone',
          label: lang === 'bn' ? 'কল সাপোর্ট' : 'Call Support',
          sub: platformSettings.support_phone,
          href: `tel:${cleanPhone}`,
          external: false,
          icon: Phone,
          tintClass: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70 hover:bg-sky-100/80 dark:hover:bg-sky-950/70',
        });
      }
    }

    if (platformSettings.support_messenger) {
      const href = buildSocialHref(platformSettings.support_messenger, 'https://m.me/');
      if (href) {
        list.push({
          id: 'messenger',
          label: 'Messenger',
          sub: lang === 'bn' ? 'সরাসরি চ্যাট' : 'Direct chat',
          href,
          external: true,
          icon: MessageCircle,
          tintClass: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/70',
        });
      }
    }

    if (platformSettings.support_facebook) {
      const href = buildSocialHref(platformSettings.support_facebook, 'https://facebook.com/');
      if (href) {
        list.push({
          id: 'facebook',
          label: lang === 'bn' ? 'ফেসবুক পেজ' : 'Facebook Page',
          sub: lang === 'bn' ? 'অফিসিয়াল পেজ' : 'Official page',
          href,
          external: true,
          icon: Globe,
          tintClass: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 hover:bg-blue-100/80 dark:hover:bg-blue-950/70',
        });
      }
    }

    if (platformSettings.support_email) {
      const cleanEmail = platformSettings.support_email.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        list.push({
          id: 'email',
          label: lang === 'bn' ? 'ইমেইল' : 'Email',
          sub: cleanEmail,
          href: `mailto:${cleanEmail}`,
          external: false,
          icon: Mail,
          tintClass: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 hover:bg-amber-100/80 dark:hover:bg-amber-950/70',
        });
      }
    }

    return list;
  }, [platformSettings, lang]);

  const supportHours = platformSettings?.support_hours?.trim() || null;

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

  const handleAttachScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setUploadingAttachment(true);
    const previousTemp = pendingAttachmentUrl;

    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 1200,
        maxHeight: 1200,
        targetMaxKB: 120,
        initialQuality: 0.82,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'support');
      setPendingAttachmentUrl(uploaded.url);

      if (previousTemp && previousTemp !== uploaded.url) {
        void deleteStorageFilesByUrls([previousTemp]).catch(() => {});
      }
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'স্ক্রিনশট আপলোড ব্যর্থ' : 'Screenshot Upload Failed',
        msg
      );
    } finally {
      setUploadingAttachment(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearPendingAttachment = () => {
    const toRemove = pendingAttachmentUrl;
    setPendingAttachmentUrl(null);
    if (toRemove) {
      void deleteStorageFilesByUrls([toRemove]).catch(() => {});
    }
  };

  const submitMessage = async () => {
    const cleanMsg = messageText.trim();
    if ((!cleanMsg && !pendingAttachmentUrl) || sending || uploadingAttachment) return;

    setSending(true);
    setErrorMsg(null);
    try {
      const created = await sendPlatformSupportMessage({
        store_id: store.id,
        store_name: store.name,
        sender_name: store.owner_name || store.name,
        message: cleanMsg || (lang === 'bn' ? '[স্ক্রিনশট সংযুক্ত]' : '[Screenshot attached]'),
        attachment_url: pendingAttachmentUrl,
      });

      onSupportMessagesChange(
        supportMessages.some((m) => m.id === created.id)
          ? supportMessages
          : [...supportMessages, created]
      );
      setMessageText('');
      setPendingAttachmentUrl(null);
      if (composerRef.current) {
        composerRef.current.style.height = 'auto';
      }
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'মেসেজ পাঠানো যায়নি' : 'Could Not Send Message',
        msg
      );
    } finally {
      setSending(false);
    }
  };

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deletePlatformSupportMessage(store.id, deleteTarget);
      onSupportMessagesChange(
        supportMessages.filter((m) => m.id !== deleteTarget.id)
      );
      setDeleteTarget(null);
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setErrorMsg(msg);
      onErrorToast?.(
        lang === 'bn' ? 'মেসেজ মুছে ফেলা যায়নি' : 'Delete Failed',
        msg
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header + Direct Founder Contact Channels */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: hexToRgba(brandColor, 0.12),
                color: brandColor,
              }}
            >
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                {lang === 'bn' ? 'হেল্প ও সাপোর্ট' : 'Help & Support'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'সরাসরি Vexiso সাপোর্ট টিম ও ফাউন্ডারের সাথে যোগাযোগ করুন'
                  : 'Connect directly with Vexiso Founder & Support'}
              </p>
            </div>
          </div>

          {supportHours && (
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl shrink-0">
              <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {lang === 'bn' ? 'সাপোর্ট সময়:' : 'Support Hours:'}
                </span>{' '}
                {supportHours}
              </span>
            </div>
          )}
        </div>

        {/* Founder Contact Buttons (only configured non-empty channels rendered) */}
        {contactChannels.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {contactChannels.map((ch) => {
              const Icon = ch.icon;
              return (
                <a
                  key={ch.id}
                  href={ch.href}
                  target={ch.external ? '_blank' : undefined}
                  rel={ch.external ? 'noopener noreferrer' : undefined}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${ch.tintClass}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{ch.label}</p>
                      <p className="text-[11px] opacity-85 truncate">{ch.sub}</p>
                    </div>
                  </div>
                  {ch.external && <ExternalLink className="w-3.5 h-3.5 opacity-70 shrink-0" />}
                </a>
              );
            })}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Direct Support Chat With Vexiso Founder */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {lang === 'bn' ? 'Vexiso সাপোর্টে মেসেজ করুন' : 'Message Vexiso Support'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'bn'
                  ? `${store.name}-এর জন্য সরাসরি সাপোর্ট থ্রেড`
                  : `Direct support thread for ${store.name}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        {/* Message Stream */}
        <div
          ref={chatScrollRef}
          className="p-4 space-y-3 overflow-y-auto bg-[#F8FAFC] dark:bg-slate-950 min-h-[280px] max-h-[440px]"
        >
          {tableMissing ? (
            <div className="py-10 text-center space-y-2 max-w-md mx-auto">
              <Headphones className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'bn'
                  ? 'সাপোর্ট চ্যাট টেবিল এখনও সেটআপ হয়নি'
                  : 'Support chat table is not configured yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'Supabase-এ `platform_support_messages` টেবিল যুক্ত হলে এখান থেকে সরাসরি মেসেজ পাঠাতে পারবেন।'
                  : 'Create the `platform_support_messages` table in Supabase or use the direct contact channels above.'}
              </p>
            </div>
          ) : loading && supportMessages.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {lang === 'bn' ? 'সাপোর্ট মেসেজ লোড হচ্ছে...' : 'Loading support messages...'}
            </div>
          ) : supportMessages.length === 0 ? (
            <div className="py-12 text-center space-y-1.5 max-w-sm mx-auto">
              <MessageCircle className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'এখনও কোনো মেসেজ নেই' : 'No support messages yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? 'দোকান সেটআপ, পেমেন্ট বা টেকনিক্যাল যেকোনো সহায়তার জন্য নিচে আপনার প্রশ্ন বা স্ক্রিনশট পাঠান।'
                  : 'Ask a question or attach a screenshot below to get direct help from the Vexiso team.'}
              </p>
            </div>
          ) : (
            supportMessages.map((msg) => {
              const isSeller = msg.sender_role === 'seller';
              return (
                <div
                  key={msg.id}
                  className={`group flex items-end gap-1.5 ${isSeller ? 'justify-end' : 'justify-start'}`}
                >
                  {isSeller && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(msg)}
                      title={lang === 'bn' ? 'মেসেজ মুছুন' : 'Delete message'}
                      aria-label={lang === 'bn' ? 'মেসেজ মুছুন' : 'Delete message'}
                      className="opacity-75 sm:opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 cursor-pointer transition-all"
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
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm space-y-2 shadow-2xs ${
                      isSeller
                        ? 'rounded-br-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {!isSeller && (
                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {msg.sender_name?.trim() ||
                          (lang === 'bn' ? 'Vexiso সাপোর্ট' : 'Vexiso Support')}
                      </p>
                    )}

                    {msg.attachment_url && (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(msg.attachment_url || null)}
                        className="block rounded-xl overflow-hidden border border-black/10 bg-black/5 cursor-pointer"
                      >
                        <img
                          src={msg.attachment_url}
                          alt={lang === 'bn' ? 'সংযুক্ত স্ক্রিনশট' : 'Support attachment'}
                          referrerPolicy="no-referrer"
                          className="max-h-52 w-auto object-cover"
                        />
                      </button>
                    )}

                    {msg.message && (
                      <p className="leading-relaxed whitespace-pre-wrap break-words">
                        {msg.message}
                      </p>
                    )}

                    <p
                      className={`text-[10px] inline-flex items-center gap-1 tabular-nums ${
                        isSeller ? 'opacity-80' : 'text-slate-400'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {formatDateTime(msg.created_at, lang)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pending Screenshot Attachment Preview */}
        {pendingAttachmentUrl && (
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={pendingAttachmentUrl}
                alt="Attachment preview"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                {lang === 'bn' ? 'স্ক্রিনশট সংযুক্ত হয়েছে' : 'Screenshot ready to send'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearPendingAttachment}
              aria-label={lang === 'bn' ? 'ছবি সরান' : 'Remove attachment'}
              className="w-8 h-8 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Composer (Enter inserts newline; Send button sends) */}
        <form
          onSubmit={handleSendSubmit}
          className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAttachScreenshot}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploadingAttachment || sending || Boolean(tableMissing)}
            onClick={() => fileInputRef.current?.click()}
            title={lang === 'bn' ? 'স্ক্রিনশট সংযুক্ত করুন' : 'Attach screenshot'}
            aria-label={lang === 'bn' ? 'স্ক্রিনশট সংযুক্ত করুন' : 'Attach screenshot'}
            className="min-w-[42px] min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
          >
            {uploadingAttachment ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImagePlus className="w-4 h-4" />
            )}
          </button>

          <textarea
            ref={composerRef}
            rows={1}
            enterKeyHint="enter"
            disabled={Boolean(tableMissing)}
            value={messageText}
            onChange={(e) => {
              setMessageText(e.target.value);
              const el = e.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void submitMessage();
              }
            }}
            placeholder={
              lang === 'bn'
                ? 'সাপোর্ট মেসেজ লিখুন... (নতুন লাইনের জন্য Enter, পাঠাতে সেন্ড চাপুন)'
                : 'Write a support message... (Enter for new line, tap Send)'
            }
            className="flex-1 min-w-0 min-h-[42px] max-h-[140px] px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 resize-none overflow-y-auto leading-relaxed disabled:bg-slate-50 dark:disabled:bg-slate-900"
          />

          <button
            type="submit"
            disabled={
              sending ||
              uploadingAttachment ||
              Boolean(tableMissing) ||
              (!messageText.trim() && !pendingAttachmentUrl)
            }
            style={{ backgroundColor: brandColor, color: brandText }}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl hover:brightness-95 active:scale-[0.96] disabled:opacity-50 transition-all shrink-0 cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {sending
                ? lang === 'bn'
                  ? 'পাঠানো হচ্ছে...'
                  : 'Sending...'
                : lang === 'bn'
                  ? 'পাঠান'
                  : 'Send'}
            </span>
          </button>
        </form>
      </section>

      {/* Attachment Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/85 backdrop-blur-xs flex flex-col"
          onClick={() => {
            if (!stepBack()) setLightboxUrl(null);
          }}
        >
          <div className="shrink-0 px-4 pb-3 pt-[max(0.85rem,env(safe-area-inset-top))] flex items-center justify-between">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!stepBack()) setLightboxUrl(null);
              }}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!stepBack()) setLightboxUrl(null);
              }}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
            <img
              src={lightboxUrl}
              alt={lang === 'bn' ? 'স্ক্রিনশট' : 'Screenshot'}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={lang === 'bn' ? 'সাপোর্ট মেসেজ মুছবেন?' : 'Delete Support Message?'}
        message={
          deleteTarget?.attachment_url
            ? lang === 'bn'
              ? 'এই মেসেজ এবং সংযুক্ত স্ক্রিনশটটি স্থায়ীভাবে মুছে ফেলা হবে।'
              : 'This message and its attached screenshot will be permanently deleted.'
            : lang === 'bn'
              ? 'এই মেসেজটি স্থায়ীভাবে মুছে ফেলা হবে।'
              : 'This message will be permanently deleted.'
        }
        confirmLabel={lang === 'bn' ? 'স্থায়ীভাবে মুছুন' : 'Delete Permanently'}
        cancelLabel={lang === 'bn' ? 'বাতিল' : 'Cancel'}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
