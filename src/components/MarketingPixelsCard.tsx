import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
} from 'lucide-react';
import { Language } from '../types/vexiso';

export interface TrackingPixelsValue {
  fb_pixel_id: string;
  tiktok_pixel_id: string;
  ga4_measurement_id: string;
  gtm_container_id: string;
  custom_pixel_code: string;
}

export function isValidMetaPixel(val: string): boolean {
  return val.replace(/\D/g, '').length >= 8;
}

export function isValidTiktokPixel(val: string): boolean {
  return /^[A-Za-z0-9_-]{8,}$/.test(val.trim());
}

export function isValidGa4Id(val: string): boolean {
  return /^G-[A-Z0-9]{5,}$/i.test(val.trim());
}

export function isValidGtmId(val: string): boolean {
  return /^GTM-[A-Z0-9]{4,}$/i.test(val.trim());
}

export function isValidCustomScript(val: string): boolean {
  return val.trim().length >= 10;
}

interface MarketingPixelsCardProps {
  value: TrackingPixelsValue;
  onChange: (next: TrackingPixelsValue) => void;
  lang: Language;
  title?: string;
  subtitle?: string;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onBack?: () => void;
  placeholders?: Partial<TrackingPixelsValue>;
  idPrefix?: string;
}

function ReadyBadge({ lang }: { lang: Language }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold shrink-0">
      <CheckCircle2 className="w-3 h-3" />
      <span>{lang === 'bn' ? 'প্রস্তুত (Ready)' : 'Ready'}</span>
    </span>
  );
}

