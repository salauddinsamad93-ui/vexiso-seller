import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronDown, Search, X } from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import { Language } from '../types/vexiso';

export interface WhiteSelectOption {
  value: string;
  label: string;
  description?: string;
  meta?: string;
  dotClass?: string;
  disabled?: boolean;
}

export interface WhiteSelectSheetProps {
  value: string;
  options: WhiteSelectOption[];
  onChange: (value: string) => void;
  title?: string;
  subtitle?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  buttonClassName?: string;
  lang?: Language;
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
}

export const WhiteSelectSheet: React.FC<WhiteSelectSheetProps> = ({
  value,
  options,
  onChange,
  title,
  subtitle,
  placeholder,
  searchPlaceholder,
  searchable,
  disabled = false,
  ariaLabel,
  className = '',
  buttonClassName = '',
  lang = 'en',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { goBack } = useBackNav();

  useBackLayer(open, () => setOpen(false), {
    modalKey: `white-select:${title || ariaLabel || 'sheet'}`,
  });

  const selectedOption = options.find((opt) => opt.value === value);
  const showSearch = searchable ?? options.length > 7;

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
    if (showSearch) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, showSearch]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)) ||
        (opt.meta && opt.meta.toLowerCase().includes(q)) ||
        opt.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const sheetTitle =
    title ||
    ariaLabel ||
    (lang === 'bn' ? 'একটি অপশন বাছাই করুন' : 'Select an option');

  const sheetModal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={sheetTitle}
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full sm:max-w-md max-h-[82vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile Drag Handle */}
              <div className="pt-2.5 pb-1 flex justify-center bg-white sm:hidden shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-200" />
              </div>

              {/* Bright-White Sheet Header */}
              <div className="px-4 py-3 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!goBack()) setOpen(false);
                    }}
                    aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{sheetTitle}</h3>
                    {subtitle && (
                      <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Optional Search Bar */}
              {showSearch && (
                <div className="px-4 py-2.5 border-b border-slate-100 bg-white shrink-0">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        searchPlaceholder ||
                        (lang === 'bn' ? 'খুঁজুন...' : 'Search options...')
                      }
                      className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600"
                    />
                  </div>
                </div>
              )}

              {/* Option Rows with Circular Radio Indicators (○ / ◉) */}
              <div
                role="listbox"
                aria-label={sheetTitle}
                className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white pb-safe"
              >
                {filteredOptions.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500">
                    {lang === 'bn' ? 'কোনো অপশন পাওয়া যায়নি' : 'No matching options'}
                  </div>
                ) : (
                  filteredOptions.map((option) => {
                    const isSelected = option.value === value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={option.disabled}
                        onClick={() => {
                          if (option.disabled) return;
                          onChange(option.value);
                          setOpen(false);
                        }}
                        className={`w-full min-h-[54px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                          option.disabled
                            ? 'bg-white text-slate-400 opacity-60 cursor-not-allowed'
                            : isSelected
                              ? 'bg-teal-50/45 text-slate-900 cursor-pointer'
                              : 'bg-white text-slate-800 hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex-1 flex items-start gap-2.5">
                          {option.dotClass && (
                            <span
                              className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${option.dotClass}`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm leading-snug truncate ${
                                isSelected ? 'font-bold text-slate-900' : 'font-medium text-slate-800'
                              }`}
                            >
                              {option.label}
                            </p>
                            {option.description && (
                              <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                                {option.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {option.meta && (
                            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                              {option.meta}
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                              isSelected
                                ? 'border-teal-600 bg-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && (
                              <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || sheetTitle}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-900 shadow-xs transition-all duration-150 ease-out hover:border-slate-300 hover:shadow-sm active:scale-[0.98] focus:border-teal-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selectedOption?.dotClass && (
            <span className={`h-2 w-2 shrink-0 rounded-full ${selectedOption.dotClass}`} />
          )}
          <span
            className={`truncate ${
              selectedOption ? 'text-slate-900' : 'text-slate-400'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder || value}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180 text-teal-700' : ''
          }`}
        />
      </button>

      {sheetModal}
    </div>
  );
};
