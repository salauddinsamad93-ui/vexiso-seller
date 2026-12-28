import React, { useState } from 'react';
import { AlertCircle, CheckSquare, Globe, LogOut, ShieldCheck, Store } from 'lucide-react';
import { COPY, serializeStoreCategories } from '../lib/i18n';
import { STOREFRONT_BASE_URL, sanitizeStoreSlug } from '../lib/storeUrl';
import { createSellerStore, formatSupabaseError } from '../lib/supabase';
import { Language, StoreRecord } from '../types/vexiso';
import { CategoryMultiSelect } from './CategoryMultiSelect';
import { VexisoTermsModal } from './VexisoTermsModal';

interface OnboardingWizardProps {
  userId: string;
  userEmail?: string;
  lang: Language;
  onToggleLang: () => void;
  onSignOut: () => void;
  onStoreCreated: (store: StoreRecord) => void;
}

export function OnboardingWizard({
  userId,
  userEmail,
  lang,
  onToggleLang,
  onSignOut,
  onStoreCreated,
}: OnboardingWizardProps) {
  const t = COPY[lang];
  const [storeName, setStoreName] = useState('');
  const [subdomainSlug, setSubdomainSlug] = useState('');
  const [subdomainManuallyEdited, setSubdomainManuallyEdited] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'Electronics & Gadgets',
  ]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sanitizeSubdomain = (val: string) => sanitizeStoreSlug(val).slice(0, 32);

  const handleStoreNameChange = (val: string) => {
    setStoreName(val);
    if (!subdomainManuallyEdited) {
      const autoSlug = sanitizeSubdomain(val);
      if (autoSlug) {
        setSubdomainSlug(autoSlug);
      } else if (val.trim().length > 0) {
        setSubdomainSlug(`shop-${userId.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase() || 'bd'}`);
      } else {
        setSubdomainSlug('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanSub = sanitizeSubdomain(subdomainSlug);
    if (!storeName.trim()) {
      setErrorMsg(lang === 'bn' ? 'দোকানের নাম লিখুন।' : 'Please enter your store name.');
      return;
    }
    if (cleanSub.length < 3) {
      setErrorMsg(
        lang === 'bn'
          ? 'সাবডোমেইন কমপক্ষে ৩ অক্ষরের হতে হবে।'
          : 'Subdomain must be at least 3 characters (letters, numbers, or hyphens).'
      );
      return;
    }
    if (selectedCategories.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'কমপক্ষে ১টি ব্যবসার ক্যাটাগরি নির্বাচন করুন।'
          : 'Please select at least 1 business category.'
      );
      return;
    }
    if (!termsAccepted) {
      setErrorMsg(t.onboarding.termsRequired);
      return;
    }

    setSubmitting(true);
    try {
      const fullSubdomain = `${cleanSub}.vexiso.com`;
      const created = await createSellerStore({
        userId,
        name: storeName.trim(),
        subdomain: fullSubdomain,
        category: serializeStoreCategories(selectedCategories),
        customCategories: selectedCategories,
        termsAccepted: true,
      });
      onStoreCreated(created);
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col dark:bg-slate-950">
      <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between dark:bg-slate-900 dark:border-slate-700">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-700 flex items-center justify-center">
            <Store className="w-4 h-4 text-white" />
          </div>
          <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">Vexiso</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 dark:bg-slate-900 dark:border-slate-700">
          <div className="space-y-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {userEmail ? `${userEmail} · ` : ''}
              {lang === 'bn' ? 'স্টার্টার প্ল্যান · ৭ দিন ফ্রি ট্রায়াল' : 'Starter Plan · 7-Day Free Trial'}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight dark:text-slate-100">
              {t.onboarding.title}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.onboarding.subtitle}</p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start gap-2.5 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="store-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.onboarding.storeName}
              </label>
              <input
                id="store-name"
                type="text"
                required
                value={storeName}
                onChange={(e) => handleStoreNameChange(e.target.value)}
                placeholder={t.onboarding.storeNamePlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 dark:border-slate-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="store-subdomain" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.onboarding.subdomain}
              </label>
              <div className="flex items-stretch border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-teal-600/20 focus-within:border-teal-600 dark:border-slate-700">
                <input
                  id="store-subdomain"
                  type="text"
                  required
                  value={subdomainSlug}
                  onChange={(e) => {
                    const nextVal = sanitizeSubdomain(e.target.value);
                    setSubdomainManuallyEdited(nextVal.length > 0);
                    setSubdomainSlug(nextVal);
                  }}
                  placeholder={t.onboarding.subdomainPlaceholder}
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm font-mono focus:outline-none"
                />
                <span className="px-3.5 bg-slate-50 border-l border-slate-200 flex items-center text-xs font-mono text-slate-500 whitespace-nowrap dark:bg-slate-950 dark:border-slate-700 dark:text-slate-400">
                  {t.onboarding.subdomainSuffix}
                </span>
              </div>
              {subdomainSlug && (
                <div className="text-xs text-slate-500 font-mono space-y-0.5 dark:text-slate-400">
                  <p>{subdomainSlug}.vexiso.com</p>
                  <p className="text-teal-700 dark:text-teal-400">
                    {STOREFRONT_BASE_URL}/?store={subdomainSlug}
                  </p>
                </div>
              )}
            </div>

            <CategoryMultiSelect
              id="onboarding-store-category"
              selected={selectedCategories}
              onChange={setSelectedCategories}
              lang={lang}
              label={t.onboarding.category}
              hint={
                lang === 'bn'
                  ? 'আপনার দোকানে যেসব ধরনের পণ্য বিক্রি করবেন তার সবগুলোই বাছাই করতে পারেন (কোনো সীমা নেই)।'
                  : 'Select as many categories as you plan to sell — no limit, and you can edit anytime.'
              }
            />

            {/* Mandatory Seller Responsibility Agreement */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 dark:border-slate-700 dark:bg-slate-950">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>
                  {lang === 'bn'
                    ? 'সেলার দায়বদ্ধতা চুক্তি (বাধ্যতামূলক)'
                    : 'Seller Quality & Delivery Responsibility (Mandatory)'}
                </span>
              </div>
              <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0 cursor-pointer dark:border-slate-600 dark:text-teal-400"
                />
                <span className="text-xs sm:text-sm text-slate-700 leading-relaxed dark:text-slate-300">
                  {t.onboarding.termsLabel}{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsModalOpen(true);
                    }}
                    className="font-semibold text-teal-700 hover:text-teal-900 underline cursor-pointer dark:text-teal-400"
                  >
                    {lang === 'bn'
                      ? '(শর্তাবলী ও নীতিমালা পড়ুন)'
                      : '(Read Vexiso Platform Terms)'}
                  </button>
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !termsAccepted || selectedCategories.length === 0}
              className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              <span>{submitting ? t.onboarding.creating : t.onboarding.createBtn}</span>
            </button>
          </form>
        </div>
      </main>

      <VexisoTermsModal
        open={termsModalOpen}
        lang={lang}
        onClose={() => setTermsModalOpen(false)}
        onAccept={() => {
          setTermsAccepted(true);
          setTermsModalOpen(false);
        }}
      />
    </div>
  );
}