export function MarketingPixelsCard({
  value,
  onChange,
  lang,
  title,
  subtitle,
  defaultExpanded = true,
  expanded: controlledExpanded,
  onExpandedChange,
  onBack,
  placeholders,
  idPrefix = 'pixel',
}: MarketingPixelsCardProps) {
  const isBn = lang === 'bn';
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isControlled = typeof controlledExpanded === 'boolean';
  const expanded = isControlled ? controlledExpanded : internalExpanded;
  const setExpanded = (next: boolean) => {
    if (!isControlled) setInternalExpanded(next);
    onExpandedChange?.(next);
  };

  const metaValid = isValidMetaPixel(value.fb_pixel_id);
  const tiktokValid = isValidTiktokPixel(value.tiktok_pixel_id);
  const ga4Valid = isValidGa4Id(value.ga4_measurement_id);
  const gtmValid = isValidGtmId(value.gtm_container_id);
  const customValid = isValidCustomScript(value.custom_pixel_code);

  const readyCount = [metaValid, tiktokValid, ga4Valid, gtmValid, customValid].filter(Boolean).length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-2xs">
      {/* Clickable Collapsible Header */}
      <button
        type="button"
        onClick={() => {
          if (expanded && onBack) {
            onBack();
          } else {
            setExpanded(!expanded);
          }
        }}
        aria-expanded={expanded}
        className="w-full px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {title ||
                  (isBn ? 'মার্কেটিং পিক্সেল ও ট্র্যাকিং' : 'Marketing Pixels & Tracking')}
              </h2>
              {readyCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {isBn ? `${readyCount}টি চালু` : `${readyCount} Ready`}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle ||
                (isBn
                  ? 'Meta/Facebook, TikTok, GA4, Google Tag Manager অথবা কাস্টম স্ক্রিপ্ট যোগ করুন — না চাইলে ফাঁকা রাখুন'
                  : 'Connect Meta/Facebook, TikTok, GA4, Google Tag Manager, or custom tracking scripts (leave blank if not needed)')}
            </p>
          </div>
        </div>

        <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </span>
      </button>

      {expanded && (
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
          {onBack && (
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-200 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isBn ? 'সেটিংসে ফিরুন' : 'Back to Settings'}</span>
              </button>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {isBn ? 'পিক্সেল সাব-সেটিংস' : 'Pixel Sub-Settings'}
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Meta / Facebook Pixel ID */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 min-h-[20px]">
                <label
                  htmlFor={`${idPrefix}-meta`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isBn ? 'Meta / Facebook Pixel ID' : 'Meta / Facebook Pixel ID'}
                </label>
                {metaValid && <ReadyBadge lang={lang} />}
              </div>
              <input
                id={`${idPrefix}-meta`}
                type="text"
                inputMode="numeric"
                value={value.fb_pixel_id}
                onChange={(e) =>
                  onChange({
                    ...value,
                    fb_pixel_id: e.target.value.replace(/\D/g, '').slice(0, 20),
                  })
                }
                placeholder={placeholders?.fb_pixel_id || '123456789012345'}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {value.fb_pixel_id.trim().length > 0 && !metaValid ? (
                <p className="text-[11px] text-amber-700 font-medium">
                  {isBn
                    ? 'সঠিক সংখ্যার Pixel ID দিন (কমপক্ষে ৮ সংখ্যা)'
                    : 'Enter a numeric Pixel ID with at least 8 digits'}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'শুধুমাত্র সংখ্যার আইডি — PageView, AddToCart ও Purchase ট্র্যাক করবে।'
                    : 'Digits only — tracks PageView, AddToCart & Purchase events.'}
                </p>
              )}
            </div>

            {/* 2. TikTok Pixel ID */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 min-h-[20px]">
                <label
                  htmlFor={`${idPrefix}-tiktok`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isBn ? 'TikTok Pixel ID' : 'TikTok Pixel ID'}
                </label>
                {tiktokValid && <ReadyBadge lang={lang} />}
              </div>
              <input
                id={`${idPrefix}-tiktok`}
                type="text"
                value={value.tiktok_pixel_id}
                onChange={(e) =>
                  onChange({
                    ...value,
                    tiktok_pixel_id: e.target.value
                      .replace(/[^A-Za-z0-9_-]/g, '')
                      .toUpperCase()
                      .slice(0, 40),
                  })
                }
                placeholder={placeholders?.tiktok_pixel_id || 'C9XXXXXXXXXXXXXX'}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {value.tiktok_pixel_id.trim().length > 0 && !tiktokValid ? (
                <p className="text-[11px] text-amber-700 font-medium">
                  {isBn
                    ? 'কমপক্ষে ৮ অক্ষর/সংখ্যার সঠিক TikTok Pixel ID দিন'
                    : 'Enter an alphanumeric TikTok Pixel ID (min. 8 characters)'}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'TikTok Ads Manager থেকে প্রাপ্ত অক্ষর ও সংখ্যার Pixel ID।'
                    : 'Alphanumeric ID from TikTok Events Manager.'}
                </p>
              )}
            </div>

            {/* 3. Google Analytics 4 (GA4) Measurement ID */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 min-h-[20px]">
                <label
                  htmlFor={`${idPrefix}-ga4`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isBn
                    ? 'Google Analytics 4 (GA4) Measurement ID'
                    : 'Google Analytics 4 (GA4) Measurement ID'}
                </label>
                {ga4Valid && <ReadyBadge lang={lang} />}
              </div>
              <input
                id={`${idPrefix}-ga4`}
                type="text"
                value={value.ga4_measurement_id}
                onChange={(e) =>
                  onChange({
                    ...value,
                    ga4_measurement_id: e.target.value.replace(/\s+/g, '').toUpperCase().slice(0, 32),
                  })
                }
                placeholder={placeholders?.ga4_measurement_id || 'G-XXXXXXXXXX'}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {value.ga4_measurement_id.trim().length > 0 && !ga4Valid ? (
                <p className="text-[11px] text-amber-700 font-medium">
                  {isBn
                    ? 'G- দিয়ে শুরু হওয়া সঠিক GA4 ID দিন (যেমন: G-XXXXXXXXXX)'
                    : 'Must start with G- (e.g., G-XXXXXXXXXX)'}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'যেমন: G-XXXXXXXXXX — ভিজিটর ও সেল অ্যানালিটিক্স দেখতে।'
                    : 'e.g., G-XXXXXXXXXX — measures traffic and purchase events.'}
                </p>
              )}
            </div>

            {/* 4. Google Tag Manager (GTM) Container ID */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 min-h-[20px]">
                <label
                  htmlFor={`${idPrefix}-gtm`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isBn
                    ? 'Google Tag Manager (GTM) Container ID'
                    : 'Google Tag Manager (GTM) Container ID'}
                </label>
                {gtmValid && <ReadyBadge lang={lang} />}
              </div>
              <input
                id={`${idPrefix}-gtm`}
                type="text"
                value={value.gtm_container_id}
                onChange={(e) =>
                  onChange({
                    ...value,
                    gtm_container_id: e.target.value.replace(/\s+/g, '').toUpperCase().slice(0, 32),
                  })
                }
                placeholder={placeholders?.gtm_container_id || 'GTM-XXXXXXX'}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              {value.gtm_container_id.trim().length > 0 && !gtmValid ? (
                <p className="text-[11px] text-amber-700 font-medium">
                  {isBn
                    ? 'GTM- দিয়ে শুরু হওয়া সঠিক Container ID দিন (যেমন: GTM-XXXXXXX)'
                    : 'Must start with GTM- (e.g., GTM-XXXXXXX)'}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'যেমন: GTM-XXXXXXX — একাধিক অ্যাড ট্যাগ একসাথে চালাতে।'
                    : 'e.g., GTM-XXXXXXX — loads your Tag Manager workspace.'}
                </p>
              )}
            </div>

            {/* 5. Other Pixel / Custom Header Script */}
            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 min-h-[20px]">
                <label
                  htmlFor={`${idPrefix}-custom-script`}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <Code2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {isBn
                      ? 'অন্যান্য পিক্সেল / কাস্টম হেডার স্ক্রিপ্ট (ঐচ্ছিক)'
                      : 'Other Pixel / Custom Header Script (Optional)'}
                  </span>
                </label>
                {customValid && <ReadyBadge lang={lang} />}
              </div>
              <textarea
                id={`${idPrefix}-custom-script`}
                rows={3}
                value={value.custom_pixel_code}
                onChange={(e) =>
                  onChange({
                    ...value,
                    custom_pixel_code: e.target.value,
                  })
                }
                placeholder={
                  placeholders?.custom_pixel_code ||
                  '<script>\n  // Snapchat Pixel, Pinterest Tag, Microsoft Clarity, etc.\n</script>'
                }
                className="w-full px-3.5 py-2.5 text-xs font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 resize-y"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'Snapchat Pixel, Pinterest Tag, Microsoft Clarity অথবা অন্য কোনো <script> কোড এখানে পেস্ট করতে পারেন।'
                  : 'Optional textarea for Snapchat Pixel, Pinterest Tag, Microsoft Clarity, or other <script> snippets.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
