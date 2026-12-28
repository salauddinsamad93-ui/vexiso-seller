import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import type { SellerThemeMode } from '../lib/theme';
import type { Language } from '../types/vexiso';

interface AppearanceSelectorProps {
  mode: SellerThemeMode;
  onChange: (mode: SellerThemeMode) => void;
  lang: Language;
  primaryColor?: string;
  compact?: boolean;
}

const OPTIONS: Array<{
  value: SellerThemeMode;
  labelEn: string;
  labelBn: string;
  shortEn: string;
  shortBn: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    value: 'light',
    labelEn: 'Light',
    labelBn: 'লাইট',
    shortEn: 'Light',
    shortBn: 'লাইট',
    icon: Sun,
  },
  {
    value: 'dark',
    labelEn: 'Dark',
    labelBn: 'ডার্ক',
    shortEn: 'Dark',
    shortBn: 'ডার্ক',
    icon: Moon,
  },
  {
    value: 'system',
    labelEn: 'System Default',
    labelBn: 'সিস্টেম ডিফল্ট',
    shortEn: 'System',
    shortBn: 'সিস্টেম',
    icon: Monitor,
  },
];

export const AppearanceSelector: React.FC<AppearanceSelectorProps> = ({
  mode,
  onChange,
  lang,
  primaryColor = '#10B981',
  compact = false,
}) => {
  return (
    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80">
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.value;
        const label = compact
          ? lang === 'bn'
            ? opt.shortBn
            : opt.shortEn
          : lang === 'bn'
          ? opt.labelBn
          : opt.labelEn;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`flex items-center justify-center gap-1.5 min-w-0 rounded-lg font-semibold transition-all cursor-pointer ${
              compact ? 'px-1.5 py-1.5 text-[11px]' : 'px-2 py-2.5 text-xs'
            } ${
              active
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm ring-1 ring-slate-200/80 dark:ring-slate-600/80'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
            style={
              active
                ? {
                    boxShadow: `0 1px 2px rgba(15,23,42,0.08), inset 0 0 0 1px ${primaryColor}33`,
                  }
                : undefined
            }
          >
            <span
              className="shrink-0 flex items-center justify-center"
              style={active ? { color: primaryColor } : undefined}
            >
              <Icon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </span>
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
};
