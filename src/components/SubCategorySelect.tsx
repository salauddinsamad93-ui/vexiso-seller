import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronDown, Search, X } from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import {
  getCategoryLabel,
  getSubCategoriesForMainCategories,
  parseStoreCategories,
} from '../lib/i18n';
import { Language } from '../types/vexiso';

interface SubCategorySelectProps {
  storeCategory: string;
  value: string;
  onChange: (value: string) => void;
  lang: Language;
  onManageStoreCategories?: () => void;
}

export function SubCategorySelect({
  storeCategory,
  value,
  onChange,
  lang,
  onManageStoreCategories,
}: SubCategorySelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { goBack } = useBackNav();

  useBackLayer(open, () => setOpen(false), { modalKey: 'sub-category-select' });

  const enabledMainCategories = useMemo(
    () => parseStoreCategories(storeCategory),
    [storeCategory]
  );

  const groupedSubs = useMemo(
    () => getSubCategoriesForMainCategories(enabledMainCategories),
    [enabledMainCategories]
  );

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groupedSubs;
    return groupedSubs
      .map((g) => ({
        ...g,
        subCategories: g.subCategories.filter(
          (s) =>
            s.en.toLowerCase().includes(q) ||
            s.bn.toLowerCase().includes(q) ||
            g.mainEn.toLowerCase().includes(q) ||
            g.mainBn.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.subCategories.length > 0);
  }, [groupedSubs, query]);

  const sheetTitle =
    lang === 'bn' ? 'সাব-ক্যাটাগরি বাছাই করুন' : 'Select Sub-Category';

  return (
    <div className="space-y-1.5 relative">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          {lang === 'bn' ? 'সাব-ক্যাটাগরি' : 'Sub-Category'}
        </label>
        {onManageStoreCategories && (
          <button
            type="button"
            onClick={onManageStoreCategories}
            className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 cursor-pointer dark:text-teal-400"
          >
            {lang === 'bn' ? '+ মেইন ক্যাটাগরি পরিবর্তন' : '+ Edit store categories'}
          </button>
        )}
      </div>

      {/* Bright-White Selector Trigger */}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`w-full min-h-[44px] px-3.5 py-2 text-left text-sm bg-white border rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer dark:bg-slate-900${
          open
            ? 'border-teal-600 ring-2 ring-teal-600/20'
            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
        }`}
      >
        <span className={value ? 'text-slate-900 truncate' : 'text-slate-400 truncate'}>
          {value
            ? getCategoryLabel(value, lang)
            : lang === 'bn'
              ? 'সাব-ক্যাটাগরি বাছাই করুন...'
              : 'Choose a sub-category...'}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform${
            open ? 'rotate-180 text-teal-700 dark:text-teal-400' : ''
          }`}
        />
      </button>

      {/* Bright-White Bottom-Sheet Selector Modal */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={sheetTitle}
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full sm:max-w-md max-h-[82vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col dark:bg-slate-900 dark:border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center bg-white sm:hidden shrink-0 dark:bg-slate-900">
                <span className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
              </div>

              <div className="px-4 py-3 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!goBack()) setOpen(false);
                    }}
                    aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h3 className="text-sm font-bold text-slate-900 truncate dark:text-slate-100">{sheetTitle}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer dark:hover:bg-slate-700 dark:text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 py-2.5 border-b border-slate-100 bg-white shrink-0 dark:border-slate-800 dark:bg-slate-900">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'সাব-ক্যাটাগরি খুঁজুন...' : 'Search sub-categories...'
                    }
                    className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto bg-white pb-safe dark:bg-slate-900">
                {filteredGroups.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    {lang === 'bn'
                      ? 'কোনো সাব-ক্যাটাগরি পাওয়া যায়নি'
                      : 'No matching sub-categories'}
                  </div>
                ) : (
                  filteredGroups.map((group) => (
                    <div key={group.mainCategory}>
                      <div className="px-4 py-2 bg-slate-50 border-y border-slate-100 text-[11px] font-bold text-slate-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-400">
                        {lang === 'bn' ? group.mainBn : group.mainEn}
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {group.subCategories.map((sub) => {
                          const isSelected = sub.value === value;
                          return (
                            <button
                              key={`${group.mainCategory}-${sub.value}`}
                              type="button"
                              onClick={() => {
                                onChange(sub.value);
                                setOpen(false);
                              }}
                              className={`w-full min-h-[50px] px-4 py-3 text-left text-sm flex items-center justify-between gap-3 cursor-pointer transition-colors${
                                isSelected
                                  ? 'bg-teal-50/45 text-slate-900 font-bold dark:text-slate-100'
                                  : 'bg-white text-slate-800 hover:bg-slate-50 font-medium dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{lang === 'bn' ? sub.bn : sub.en}</span>
                              <span
                                aria-hidden="true"
                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors${
                                  isSelected
                                    ? 'border-teal-600 bg-white dark:bg-slate-900'
                                    : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                                }`}
                              >
                                {isSelected && (
                                  <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
