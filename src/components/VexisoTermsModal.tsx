import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Lock,
  Scale,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { Language } from '../types/vexiso';

interface VexisoTermsModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onAccept?: () => void;
}

const TERMS_SECTIONS = [
  {
    icon: CheckCircle2,
    iconTint: 'bg-emerald-50 text-emerald-700',
    enTitle: '1. Authenticity & Product Quality Guarantee',
    bnTitle: '১. পণ্যের আসল মান ও সঠিক তথ্যের নিশ্চয়তা',
    enBody:
      'Sellers must list only genuine, accurately described products. Product photos, prices, specifications, warranties, and stock quantities must honestly reflect the physical item delivered to buyers. Misleading listings, bait-and-switch tactics, or shipping expired/defective goods as new are strictly prohibited.',
    bnBody:
      'সেলারদের অবশ্যই আসল এবং সঠিক তথ্যসহ পণ্য লিস্ট করতে হবে। পণ্যের ছবি, দাম, বিবরণ, ওয়ারেন্টি এবং স্টক সংখ্যা ক্রেতার কাছে পাঠানো আসল পণ্যের সাথে মিল থাকতে হবে। ভুয়া ছবি, প্রতারণামূলক বিজ্ঞাপন বা নষ্ট/মেয়াদোত্তীর্ণ পণ্য নতুন বলে পাঠানো সম্পূর্ণ নিষিদ্ধ।',
  },
  {
    icon: Ban,
    iconTint: 'bg-rose-50 text-rose-700',
    enTitle: '2. Strictly Prohibited & Illegal Items Policy',
    bnTitle: '২. নিষিদ্ধ, নকল ও অবৈধ পণ্য নীতিমালা',
    enBody:
      'Listing or selling counterfeit, pirated, stolen, or trademark-infringing goods is strictly forbidden. You may not sell illegal drugs, narcotics, weapons, explosives, hazardous materials, prescription-only pharmaceuticals without authorization, adult/explicit items, or any goods banned under Bangladesh law.',
    bnBody:
      'নকল, চোরাই, কপিরাইট-লঙ্ঘনকারী বা ব্র্যান্ড নকল পণ্য বিক্রি সম্পূর্ণ নিষিদ্ধ। মাদকদ্রব্য, অস্ত্র, বিস্ফোরক, ঝুঁকিপূর্ণ রাসায়নিক, অনুমোদনহীন প্রেসক্রিপশন ওষুধ, অশ্লীল সামগ্রী বা বাংলাদেশের আইনে নিষিদ্ধ কোনো পণ্য দোকানে যোগ করা যাবে না।',
  },
  {
    icon: Truck,
    iconTint: 'bg-amber-50 text-amber-700',
    enTitle: '3. Honest Pricing, Delivery & Order Fulfillment',
    bnTitle: '৩. স্বচ্ছ মূল্য, ডেলিভারি ও অর্ডার পালন',
    enBody:
      'Sellers must clearly state product prices, inside/outside Dhaka delivery charges, and valid promo discounts before checkout. Confirmed orders must be packed safely and dispatched promptly. Sellers may not manipulate or delete genuine customer product reviews or fabricate fake orders/reviews.',
    bnBody:
      'চেকআউটের আগেই পণ্যের দাম এবং ঢাকা ও ঢাকার বাইরের ডেলিভারি চার্জ স্পষ্টভাবে উল্লেখ করতে হবে। কনফার্মড অর্ডার সঠিকভাবে প্যাক করে দ্রুত ডেলিভারি দিতে হবে। ক্রেতাদের আসল রিভিউ পরিবর্তন বা মুছে ফেলা কিংবা ভুয়া রিভিউ তৈরি করা সম্পূর্ণ নিষিদ্ধ।',
  },
  {
    icon: Lock,
    iconTint: 'bg-indigo-50 text-indigo-700',
    enTitle: '4. Customer Data Privacy & Anti-Spam Protection',
    bnTitle: '৪. ক্রেতার ব্যক্তিগত তথ্যের গোপনীয়তা (Privacy Policy)',
    enBody:
      'Customer names, phone numbers, delivery addresses, emails, and transaction records collected through your storefront may ONLY be used to fulfill orders, arrange courier delivery, and provide customer support. Selling, leaking, publishing, or using buyer phone numbers for unsolicited spam or harassment is a serious violation.',
    bnBody:
      'দোকানের মাধ্যমে সংগৃহীত ক্রেতার নাম, ফোন নম্বর, ডেলিভারি ঠিকানা এবং অর্ডার তথ্য শুধুমাত্র অর্ডার ডেলিভারি ও কাস্টমার সাপোর্টের কাজে ব্যবহার করা যাবে। ক্রেতার তথ্য বিক্রি করা, ফাঁস করা বা অনাকাঙ্ক্ষিত স্প্যাম/হয়রানির কাজে ব্যবহার করা গুরুতর অপরাধ হিসেবে গণ্য হবে।',
  },
  {
    icon: Scale,
    iconTint: 'bg-slate-100 text-slate-700',
    enTitle: '5. Seller Legal & Financial Liability',
    bnTitle: '৫. সেলারের আইনি ও আর্থিক দায়বদ্ধতা',
    enBody:
      'Each seller operates as an independent merchant of record and bears sole legal, tax/VAT, warranty, refund, and consumer-rights responsibility for all products sold and orders fulfilled through their Vexiso store. Vexiso acts strictly as a software technology provider and reserves the right to suspend or terminate any store that violates these terms.',
    bnBody:
      'প্রতিটি সেলার স্বাধীন ব্যবসায়ী হিসেবে নিজ দোকানের সব পণ্য, ট্যাক্স/ভ্যাট, ওয়ারেন্টি, রিফান্ড ও ভোক্তা অধিকার সংক্রান্ত সম্পূর্ণ আইনি ও আর্থিক দায়ভার বহন করবেন। Vexiso কেবল সফটওয়্যার প্ল্যাটফর্ম প্রদানকারী হিসেবে কাজ করে এবং নীতিমালা ভঙ্গকারী যেকোনো দোকান স্থগিত বা বন্ধ করার অধিকার সংরক্ষণ করে।',
  },
];

