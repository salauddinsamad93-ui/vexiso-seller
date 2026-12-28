import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  RotateCcw,
  Wallet,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { formatTaka } from '../lib/i18n';
import {
  Language,
  OrderRecord,
  ReturnRequestRecord,
  ReturnRequestStatus,
  ReturnRequestType,
} from '../types/vexiso';
import { ResilientProductImage } from './ResilientProductImage';
import { WhiteSelectOption, WhiteSelectSheet } from './WhiteSelectSheet';

export type ReturnReviewDecision = 'approved' | 'need_info' | 'refunded' | 'rejected';

export interface ReturnReviewActionPayload {
  decision: ReturnReviewDecision;
  sellerNote: string;
  refundAmount?: number | null;
  refundMethod?: string;
  refundTrxId?: string;
}

export const RETURN_STATUS_META: Record<
  ReturnRequestStatus,
  { en: string; bn: string; badgeClass: string }
> = {
  pending: {
    en: 'Pending',
    bn: 'অপেক্ষমাণ',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  need_info: {
    en: 'Need Info',
    bn: 'তথ্য প্রয়োজন',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  approved: {
    en: 'Approved',
    bn: 'অনুমোদিত',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  refunded: {
    en: 'Refunded',
    bn: 'রিফান্ড সম্পন্ন',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  rejected: {
    en: 'Not Eligible',
    bn: 'প্রযোজ্য নয়',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const RETURN_TYPE_META: Record<
  ReturnRequestType,
  { en: string; bn: string; badgeClass: string }
> = {
  return: {
    en: 'Return',
    bn: 'রিটার্ন',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  refund: {
    en: 'Refund',
    bn: 'রিফান্ড',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  return_refund: {
    en: 'Return & Refund',
    bn: 'রিটার্ন ও রিফান্ড',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
};

const NEED_INFO_CHIPS: Array<{ en: string; bn: string }> = [
  {
    en: 'Clearer photo needed',
    bn: 'আরও স্পষ্ট ছবি প্রয়োজন',
  },
  {
    en: 'Issue/seal not visible',
    bn: 'সমস্যা বা সিল স্পষ্ট দেখা যাচ্ছে না',
  },
  {
    en: 'Add bKash/Nagad number for refund',
    bn: 'রিফান্ডের জন্য বিকাশ/নগদ নম্বর দিন',
  },
];

const REJECT_CHIPS: Array<{ en: string; bn: string }> = [
  {
    en: 'Outside return window',
    bn: 'রিটার্ন সময়সীমা পার হয়ে গেছে',
  },
  {
    en: 'Product used or damaged',
    bn: 'পণ্য ব্যবহৃত বা ক্ষতিগ্রস্ত হয়েছে',
  },
  {
    en: 'Policy does not apply',
    bn: 'এই ক্ষেত্রে রিটার্ন পলিসি প্রযোজ্য নয়',
  },
];

function inferRefundMethodOption(rawMethod?: string | null): string {
  const m = String(rawMethod || '')
    .trim()
    .toLowerCase();
  if (m.includes('nagad') || m.includes('নগদ')) return 'Nagad';
  if (m.includes('cash') || m.includes('ক্যাশ')) return 'Cash';
  if (m.includes('rocket') || m.includes('রকেট')) return 'Rocket';
  if (m.includes('bank') || m.includes('ব্যাংক')) return 'Bank';
  return 'bKash';
}

interface ReturnReviewSheetProps {
  open: boolean;
  lang: Language;
  request: ReturnRequestRecord | null;
  linkedOrder?: OrderRecord | null;
  submitting: boolean;
  errorMsg?: string | null;
  onClose: () => void;
  onZoomPhoto: (url: string) => void;
  onSubmitAction: (payload: ReturnReviewActionPayload) => Promise<void>;
}

export const ReturnReviewSheet: React.FC<ReturnReviewSheetProps> = ({
  open,
  lang,
  request,
  linkedOrder,
  submitting,
  errorMsg,
  onClose,
  onZoomPhoto,
  onSubmitAction,
}) => {
  const { goBack } = useBackNav();
  useBackLayer(open, onClose, { modalKey: 'return-review-sheet' });

  const [decision, setDecision] = useState<ReturnReviewDecision>('approved');
  const [note, setNote] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState('bKash');
  const [refundTrxId, setRefundTrxId] = useState('');
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationMsg(null);

    const initialDecision: ReturnReviewDecision =
      request?.status === 'need_info'
        ? 'need_info'
        : request?.status === 'refunded'
          ? 'refunded'
          : request?.status === 'rejected'
            ? 'rejected'
            : request?.status === 'approved' || linkedOrder?.status === 'returned'
              ? 'refunded'
              : 'approved';

    setDecision(initialDecision);
    setNote(request?.seller_note || '');

    const defaultAmount =
      request?.refund_amount != null
        ? String(request.refund_amount)
        : linkedOrder?.total_amount != null
          ? String(Math.round(Number(linkedOrder.total_amount)))
          : '';
    setRefundAmount(defaultAmount);
    setRefundMethod(
      inferRefundMethodOption(request?.refund_method || linkedOrder?.payment_method)
    );
    setRefundTrxId(request?.refund_trx_id || '');
  }, [open, request, linkedOrder]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  const methodOptions: WhiteSelectOption[] = useMemo(
    () => [
      {
        value: 'bKash',
        label: lang === 'bn' ? 'বিকাশ (bKash)' : 'bKash',
        dotClass: 'bg-pink-500',
      },
      {
        value: 'Nagad',
        label: lang === 'bn' ? 'নগদ (Nagad)' : 'Nagad',
        dotClass: 'bg-orange-500',
      },
      {
        value: 'Cash',
        label: lang === 'bn' ? 'ক্যাশ (নগদ টাকা)' : 'Cash',
        dotClass: 'bg-emerald-600',
      },
      {
        value: 'Rocket',
        label: lang === 'bn' ? 'রকেট (Rocket)' : 'Rocket',
        dotClass: 'bg-purple-600',
      },
      {
        value: 'Bank',
        label: lang === 'bn' ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer',
        dotClass: 'bg-slate-600',
      },
    ],
    [lang]
  );

  if (!open || (!request && !linkedOrder)) return null;
  if (typeof document === 'undefined') return null;

  const orderCode =
    request?.order_number ||
    linkedOrder?.order_number ||
    linkedOrder?.order_code ||
    request?.order_id?.slice(0, 8) ||
    linkedOrder?.id.slice(0, 8) ||
    request?.id.slice(0, 8) ||
    '';

  const customerName = request?.customer_name || linkedOrder?.customer_name || 'Customer';
  const customerPhone = request?.customer_phone || linkedOrder?.customer_phone || '';
  const photos = request?.photos || [];
  const reasonText = request?.reason || '';
  const reqType = request?.request_type || (linkedOrder?.status === 'refunded' ? 'refund' : 'return_refund');
  const reqTypeMeta = RETURN_TYPE_META[reqType];

  const appendChipToNote = (chipText: string) => {
    setValidationMsg(null);
    setNote((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chipText;
      if (trimmed.toLowerCase().includes(chipText.toLowerCase())) return prev;
      return `${trimmed}${trimmed.endsWith('.') || trimmed.endsWith('।') ? ' ' : ' · '}${chipText}`;
    });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationMsg(null);

    const trimmedNote = note.trim();

    if (decision === 'need_info' && !trimmedNote) {
      setValidationMsg(
        lang === 'bn'
          ? 'ক্রেতাকে কী তথ্য বা ছবি দিতে হবে তা লিখুন বা ওপরের অপশন থেকে বাছাই করুন।'
          : 'Please pick a quick reason or write what the customer needs to update.'
      );
      return;
    }

    if (decision === 'rejected' && !trimmedNote) {
      setValidationMsg(
        lang === 'bn'
          ? 'কেন প্রযোজ্য নয় তা লিখুন বা ওপরের একটি কারণ বাছাই করুন।'
          : 'Please select a reason or enter a short explanation for the customer.'
      );
      return;
    }

    let parsedAmount: number | null = null;
    if (decision === 'refunded') {
      const num = Number(refundAmount);
      if (!refundAmount.trim() || !Number.isFinite(num) || num <= 0) {
        setValidationMsg(
          lang === 'bn'
            ? 'সঠিক রিফান্ড পরিমাণ (৳) লিখুন।'
            : 'Please enter a valid Refund Amount (৳).'
        );
        return;
      }
      parsedAmount = Math.round(num);
    }

    await onSubmitAction({
      decision,
      sellerNote: trimmedNote,
      refundAmount: parsedAmount,
      refundMethod: decision === 'refunded' ? refundMethod : undefined,
      refundTrxId: decision === 'refunded' ? refundTrxId.trim() : undefined,
    });
  };

  const decisionCards: Array<{
    id: ReturnReviewDecision;
    labelEn: string;
    labelBn: string;
    icon: React.ReactNode;
    activeClass: string;
  }> = [
    {
      id: 'approved',
      labelEn: 'Approve / Returned',
      labelBn: 'অনুমোদন / রিটার্ন',
      icon: <CheckCircle2 className="w-4 h-4 shrink-0" />,
      activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-900',
    },
    {
      id: 'need_info',
      labelEn: 'Ask for Info',
      labelBn: 'তথ্য সংশোধন চাই',
      icon: <HelpCircle className="w-4 h-4 shrink-0" />,
      activeClass: 'border-amber-500 bg-amber-50 text-amber-950',
    },
    {
      id: 'refunded',
      labelEn: 'Mark Refunded',
      labelBn: 'রিফান্ড সম্পন্ন',
      icon: <Wallet className="w-4 h-4 shrink-0" />,
      activeClass: 'border-teal-600 bg-teal-50 text-teal-950',
    },
    {
      id: 'rejected',
      labelEn: 'Not Eligible',
      labelBn: 'প্রযোজ্য নয়',
      icon: <XCircle className="w-4 h-4 shrink-0" />,
      activeClass: 'border-rose-500 bg-rose-50 text-rose-950',
    },
  ];

  const activeConfirmStyle =
    decision === 'approved'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
      : decision === 'need_info'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : decision === 'refunded'
          ? 'bg-teal-700 hover:bg-teal-800 text-white'
          : 'bg-rose-600 hover:bg-rose-700 text-white';

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'bn' ? 'রিটার্ন ও রিফান্ড সিদ্ধান্ত' : 'Review Return & Refund Request'
      }
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col dark:bg-slate-900 dark:border-slate-700"
      >
        {/* Drag Handle (Mobile) */}
        <div className="pt-2.5 pb-1 flex justify-center bg-white sm:hidden shrink-0 dark:bg-slate-900">
          <span className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>

        {/* Clean White Sheet Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (!goBack()) onClose();
              }}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 truncate dark:text-slate-100">
                  {lang === 'bn'
                    ? 'রিটার্ন / রিফান্ড যাচাই'
                    : 'Review Return / Refund'}
                </h2>
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap${reqTypeMeta.badgeClass}`}
                >
                  {lang === 'bn' ? reqTypeMeta.bn : reqTypeMeta.en}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate font-mono dark:text-slate-400">
                #{orderCode} · {customerName}
                {customerPhone ? ` · ${customerPhone}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer dark:hover:bg-slate-700 dark:text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-white dark:bg-slate-900">
          {/* Calm Customer Context Summary */}
          {(reasonText || photos.length > 0 || request?.refund_account || request?.refund_method) && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2.5 dark:bg-slate-950">
              {reasonText && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'ক্রেতার কারণ' : 'Customer Reason'}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed mt-0.5 dark:text-slate-200">
                    {reasonText}
                  </p>
                </div>
              )}

              {(request?.refund_method || request?.refund_account) && (
                <div className="flex items-center gap-2 text-xs text-slate-700 pt-1 border-t border-slate-200/70 dark:text-slate-300">
                  <CreditCard className="w-3.5 h-3.5 text-teal-700 shrink-0 dark:text-teal-400" />
                  <span className="font-medium">
                    {lang === 'bn' ? 'রিফান্ড অ্যাকাউন্ট:' : 'Refund Account:'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {[request?.refund_method, request?.refund_account].filter(Boolean).join(' · ')}
                  </span>
                </div>
              )}

              {photos.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {photos.map((url, idx) => (
                    <button
                      key={`sheet-photo-${idx}`}
                      type="button"
                      onClick={() => onZoomPhoto(url)}
                      className="group relative w-14 h-14 rounded-lg border border-slate-200 bg-white overflow-hidden cursor-pointer hover:border-teal-500 transition-colors dark:border-slate-700 dark:bg-slate-900"
                      aria-label={lang === 'bn' ? 'ছবি বড় করে দেখুন' : 'Zoom photo'}
                    >
                      <ResilientProductImage
                        src={url}
                        alt={`Proof ${idx + 1}`}
                        iconClassName="w-4 h-4 text-slate-400"
                      />
                      <span className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <ZoomIn className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!request && linkedOrder && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 text-xs text-slate-600 flex items-center justify-between gap-2 dark:bg-slate-950 dark:text-slate-400">
              <span className="flex items-center gap-2">
                <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0 dark:text-slate-400" />
                <span>
                  {lang === 'bn'
                    ? 'সরাসরি অর্ডার থেকে অ্যাকশন নিচ্ছেন'
                    : 'Acting directly on order record'}
                </span>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {formatTaka(linkedOrder.total_amount, lang)}
              </span>
            </div>
          )}

          {/* 4 Uncluttered Action Choices */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'সিদ্ধান্ত বেছে নিন' : 'Choose Seller Action'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {decisionCards.map((item) => {
                const isActive = decision === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setDecision(item.id);
                      setValidationMsg(null);
                    }}
                    className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                      isActive
                        ? `${item.activeClass} shadow-2xs`
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{lang === 'bn' ? item.labelBn : item.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Decision-Specific Uncluttered Fields */}
          {decision === 'need_info' && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? '১-ট্যাপ কুইক অপশন' : '1-Tap Quick Reasons'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {NEED_INFO_CHIPS.map((chip) => {
                  const chipLabel = lang === 'bn' ? chip.bn : chip.en;
                  const selected = note.toLowerCase().includes(chipLabel.toLowerCase());
                  return (
                    <button
                      key={chip.en}
                      type="button"
                      onClick={() => appendChipToNote(chipLabel)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer${
                        selected
                          ? 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      + {chipLabel}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="return-review-note"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {lang === 'bn'
                    ? 'ক্রেতার জন্য বার্তা (সংশোধন ও পুনরায় জমার নির্দেশনা)'
                    : 'Note to customer (asks buyer to fix details & resubmit)'}
                </label>
                <textarea
                  id="return-review-note"
                  rows={3}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setValidationMsg(null);
                  }}
                  placeholder={
                    lang === 'bn'
                      ? 'যেমন: অনুগ্রহ করে পণ্যের স্পষ্ট ছবি ও রিফান্ড বিকাশ নম্বর যোগ করে আবার পাঠান...'
                      : 'e.g., Please upload a clearer photo and add your bKash/Nagad number, then resubmit...'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-amber-500 resize-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {decision === 'refunded' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="return-refund-amount"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {lang === 'bn' ? 'রিফান্ড পরিমাণ (৳)' : 'Refund Amount (৳)'}
                  </label>
                  <input
                    id="return-refund-amount"
                    type="number"
                    min={1}
                    value={refundAmount}
                    onChange={(e) => {
                      setRefundAmount(e.target.value);
                      setValidationMsg(null);
                    }}
                    placeholder="e.g. 850"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-semibold tabular-nums border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'bn' ? 'রিফান্ড মাধ্যম' : 'Method'}
                  </span>
                  <WhiteSelectSheet
                    lang={lang}
                    title={lang === 'bn' ? 'রিফান্ড মাধ্যম বাছাই করুন' : 'Select Refund Method'}
                    ariaLabel={lang === 'bn' ? 'রিফান্ড মাধ্যম' : 'Refund Method'}
                    value={refundMethod}
                    options={methodOptions}
                    onChange={(val) => setRefundMethod(val)}
                    buttonClassName="min-h-[42px] rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="return-refund-trx"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {lang === 'bn'
                    ? 'ট্রানজেকশন আইডি (TrxID)'
                    : 'Transaction ID (TrxID)'}
                </label>
                <input
                  id="return-refund-trx"
                  type="text"
                  value={refundTrxId}
                  onChange={(e) => setRefundTrxId(e.target.value)}
                  placeholder={
                    refundMethod === 'Cash'
                      ? lang === 'bn'
                        ? 'ক্যাশ রিফান্ড হলে ঐচ্ছিক'
                        : 'Optional for Cash refund'
                      : lang === 'bn'
                        ? 'যেমন: BKA89X23Q'
                        : 'e.g., BKA89X23Q'
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="return-refund-note"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {lang === 'bn' ? 'ঐচ্ছিক নোট' : 'Optional Note'}
                </label>
                <input
                  id="return-refund-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'যেমন: আপনার বিকাশ নম্বরে টাকা পাঠানো হয়েছে'
                      : 'e.g., Sent to your bKash account'
                  }
                  className="w-full min-h-[40px] px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {decision === 'rejected' && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? '১-ট্যাপ কুইক কারণ' : '1-Tap Quick Reasons'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {REJECT_CHIPS.map((chip) => {
                  const chipLabel = lang === 'bn' ? chip.bn : chip.en;
                  const selected = note.toLowerCase().includes(chipLabel.toLowerCase());
                  return (
                    <button
                      key={chip.en}
                      type="button"
                      onClick={() => appendChipToNote(chipLabel)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer${
                        selected
                          ? 'border-rose-400 bg-rose-50 text-rose-900 dark:bg-rose-950/40'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      + {chipLabel}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="return-reject-note"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {lang === 'bn'
                    ? 'ক্রেতার জন্য বিনীত ব্যাখ্যা'
                    : 'Polite Explanation to Customer'}
                </label>
                <textarea
                  id="return-reject-note"
                  rows={3}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setValidationMsg(null);
                  }}
                  placeholder={
                    lang === 'bn'
                      ? 'কেন এই অনুরোধটি গ্রহণ করা যাচ্ছে না তা স্পষ্টভাবে লিখুন...'
                      : 'Explain politely why this request does not meet eligibility...'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-rose-500 resize-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {decision === 'approved' && (
            <div className="space-y-1">
              <label
                htmlFor="return-approve-note"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'bn'
                  ? 'ক্রেতার জন্য ঐচ্ছিক নোট (যেমন: পিকআপ তথ্য)'
                  : 'Optional Note for Customer (e.g., pickup schedule)'}
              </label>
              <textarea
                id="return-approve-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: আমাদের কুরিয়ার পার্টনার আগামীকাল পার্সেল পিকআপ করবে।'
                    : 'e.g., Our courier partner will collect the parcel tomorrow.'
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600 resize-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}

          {(validationMsg || errorMsg) && (
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationMsg || errorMsg}</span>
            </div>
          )}
        </div>

        {/* Sheet Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0 pb-safe dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[42px] px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50 dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700"
          >
            {lang === 'bn' ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`min-h-[42px] px-5 text-xs font-semibold rounded-xl transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap${activeConfirmStyle}`}
          >
            {submitting
              ? lang === 'bn'
                ? 'সংরক্ষণ হচ্ছে...'
                : 'Updating...'
              : decision === 'approved'
                ? lang === 'bn'
                  ? 'অনুমোদন ও রিটার্ন করুন'
                  : 'Approve / Returned'
                : decision === 'need_info'
                  ? lang === 'bn'
                    ? 'তথ্য সংশোধন চান'
                    : 'Ask for More Info'
                  : decision === 'refunded'
                    ? lang === 'bn'
                      ? 'রিফান্ড সম্পন্ন করুন'
                      : 'Confirm Refund'
                    : lang === 'bn'
                      ? 'প্রযোজ্য নয় সেভ করুন'
                      : 'Mark Not Eligible'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
