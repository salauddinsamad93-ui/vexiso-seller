import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { supabase } from '../lib/supabase';
import { Language, StoreRecord } from '../types/vexiso';

interface AiPendingAction {
  action_id: string;
  title: string;
  summary: string;
  details?: string[];
  status: 'pending' | 'confirmed' | 'cancelled';
}

interface AiSessionMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt: string;
  pendingAction?: AiPendingAction;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface VexisoAiDrawerProps {
  open: boolean;
  store: StoreRecord;
  lang: Language;
  aiLogoUrl?: string | null;
  onClose: () => void;
}

export function VexisoAiDrawer({
  open,
  store,
  lang,
  aiLogoUrl,
  onClose,
}: VexisoAiDrawerProps) {
  const isBn = lang === 'bn';
  const brandColor = store.primary_color || '#F85606';
  const brandText = getContrastTextColor(brandColor);

  // Session-only messages — zero database storage or persistence
  const [messages, setMessages] = useState<AiSessionMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [gatewayDisconnected, setGatewayDisconnected] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useBackLayer(open, onClose);

  useEffect(() => {
    setLogoFailed(false);
  }, [aiLogoUrl]);

  useEffect(() => {
    if (!open && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      setListening(false);
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  const disconnectedMessage = isBn
    ? 'AI Assistant gateway is not connected yet — ভয়েস বা টেক্সটের মাধ্যমে নিরাপদে স্টোর নিয়ন্ত্রণ করতে Edge Function এবং সার্ভার API key সংযুক্ত করুন।'
    : 'AI Assistant gateway is not connected yet — connect the Edge Function & server API key to control your store securely via voice/text.';

  const getAuthHeader = async (): Promise<Record<string, string>> => {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      return token ? { Authorization: `Bearer ${token}` } : {};
    } catch {
      return {};
    }
  };

  const handleToggleVoice = () => {
    setVoiceError(null);
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        isBn
          ? 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়।'
          : 'Voice input is not supported in this browser.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = isBn ? 'bn-BD' : 'en-US';
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const transcript = event.results[lastIdx]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          if (textareaRef.current) {
            window.requestAnimationFrame(() => {
              if (!textareaRef.current) return;
              textareaRef.current.style.height = 'auto';
              textareaRef.current.style.height = `${Math.min(
                textareaRef.current.scrollHeight,
                140
              )}px`;
            });
          }
        }
      };
      rec.onerror = () => {
        setListening(false);
        setVoiceError(
          isBn
            ? 'মাইক্রোফোন অ্যাক্সেস পাওয়া যায়নি।'
            : 'Could not access microphone. Please check permission.'
        );
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceError(
        isBn
          ? 'ভয়েস রিকগনিশন চালু করা যায়নি।'
          : 'Could not start voice recognition.'
      );
    }
  };

  const handleSend = async () => {
    const clean = input.trim();
    if (!clean || sending) return;

    const userMsg: AiSessionMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      createdAt: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setSending(true);
    setVoiceError(null);

    try {
      const authHeader = await getAuthHeader();
      const response = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeader,
        },
        body: JSON.stringify({
          role: 'seller',
          store_id: store.id,
          message: clean,
          lang,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (!response.ok || !isJson) {
        setGatewayDisconnected(true);
        return;
      }

      const data = (await response.json()) as {
        reply?: string;
        message?: string;
        error?: string;
        requires_confirmation?: boolean;
        action_id?: string;
        action_title?: string;
        action_summary?: string;
        action_details?: string[];
      };

      if (data.error && !data.reply && !data.message) {
        setGatewayDisconnected(true);
        return;
      }

      setGatewayDisconnected(false);
      const replyText =
        (data.reply || data.message || '').trim() ||
        (isBn ? 'সার্ভার থেকে কোনো উত্তর পাওয়া যায়নি।' : 'No response received from AI gateway.');

      const pendingAction: AiPendingAction | undefined =
        data.requires_confirmation && data.action_id
          ? {
              action_id: data.action_id,
              title:
                data.action_title ||
                (isBn ? 'পরিবর্তন নিশ্চিত করুন' : 'Confirm Action'),
              summary: data.action_summary || replyText,
              details: Array.isArray(data.action_details) ? data.action_details : undefined,
              status: 'pending',
            }
          : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          createdAt: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          pendingAction,
        },
      ]);
    } catch {
      setGatewayDisconnected(true);
    } finally {
      setSending(false);
    }
  };

  const handleActionDecision = async (
    msgId: string,
    action: AiPendingAction,
    decision: 'confirm' | 'cancel'
  ) => {
    if (confirmBusyId) return;
    setConfirmBusyId(msgId);
    try {
      const authHeader = await getAuthHeader();
      const response = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeader,
        },
        body: JSON.stringify({
          role: 'seller',
          store_id: store.id,
          action: decision,
          action_id: action.action_id,
          lang,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        setGatewayDisconnected(true);
        return;
      }

      const data = (await response.json()) as { reply?: string; message?: string };
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.pendingAction
            ? {
                ...m,
                pendingAction: {
                  ...m.pendingAction,
                  status: decision === 'confirm' ? 'confirmed' : 'cancelled',
                },
              }
            : m
        )
      );

      if (data.reply || data.message) {
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            role: 'assistant',
            text: String(data.reply || data.message),
            createdAt: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);
      }
    } catch {
      setGatewayDisconnected(true);
    } finally {
      setConfirmBusyId(null);
    }
  };

  if (!open) return null;

  const showAiLogo = Boolean(aiLogoUrl && !logoFailed);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Vexiso Seller AI"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{ borderColor: hexToRgba(brandColor, 0.32) }}
        className="w-full sm:max-w-lg h-[82dvh] max-h-[680px] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div
          style={{ borderBottomColor: hexToRgba(brandColor, 0.2) }}
          className="shrink-0 px-4 py-3.5 border-b flex items-center justify-between gap-3 bg-white dark:bg-slate-900"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={
                !showAiLogo
                  ? {
                      backgroundColor: hexToRgba(brandColor, 0.12),
                      color: brandColor,
                    }
                  : undefined
              }
              className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700"
            >
              {showAiLogo ? (
                <img
                  src={aiLogoUrl || ''}
                  alt="Vexiso Seller AI"
                  className="w-7 h-7 object-contain"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <Sparkles className="w-4.5 h-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {isBn ? 'Vexiso সেলার AI' : 'Vexiso Seller AI'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isBn
                  ? 'ভয়েস ও টেক্সট · শুধুমাত্র এই সেশনের জন্য'
                  : 'Voice & text · Session only (not saved to DB)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setGatewayDisconnected(false);
                }}
                title={isBn ? 'সেশন পরিষ্কার করুন' : 'Clear session'}
                aria-label={isBn ? 'সেশন পরিষ্কার করুন' : 'Clear session'}
                className="w-9 h-9 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
              className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/50"
        >
          {/* Honest Disconnected Gateway Banner */}
          {gatewayDisconnected && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800/80 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{disconnectedMessage}</span>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <div
                style={{
                  backgroundColor: hexToRgba(brandColor, 0.1),
                  color: brandColor,
                }}
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
              >
                {showAiLogo ? (
                  <img
                    src={aiLogoUrl || ''}
                    alt="Vexiso AI"
                    className="w-8 h-8 object-contain"
                    onError={() => setLogoFailed(true)}
                  />
                ) : (
                  <Sparkles className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isBn
                    ? `হ্যালো, ${store.name}`
                    : `Ready to assist ${store.name}`}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                  {isBn
                    ? 'আপনার স্টোরের অর্ডার, প্রোডাক্ট বা রিপোর্ট সম্পর্কে ভয়েস বা টেক্সটে জিজ্ঞেস করুন। কোনো পরিবর্তন আপনার নিশ্চিতকরণ ছাড়া করা হবে না।'
                    : 'Ask about your store orders, products, or analytics via text or voice. Nothing in your database is ever modified without your explicit confirmation.'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isBn
                    ? 'সার্ভার /api/ai-assistant গেটওয়ের সাথে সংযুক্ত'
                    : 'Connects securely to POST /api/ai-assistant'}
                </span>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-2`}
                >
                  <div
                    style={
                      isUser
                        ? { backgroundColor: brandColor, color: brandText }
                        : undefined
                    }
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
                      isUser
                        ? 'rounded-br-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p
                      className={`mt-1 text-[10px] tabular-nums ${
                        isUser ? 'opacity-80' : 'text-slate-400'
                      }`}
                    >
                      {msg.createdAt}
                    </p>
                  </div>

                  {/* Explicit User Confirmation Card for DB Actions */}
                  {msg.pendingAction && (
                    <div
                      style={{ borderColor: hexToRgba(brandColor, 0.35) }}
                      className="max-w-[92%] w-full rounded-2xl border bg-white dark:bg-slate-900 p-3.5 space-y-2.5 shadow-sm"
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {msg.pendingAction.title}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {msg.pendingAction.summary}
                        </p>
                      </div>

                      {msg.pendingAction.details && msg.pendingAction.details.length > 0 && (
                        <ul className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1 pl-4 list-disc">
                          {msg.pendingAction.details.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      )}

                      {msg.pendingAction.status === 'pending' ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={confirmBusyId === msg.id}
                            onClick={() =>
                              void handleActionDecision(msg.id, msg.pendingAction!, 'confirm')
                            }
                            style={{ backgroundColor: brandColor, color: brandText }}
                            className="flex-1 min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isBn ? 'নিশ্চিত করুন' : 'Confirm'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={confirmBusyId === msg.id}
                            onClick={() =>
                              void handleActionDecision(msg.id, msg.pendingAction!, 'cancel')
                            }
                            className="flex-1 min-h-[36px] px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            {isBn ? 'বাতিল' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <p
                          className={`text-[11px] font-semibold ${
                            msg.pendingAction.status === 'confirmed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {msg.pendingAction.status === 'confirmed'
                            ? isBn
                              ? 'নিশ্চিত করা হয়েছে'
                              : 'Confirmed'
                            : isBn
                              ? 'বাতিল করা হয়েছে'
                              : 'Cancelled'}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-400 animate-pulse" />
                <span>{isBn ? 'যোগাযোগ হচ্ছে...' : 'Contacting AI gateway...'}</span>
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          {voiceError && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 px-1">{voiceError}</p>
          )}
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={handleToggleVoice}
              disabled={!speechSupported}
              title={
                !speechSupported
                  ? isBn
                    ? 'ভয়েস সমর্থিত নয়'
                    : 'Voice not supported'
                  : listening
                    ? isBn
                      ? 'শোনা বন্ধ করুন'
                      : 'Stop listening'
                    : isBn
                      ? 'বাংলা / ইংরেজিতে বলুন'
                      : 'Speak command (Bangla/English)'
              }
              aria-label={isBn ? 'ভয়েস কমান্ড' : 'Voice command'}
              style={
                listening
                  ? { backgroundColor: '#EF4444', color: '#FFFFFF', borderColor: '#EF4444' }
                  : undefined
              }
              className={`min-w-[42px] min-h-[42px] rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                listening
                  ? 'animate-pulse shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              enterKeyHint="enter"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                const el = e.currentTarget;
                el.style.height = 'auto';
                el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                isBn
                  ? 'কমান্ড লিখুন... (নতুন লাইনের জন্য Enter)'
                  : 'Type a command... (Enter for new line)'
              }
              className="flex-1 min-w-0 min-h-[42px] max-h-[140px] px-3.5 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-teal-600 resize-none overflow-y-auto leading-relaxed"
            />

            <button
              type="button"
              disabled={sending || !input.trim()}
              onClick={() => void handleSend()}
              style={{ backgroundColor: brandColor, color: brandText }}
              aria-label={isBn ? 'পাঠান' : 'Send'}
              className="min-w-[42px] min-h-[42px] px-3.5 rounded-xl flex items-center justify-center shrink-0 hover:brightness-105 active:scale-[0.96] disabled:opacity-45 transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
