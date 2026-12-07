import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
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
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const hasLimit = typeof maxSelection === 'number' && maxSelection > 0;
  const atLimit = hasLimit && selected.length >= maxSelection;
  const allSelected = selected.length === BUSINESS_CATEGORIES.length;

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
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

  return (
    <div ref={containerRef} className="space-y-2 relative">
      {/* Header Row with Counter */}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label || (lang === 'bn' ? 'ব্যবসার ক্যাটাগরি' : 'Business Categories')}
        </label>
        <span
          className={`text-xs font-mono tabular-nums font-medium ${
            selected.length === 0 ? 'text-amber-700' : 'text-teal-700'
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

      {hint && <p className="text-xs text-slate-500">{hint}</p>}

      {/* Custom White Selector Trigger */}
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full min-h-[46px] px-3.5 py-2.5 text-left text-sm bg-white border rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer ${
          open
            ? 'border-teal-600 ring-2 ring-teal-600/20'
            : 'border-slate-200 hover:border-slate-300'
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
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-teal-700' : ''
          }`}
        />
      </button>

      {/* Removable Selected Items */}
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {selected.map((val) => (
            <span
              key={val}
              className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-md"
            >
              <span>{getCategoryLabel(val, lang)}</span>
              <button
                type="button"
                onClick={() => removeCategory(val)}
                aria-label={`Remove ${val}`}
                className="w-5 h-5 rounded flex items-center justify-center text-teal-700 hover:bg-teal-100 hover:text-teal-950 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Custom White Searchable Popover Dropdown */}
      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
        >
          {/* Sticky Search Input */}
          <div className="p-2.5 border-b border-slate-100 bg-white">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'bn' ? 'ক্যাটাগরি খুঁজুন...' : 'Search categories...'}
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600"
              />
            </div>
          </div>

          {/* Options List */}
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 bg-white">
            {filteredCategories.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-slate-500">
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
                    className={`w-full min-h-[44px] px-3.5 py-2.5 text-left text-sm flex items-center gap-3 transition-colors ${
                      isChecked
                        ? 'bg-teal-50/70 text-teal-950 font-medium cursor-pointer'
                        : isDisabled
                          ? 'bg-white text-slate-400 opacity-50 cursor-not-allowed'
                          : 'bg-white text-slate-800 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className="flex-1 leading-snug">
                      {lang === 'bn' ? cat.bn : cat.en}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Popover Footer with Select All / Clear & Done */}
          <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
            {!hasLimit ? (
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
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
              <span className="text-xs text-slate-500">
                {lang === 'bn'
                  ? `সর্বোচ্চ ${maxSelection}টি নির্বাচন করা যাবে`
                  : `Up to ${maxSelection} categories`}
              </span>
            )}

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[34px] px-3.5 py-1 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
