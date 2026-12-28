import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  MessageSquare,
  Pencil,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { COPY, formatDateTime } from '../lib/i18n';
import {
  deleteStoreReview,
  formatSupabaseError,
  insertCustomerStoreNotification,
  saveSellerReviewReply,
} from '../lib/supabase';
import {
  getPrimaryProductImage,
  Language,
  ProductRecord,
  ReviewRecord,
} from '../types/vexiso';
import { ConfirmDialog } from './ConfirmDialog';
import { ResilientProductImage } from './ResilientProductImage';

interface ReviewsViewProps {
  storeId: string;
  storeName?: string;
  lang: Language;
  reviews: ReviewRecord[];
  products?: ProductRecord[];
  loading: boolean;
  onReviewsChange: (next: ReviewRecord[]) => void;
  onReviewHidden?: (message: string) => void;
}

export function ReviewsView({
  storeId,
  storeName,
  lang,
  reviews,
  products = [],
  loading,
  onReviewsChange,
  onReviewHidden,
}: ReviewsViewProps) {
  const t = COPY[lang];
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [draftReply, setDraftReply] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [expandedCommentIds, setExpandedCommentIds] = useState<Set<string>>(() => new Set());

  const [deleteTarget, setDeleteTarget] = useState<ReviewRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useBackLayer(Boolean(deleteTarget), () => setDeleteTarget(null));

  const productById = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const productByTitle = useMemo(() => {
    const map = new Map<string, ProductRecord>();
    for (const p of products) {
      if (p.title) map.set(p.title.trim().toLowerCase(), p);
    }
    return map;
  }, [products]);

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
      : null;

  const toggleExpandComment = (reviewId: string) => {
    setExpandedCommentIds((prev) => {
      const next = new Set(prev);
      if (next.has(reviewId)) next.delete(reviewId);
      else next.add(reviewId);
      return next;
    });
  };

  const startReply = (review: ReviewRecord) => {
    setEditingReviewId(review.id);
    setDraftReply(review.seller_reply || '');
    setErrorMsg(null);
  };

  const handleSaveReply = async (review: ReviewRecord) => {
    if (!draftReply.trim()) return;
    setSavingId(review.id);
    setErrorMsg(null);
    try {
      const updated = await saveSellerReviewReply(storeId, review.id, draftReply);
      onReviewsChange(reviews.map((r) => (r.id === review.id ? updated : r)));

      void insertCustomerStoreNotification({
        store_id: storeId,
        customer_phone: review.customer_phone ?? null,
        title:
          lang === 'bn'
            ? `${storeName || 'দোকান'} আপনার রিভিউতে উত্তর দিয়েছে`
            : `${storeName || 'Seller'} replied to your review`,
        message: draftReply.trim(),
        type: 'review_reply',
      });

      setEditingReviewId(null);
      setDraftReply('');
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSavingId(null);
    }
  };

  const [hiddenNotice, setHiddenNotice] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setHiddenNotice(null);
    try {
      await deleteStoreReview(storeId, deleteTarget.id);
      onReviewsChange(reviews.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
      const toastMsg =
        'Review removed from your panel (genuine customer reviews remain visible on the product page)';
      if (onReviewHidden) {
        onReviewHidden(toastMsg);
      } else {
        setHiddenNotice(toastMsg);
      }
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
            {t.reviews.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 dark:text-slate-400">{t.reviews.subtitle}</p>
        </div>

        {avgRating && (
          <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            <span className="font-mono font-bold tabular-nums">{avgRating} / 5.0</span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-500 tabular-nums dark:text-slate-400">
              {reviews.length} {lang === 'bn' ? 'টি রিভিউ' : 'reviews'}
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {hiddenNotice && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <Check className="w-4 h-4 shrink-0" />
          <span>{hiddenNotice}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse dark:bg-slate-900 dark:border-slate-700"
            />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 dark:bg-slate-900 dark:border-slate-700">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto dark:bg-slate-800">
            <MessageSquare className="w-6 h-6" />
          </div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{t.reviews.emptyTitle}</p>
          <p className="text-sm text-slate-500 max-w-sm mx-auto dark:text-slate-400">{t.reviews.emptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => {
            const isEditing = editingReviewId === review.id;
            const stars = Math.max(1, Math.min(5, Math.round(Number(review.rating || 5))));
            const rawTitle = (review.product_name || review.product_title || '').trim();
            const matchedProduct =
              (review.product_id ? productById.get(review.product_id) : undefined) ||
              (rawTitle ? productByTitle.get(rawTitle.toLowerCase()) : undefined);
            const displayProductName = rawTitle || matchedProduct?.title || '';
            const displayProductImage =
              review.product_image || getPrimaryProductImage(matchedProduct) || undefined;

            const commentText = (review.comment || '').trim();
            const isLongComment = commentText.length > 95 || commentText.includes('\n');
            const isCommentExpanded = expandedCommentIds.has(review.id);
            const replyTimestamp = review.replied_at || review.seller_reply_date;

            return (
              <div
                key={review.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs dark:bg-slate-900 dark:border-slate-700"
              >
                {/* Product Header: Thumbnail + Product Name */}
                {(displayProductName || displayProductImage) && (
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center dark:bg-slate-800 dark:border-slate-700">
                      <ResilientProductImage
                        src={displayProductImage}
                        alt={displayProductName || 'Product'}
                        iconClassName="w-4 h-4 text-slate-400"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate dark:text-slate-100">
                        {displayProductName || (lang === 'bn' ? 'স্টোর প্রোডাক্ট' : 'Store Product')}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {lang === 'bn' ? 'রিভিউকৃত পণ্য' : 'Reviewed product'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Reviewer + Stars + Delete */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-sm text-slate-900 block dark:text-slate-100">
                      {review.customer_name}
                    </span>
                    <p className="text-xs text-slate-400 inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3 h-3" />
                      {formatDateTime(review.created_at, lang)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5" aria-label={`${stars} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${
                            n <= stars
                              ? 'text-amber-500 fill-amber-500'
                              : 'text-slate-200 fill-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(review)}
                      aria-label={`Delete review from ${review.customer_name}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Review Comment with Facebook-style Read More / আরও পড়ুন toggle */}
                <div className="space-y-1">
                  <p
                    className={`text-sm text-slate-700 leading-relaxed whitespace-pre-line dark:text-slate-300${
                      isLongComment && !isCommentExpanded ? 'line-clamp-2' : ''
                    }`}
                  >
                    {commentText}
                  </p>
                  {isLongComment && (
                    <button
                      type="button"
                      onClick={() => toggleExpandComment(review.id)}
                      className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer dark:text-teal-400"
                    >
                      {isCommentExpanded
                        ? lang === 'bn'
                          ? 'কম দেখুন'
                          : 'Show Less'
                        : lang === 'bn'
                          ? 'আরও পড়ুন (Read More)'
                          : 'Read More'}
                    </button>
                  )}
                </div>

                {/* Existing Seller Reply or Reply Editor */}
                {isEditing ? (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5 dark:border-slate-800">
                    <label
                      htmlFor={`reply-${review.id}`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {t.reviews.yourReply}
                    </label>
                    <textarea
                      id={`reply-${review.id}`}
                      rows={3}
                      value={draftReply}
                      onChange={(e) => setDraftReply(e.target.value)}
                      placeholder={t.reviews.replyPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:border-slate-700"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReviewId(null);
                          setDraftReply('');
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer dark:text-slate-400 dark:bg-slate-800 dark:hover:bg-slate-700"
                      >
                        {t.products.cancel}
                      </button>
                      <button
                        type="button"
                        disabled={savingId === review.id || !draftReply.trim()}
                        onClick={() => handleSaveReply(review)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {savingId === review.id
                            ? lang === 'bn'
                              ? 'সেভ হচ্ছে...'
                              : 'Saving...'
                            : t.reviews.saveReply}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : review.seller_reply ? (
                  <div className="pt-3 border-t border-slate-100 space-y-1.5 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-teal-800 font-semibold dark:text-teal-300">
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.reviews.yourReply}</span>
                        {replyTimestamp && (
                          <span className="text-slate-400 font-normal tabular-nums">
                            · {t.reviews.repliedOn} {formatDateTime(replyTimestamp, lang)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => startReply(review)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-teal-700 cursor-pointer dark:text-slate-400"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{t.reviews.editReply}</span>
                      </button>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 rounded-lg p-3 dark:text-slate-400 dark:bg-slate-950">
                      {review.seller_reply}
                    </p>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => startReply(review)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors cursor-pointer dark:text-teal-400 dark:bg-teal-950/40"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{t.reviews.writeReply}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={lang === 'bn' ? 'প্যানেল থেকে রিভিউ সরাবেন?' : 'Remove Review from Panel?'}
        message={
          lang === 'bn'
            ? `এতে ${deleteTarget?.customer_name}-এর রিভিউটি শুধু আপনার সেলার প্যানেল থেকে সরে যাবে (ক্রেতাদের আসল রিভিউ প্রোডাক্ট পেজে সুরক্ষিত থাকবে)।`
            : `This will remove ${deleteTarget?.customer_name}'s review from your Seller Panel only. Genuine customer reviews remain visible on the public product page.`
        }
        confirmLabel={lang === 'bn' ? 'প্যানেল থেকে সরান' : 'Remove from Panel'}
        cancelLabel={t.products.cancel}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
