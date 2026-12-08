import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw, Store } from 'lucide-react';
import { formatStoreDisplayName, PublicStorefrontRoute } from '../lib/storeUrl';
import {
  fetchStoreProducts,
  fetchStoreReviews,
  formatSupabaseError,
  resolvePublicStore,
} from '../lib/supabase';
import {
  Language,
  OrderRecord,
  ProductRecord,
  ReviewRecord,
  StoreRecord,
} from '../types/vexiso';
import { LiveStorefront } from './LiveStorefront';

interface PublicStorefrontShellProps {
  route: PublicStorefrontRoute;
  lang: Language;
  onToggleLang: () => void;
}

export function PublicStorefrontShell({
  route,
  lang,
  onToggleLang,
}: PublicStorefrontShellProps) {
  const [store, setStore] = useState<StoreRecord | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [sessionOrders, setSessionOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const resolved = await resolvePublicStore({
        storeId: route.storeId,
        storeSlug: route.storeSlug,
      });

      setStore(resolved);
      if (!resolved) {
        setProducts([]);
        setReviews([]);
        return;
      }

      document.title = formatStoreDisplayName(resolved);

      const [prodsRes, revsRes] = await Promise.allSettled([
        fetchStoreProducts(resolved.id),
        fetchStoreReviews(resolved.id),
      ]);

      if (prodsRes.status === 'fulfilled') setProducts(prodsRes.value);
      if (revsRes.status === 'fulfilled') setReviews(revsRes.value);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [route.storeId, route.storeSlug, lang]);

  useEffect(() => {
    loadStorefront();
  }, [loadStorefront]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Store className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-500">
            {lang === 'bn' ? 'দোকান লোড হচ্ছে...' : 'Loading store...'}
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h1 className="font-display font-bold text-base text-slate-900">
                {lang === 'bn' ? 'দোকান লোড করা যায়নি' : 'Could not load store'}
              </h1>
              <p className="text-sm text-slate-600">{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadStorefront}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Store className="w-6 h-6" />
          </div>
          <h1 className="font-display text-lg font-bold text-slate-900">
            {lang === 'bn' ? 'দোকানটি পাওয়া যায়নি' : 'Store Not Found'}
          </h1>
          <p className="text-sm text-slate-500">
            {lang === 'bn'
              ? 'দয়া করে দোকানের লিংকটি আবার যাচাই করুন।'
              : 'Please check the store link or subdomain and try again.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <LiveStorefront
      store={store}
      products={products}
      orders={sessionOrders}
      reviews={reviews}
      lang={lang}
      onToggleLang={onToggleLang}
      showSellerBackBar={route.fromSeller}
      isPublicMode={true}
      onBackToAdmin={
        route.fromSeller
          ? () => {
              if (window.history.length > 1) {
                window.history.back();
              }
            }
          : undefined
      }
      onOrderPlaced={(order) =>
        setSessionOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]))
      }
      onOrderUpdated={(updated) =>
        setSessionOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
      }
      onReviewCreated={(review) =>
        setReviews((prev) => (prev.some((r) => r.id === review.id) ? prev : [review, ...prev]))
      }
    />
  );
}
