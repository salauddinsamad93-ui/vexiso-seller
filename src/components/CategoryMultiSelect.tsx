import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronDown, Search, X } from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { BUSINESS_CATEGORIES, getCategoryLabel } from '../lib/i18n';
import { Language } from '../types/vexiso';

interface CategoryMultiSelectProps {
  selected: string[];
  onChange: (next: string[]) => void;
  lang: Language;
  label?: string;
  hint?: string;
  maxSelection?: number;
  id?: string;
}

export function CategoryMultiSelect({
  selected,
  onChange,
  lang,
  label,
  hint,
  maxSelection,
  id = 'business-categories',
}: CategoryMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { goBack } = useBackNav();

  useBackLayer(open, () => setOpen(false), { modalKey: 'category-multi-select' });

  const hasLimit = typeof maxSelection === 'number' && maxSelection > 0;
  const atLimit = hasLimit && selected.length >= maxSelection;
  const allSelected = selected.length === BUSINESS_CATEGORIES.length;

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    window.setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BUSINESS_CATEGORIES;
    return BUSINESS_CATEGORIES.filter(
      (cat) =>
        cat.en.toLowerCase().includes(q) ||
        cat.bn.toLowerCase().includes(q) ||
        cat.value.toLowerCase().includes(q)
    );
  }, [query]);

  const toggleCategory = (value: string) => {
    if (selected.includes(value)) {
      onChange(selected.filter((item) => item !== value));
    } else if (!hasLimit || selected.length < maxSelection) {
      onChange([...selected, value]);
    }
  };

  const removeCategory = (value: string) => {
    onChange(selected.filter((item) => item !== value));
  };

  const handleSelectAll = () => {
    if (allSelected) {
      onChange([]);
    } else {
      onChange(BUSINESS_CATEGORIES.map((c) => c.value));
    }
  };

  const sheetTitle =
    label || (lang === 'bn' ? 'ব্যবসার ক্যাটাগরি বাছাই করুন' : 'Select Business Categories');

  return (
    <div className="space-y-2 relative">
      {/* Header Row with Counter */}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          {label || (lang === 'bn' ? 'ব্যবসার ক্যাটাগরি' : 'Business Categories')}
        </label>
        <span
          className={`text-xs font-mono tabular-nums font-medium${
            selected.length === 0 ? 'text-amber-700' : 'text-teal-700 dark:text-teal-400'
          }`}
        >
          {hasLimit
            ? lang === 'bn'
              ? `নির্বাচিত: ${selected.length}/${maxSelection}`
              : `Selected: ${selected.length}/${maxSelection}`
            : lang === 'bn'
              ? `নির্বাচিত: ${selected.length}টি`
              : `Selected: ${selected.length}`}
        </span>
      </div>

      {hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}

      {/* Custom White Selector Trigger */}
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`w-full min-h-[46px] px-3.5 py-2.5 text-left text-sm bg-white border rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer dark:bg-slate-900${
          open
            ? 'border-teal-600 ring-2 ring-teal-600/20'
            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
        }`}
      >
        <span
          className={selected.length > 0 ? 'text-slate-900 truncate' : 'text-slate-400 truncate'}
        >
          {selected.length === 0
            ? lang === 'bn'
              ? 'এক বা একাধিক ক্যাটাগরি বেছে নিন...'
              : 'Choose one or more categories...'
            : allSelected
              ? lang === 'bn'
                ? `সব ${BUSINESS_CATEGORIES.length}টি ক্যাটাগরি নির্বাচিত`
                : `All ${BUSINESS_CATEGORIES.length} categories selected`
              : selected.map((v) => getCategoryLabel(v, lang)).join(', ')}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 dark:text-slate-400${
            open ? 'rotate-180 text-teal-700 dark:text-teal-400' : ''
          }`}
        />
      </button>

      {/* Removable Selected Items */}
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {selected.map((val) => (
            <span
              key={val}
              className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-md dark:bg-teal-950/40 dark:border-teal-800/70"
            >
              <span>{getCategoryLabel(val, lang)}</span>
              <button
                type="button"
                onClick={() => removeCategory(val)}
                aria-label={`Remove ${val}`}
                className="w-5 h-5 rounded flex items-center justify-center text-teal-700 hover:bg-teal-100 hover:text-teal-950 transition-colors cursor-pointer dark:text-teal-400"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Bright-White Rounded Bottom-Sheet Multi-Select Modal */}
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
                    ref={searchInputRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={lang === 'bn' ? 'ক্যাটাগরি খুঁজুন...' : 'Search categories...'}
                    className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div
                role="listbox"
                aria-multiselectable="true"
                className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900"
              >
                {filteredCategories.length === 0 ? (
                  <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'কোনো ক্যাটাগরি পাওয়া যায়নি' : 'No matching categories found'}
                  </div>
                ) : (
                  filteredCategories.map((cat) => {
                    const isChecked = selected.includes(cat.value);
                    const isDisabled = !isChecked && atLimit;

                    return (
                      <button
                        key={cat.value}
                        type="button"
                        role="option"
                        aria-selected={isChecked}
                        disabled={isDisabled}
                        onClick={() => toggleCategory(cat.value)}
                        className={`w-full min-h-[50px] px-4 py-3 text-left text-sm flex items-center justify-between gap-3 transition-colors${
                          isChecked
                            ? 'bg-teal-50/45 text-slate-900 font-semibold cursor-pointer dark:text-slate-100'
                            : isDisabled
                              ? 'bg-white text-slate-400 opacity-50 cursor-not-allowed dark:bg-slate-900'
                              : 'bg-white text-slate-800 hover:bg-slate-50 cursor-pointer dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex-1 leading-snug">
                          {lang === 'bn' ? cat.bn : cat.en}
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors${
                            isChecked
                              ? 'bg-teal-600 border-teal-600 text-white'
                              : 'bg-white border-slate-300 dark:bg-slate-900 dark:border-slate-600'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-3 border-t border-slate-100 bg-white flex items-center justify-between gap-2 pb-safe shrink-0 dark:border-slate-800 dark:bg-slate-900">
                {!hasLimit ? (
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer dark:text-teal-400"
                  >
                    {allSelected
                      ? lang === 'bn'
                        ? 'সব বাদ দিন'
                        : 'Clear all'
                      : lang === 'bn'
                        ? 'সবগুলো নির্বাচন করুন'
                        : 'Select all'}
                  </button>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? `সর্বোচ্চ ${maxSelection}টি নির্বাচন করা যাবে`
                      : `Up to ${maxSelection} categories`}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
