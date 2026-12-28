import React from 'react';
import { WhiteSelectSheet } from './WhiteSelectSheet';

interface SearchableSelectProps {
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  searchPlaceholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function SearchableSelect({
  label,
  value,
  options,
  placeholder,
  searchPlaceholder,
  disabled = false,
  onChange,
}: SearchableSelectProps) {
  return (
    <div className="space-y-1">
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{label}</label>
      <WhiteSelectSheet
        value={value}
        options={options.map((opt) => ({ value: opt, label: opt }))}
        title={label}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder}
        searchable
        disabled={disabled}
        onChange={onChange}
        buttonClassName="min-h-[42px] px-3 py-2 text-sm font-normal rounded-lg"
      />
    </div>
  );
}