export function VexisoTermsModal({
  open,
  lang,
  onClose,
  onAccept,
}: VexisoTermsModalProps) {
  const { stepBack } = useBackNav();
  useBackLayer(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'bn'
          ? 'Vexiso সেলার শর্তাবলী ও নীতিমালা'
          : 'Vexiso Seller Terms, Prohibited Items & Privacy Policy'
      }
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden dark:bg-slate-900 dark:border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0 dark:border-slate-700 dark:bg-slate-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (!stepBack()) onClose();
              }}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate dark:text-slate-100">
                {lang === 'bn'
                  ? 'Vexiso সেলার শর্তাবলী ও প্রাইভেসি পলিসি'
                  : 'Vexiso Seller Terms & Platform Policies'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate dark:text-slate-400">
                {lang === 'bn'
                  ? 'সেলার শর্তাবলী, নিষিদ্ধ পণ্য নীতি এবং ক্রেতার তথ্যের সুরক্ষা'
                  : 'Seller Terms & Conditions, Prohibited Items Policy & Privacy Policy'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close terms modal"
            className="w-9 h-9 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer dark:text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed dark:border-amber-900/70 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              {lang === 'bn'
                ? 'Vexiso প্ল্যাটফর্মে অনলাইন দোকান পরিচালনা করতে সকল সেলারকে নিচের নীতিমালা ও আইনি দায়বদ্ধতা মেনে চলতে হবে।'
                : 'By creating or operating a store on Vexiso, you legally agree to uphold these merchant standards, prohibited-item bans, and customer data privacy protections.'}
            </span>
          </div>

          <div className="space-y-3">
            {TERMS_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              return (
                <div
                  key={sec.enTitle}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${sec.iconTint}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? sec.bnTitle : sec.enTitle}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pl-9 dark:text-slate-400">
                    {lang === 'bn' ? sec.bnBody : sec.enBody}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0 dark:border-slate-700 dark:bg-slate-950">
          {onAccept ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
              <button
                type="button"
                onClick={onAccept}
                className="min-h-[40px] px-5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{lang === 'bn' ? 'আমি সম্মত হচ্ছি' : 'I Agree & Accept'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'বুঝেছি / বন্ধ করুন' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
