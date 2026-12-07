import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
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
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const enabledMainCategories = useMemo(
    () => parseStoreCategories(storeCategory),
    [storeCategory]
  );

  const groupedSubs = useMemo(
    () => getSubCategoriesForMainCategories(enabledMainCategories),
    [enabledMainCategories]
  );

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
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

  return (
    <div ref={wrapRef} className="space-y-1.5 relative">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-medium text-slate-700">
          {lang === 'bn' ? 'সাব-ক্যাটাগরি' : 'Sub-Category'}
        </label>
        {onManageStoreCategories && (
          <button
            type="button"
            onClick={onManageStoreCategories}
            className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            {lang === 'bn' ? '+ মেইন ক্যাটাগরি পরিবর্তন' : '+ Edit store categories'}
          </button>
        )}
      </div>

      {/* Custom White Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full min-h-[44px] px-3.5 py-2 text-left text-sm bg-white border rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          open
            ? 'border-teal-600 ring-2 ring-teal-600/20'
            : 'border-slate-200 hover:border-slate-300'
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
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180 text-teal-700' : ''
          }`}
        />
      </button>

      {/* Grouped Searchable Popover */}
      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'সাব-ক্যাটাগরি খুঁজুন...' : 'Search sub-categories...'
                }
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-teal-600"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto bg-white">
            {filteredGroups.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                {lang === 'bn' ? 'কোনো সাব-ক্যাটাগরি পাওয়া যায়নি' : 'No matching sub-categories'}
              </div>
            ) : (
              filteredGroups.map((group) => (
                <div key={group.mainCategory}>
                  <div className="px-3.5 py-1.5 bg-slate-50 border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                    {lang === 'bn' ? group.mainBn : group.mainEn}
                  </div>
                  <div className="divide-y divide-slate-50">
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
                          className={`w-full min-h-[40px] px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-teal-50 text-teal-900 font-semibold'
                              : 'bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">{lang === 'bn' ? sub.bn : sub.en}</span>
                          {isSelected && <Check className="w-4 h-4 text-teal-700 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
