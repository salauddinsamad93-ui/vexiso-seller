import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav } from '../lib/backNavigation';
import {
  Language,
  ProductVariantLevel2Option,
  ProductVariantLevel3Option,
  ProductVariantOption,
  ProductVariantsTree,
} from '../types/vexiso';
import { ResilientProductImage } from './ResilientProductImage';

export interface ProductVariantLevel3Draft {
  id: string;
  name: string;
  price: string;
  stock: string;
  image: string | null;
}

export interface ProductVariantLevel2Draft {
  id: string;
  name: string;
  price: string;
  stock: string;
  image: string | null;
  sub_group_name: string;
  sub_options: ProductVariantLevel3Draft[];
}

export interface ProductVariantLevel1Draft {
  id: string;
  name: string;
  image: string | null;
  price: string;
  stock: string;
  has_sub_variants: boolean;
  sub_group_name: string;
  sub_options: ProductVariantLevel2Draft[];
}

export interface ProductVariantsTreeDraft {
  group_name: string;
  options: ProductVariantLevel1Draft[];
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createEmptyVariantsDraft(): ProductVariantsTreeDraft {
  return {
    group_name: '',
    options: [],
  };
}

export function treeToDraft(tree?: ProductVariantsTree | null): ProductVariantsTreeDraft {
  if (!tree) return createEmptyVariantsDraft();
  return {
    group_name: tree.group_name || '',
    options: (tree.options || []).map((opt) => {
      const l2List = opt.sub_options || [];
      return {
        id: opt.id || makeUid('v1'),
        name: opt.name || '',
        image: opt.image || null,
        price: opt.price != null ? String(opt.price) : '',
        stock: opt.stock != null ? String(opt.stock) : '',
        has_sub_variants: Boolean(
          (opt.sub_group_name && opt.sub_group_name.trim()) || l2List.length > 0
        ),
        sub_group_name: opt.sub_group_name || '',
        sub_options: l2List.map((l2) => ({
          id: l2.id || makeUid('v2'),
          name: l2.name || '',
          price: l2.price != null ? String(l2.price) : '',
          stock: l2.stock != null ? String(l2.stock) : '',
          image: l2.image || null,
          sub_group_name: l2.sub_group_name || '',
          sub_options: (l2.sub_options || []).map((l3) => ({
            id: l3.id || makeUid('v3'),
            name: l3.name || '',
            price: l3.price != null ? String(l3.price) : '',
            stock: l3.stock != null ? String(l3.stock) : '',
            image: l3.image || null,
          })),
        })),
      };
    }),
  };
}

function toOptionalPrice(raw: string): number | null {
  const clean = raw.trim();
  if (!clean) return null;
  const num = Number(clean);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function toOptionalStock(raw: string): number | null {
  const clean = raw.trim();
  if (!clean) return null;
  const num = Math.floor(Number(clean));
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function draftToTree(
  draft: ProductVariantsTreeDraft,
  allowedImages: string[]
): ProductVariantsTree | null {
  const allowedSet = new Set(allowedImages);
  const sanitizeImg = (img: string | null) => (img && allowedSet.has(img) ? img : null);

  const cleanOptions: ProductVariantOption[] = draft.options
    .filter((o) => o.name.trim().length > 0)
    .map((o): ProductVariantOption => {
      const cleanL2: ProductVariantLevel2Option[] = o.has_sub_variants
        ? o.sub_options
            .filter((s) => s.name.trim().length > 0)
            .map((s): ProductVariantLevel2Option => {
              const cleanL3: ProductVariantLevel3Option[] = s.sub_options
                .filter((l3) => l3.name.trim().length > 0)
                .map((l3) => ({
                  id: l3.id,
                  name: l3.name.trim(),
                  price: toOptionalPrice(l3.price),
                  stock: toOptionalStock(l3.stock),
                  image: sanitizeImg(l3.image),
                }));

              return {
                id: s.id,
                name: s.name.trim(),
                price: toOptionalPrice(s.price),
                stock: toOptionalStock(s.stock),
                image: sanitizeImg(s.image),
                sub_group_name: s.sub_group_name.trim() || null,
                sub_options: cleanL3,
              };
            })
        : [];

      return {
        id: o.id,
        name: o.name.trim(),
        image: sanitizeImg(o.image),
        price: toOptionalPrice(o.price),
        stock: toOptionalStock(o.stock),
        sub_group_name: o.has_sub_variants ? o.sub_group_name.trim() || null : null,
        sub_options: cleanL2,
      };
    });

  if (cleanOptions.length === 0) return null;

  return {
    group_name: draft.group_name.trim() || 'Variant',
    options: cleanOptions,
  };
}

interface LinkedPhotoPickerProps {
  productImages: string[];
  selectedImage: string | null;
  onSelect: (url: string | null) => void;
  onOpenSheet?: () => void;
  lang: Language;
  compact?: boolean;
}

function LinkedPhotoPicker({
  productImages,
  selectedImage,
  onSelect,
  onOpenSheet,
  lang,
  compact = false,
}: LinkedPhotoPickerProps) {
  const thumbSize = compact ? 'w-9 h-9' : 'w-10 h-10';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-medium text-slate-500 flex items-center gap-1 dark:text-slate-400">
          <ImageIcon className="w-3 h-3 text-slate-400 shrink-0" />
          <span>{lang === 'bn' ? 'ছবি (ঐচ্ছিক)' : 'Photo (Optional)'}</span>
        </label>
        <div className="flex items-center gap-2.5">
          {productImages.length > 0 && onOpenSheet && (
            <button
              type="button"
              onClick={onOpenSheet}
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 cursor-pointer dark:text-teal-400"
            >
              {lang === 'bn' ? 'ছবি বাছাই' : 'Pick Photo'}
            </button>
          )}
          {selectedImage && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="text-[11px] font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              {lang === 'bn' ? 'মুছুন' : 'Clear'}
            </button>
          )}
        </div>
      </div>

      {productImages.length === 0 ? (
        <p className="text-[11px] text-slate-400">
          {lang === 'bn'
            ? 'ছবি লিংক করতে উপরে পণ্যের ছবি আপলোড করুন'
            : 'Upload product photos above to select one here'}
        </p>
      ) : (
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {productImages.map((imgUrl, idx) => {
            const isSelected = selectedImage === imgUrl;
            return (
              <button
                key={`${idx}-${imgUrl.slice(-14)}`}
                type="button"
                onClick={() => onSelect(isSelected ? null : imgUrl)}
                title={
                  isSelected
                    ? lang === 'bn'
                      ? 'ছবি সরান'
                      : 'Remove photo'
                    : lang === 'bn'
                      ? `ছবি ${idx + 1} বাছাই করুন`
                      : `Select photo ${idx + 1}`
                }
                className={`relative ${thumbSize}rounded-lg border overflow-hidden shrink-0 bg-slate-100 transition-all cursor-pointer dark:bg-slate-800${
                  isSelected
                    ? 'border-teal-600 ring-2 ring-teal-600/30'
                    : 'border-slate-200 hover:border-slate-400 opacity-85 hover:opacity-100 dark:border-slate-700'
                }`}
              >
                <ResilientProductImage
                  src={imgUrl}
                  alt={`Product option ${idx + 1}`}
                  iconClassName="w-3.5 h-3.5 text-slate-400"
                />
                {isSelected && (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center shadow-xs">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ProductVariantsBuilderProps {
  value: ProductVariantsTreeDraft;
  productImages: string[];
  lang: Language;
  resetKey?: string | number;
  onChange: (next: ProductVariantsTreeDraft) => void;
}

export function ProductVariantsBuilder({
  value,
  productImages,
  lang,
  resetKey,
  onChange,
}: ProductVariantsBuilderProps) {
  // Start Variants section & nested cards collapsed on open so Back navigation steps cleanly
  const [sectionExpanded, setSectionExpanded] = useState(false);
  const [expandedL1, setExpandedL1] = useState<Set<string>>(() => new Set());
  const [expandedL2, setExpandedL2] = useState<Set<string>>(() => new Set());
  const [expandedL3, setExpandedL3] = useState<Set<string>>(() => new Set());
  const [photoPickerTarget, setPhotoPickerTarget] = useState<{
    level: 1 | 2 | 3;
    l1Id: string;
    l2Id?: string;
    l3Id?: string;
    title: string;
  } | null>(null);

  const { goBack } = useBackNav();

  useBackLayer(sectionExpanded, () => {
    setPhotoPickerTarget(null);
    setSectionExpanded(false);
  }, { modalKey: 'product-variants' });

  useBackLayer(Boolean(photoPickerTarget), () => setPhotoPickerTarget(null), {
    productPickerOpen: true,
    modalKey: 'variant-photo-picker',
  });

  useEffect(() => {
    setSectionExpanded(false);
    setPhotoPickerTarget(null);
    setExpandedL1(new Set());
    setExpandedL2(new Set());
    setExpandedL3(new Set());
  }, [resetKey]);

  const toggleSetId = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const expandAll = () => {
    setSectionExpanded(true);
    const l1 = new Set<string>();
    const l2 = new Set<string>();
    const l3 = new Set<string>();
    for (const opt of value.options) {
      l1.add(opt.id);
      for (const sub of opt.sub_options) {
        l2.add(sub.id);
        for (const l3Item of sub.sub_options) {
          l3.add(l3Item.id);
        }
      }
    }
    setExpandedL1(l1);
    setExpandedL2(l2);
    setExpandedL3(l3);
  };

  const collapseAll = () => {
    setExpandedL1(new Set());
    setExpandedL2(new Set());
    setExpandedL3(new Set());
  };

  const addLevel1Option = () => {
    const newId = makeUid('v1');
    onChange({
      ...value,
      options: [
        ...value.options,
        {
          id: newId,
          name: '',
          image: null,
          price: '',
          stock: '',
          has_sub_variants: false,
          sub_group_name: '',
          sub_options: [],
        },
      ],
    });
    setSectionExpanded(true);
    setExpandedL1((prev) => {
      const next = new Set(prev);
      next.add(newId);
      return next;
    });
  };

  const updateLevel1 = (
    optId: string,
    updater: (prev: ProductVariantLevel1Draft) => ProductVariantLevel1Draft
  ) => {
    onChange({
      ...value,
      options: value.options.map((opt) => (opt.id === optId ? updater(opt) : opt)),
    });
  };

  const removeLevel1 = (optId: string) => {
    onChange({
      ...value,
      options: value.options.filter((opt) => opt.id !== optId),
    });
    setExpandedL1((prev) => {
      if (!prev.has(optId)) return prev;
      const next = new Set(prev);
      next.delete(optId);
      return next;
    });
  };

  const enableSubVariants = (optId: string) => {
    const existingOpt = value.options.find((o) => o.id === optId);
    const createdL2Id =
      existingOpt && existingOpt.sub_options.length === 0 ? makeUid('v2') : null;

    updateLevel1(optId, (opt) => ({
      ...opt,
      has_sub_variants: true,
      sub_options:
        opt.sub_options.length > 0
          ? opt.sub_options
          : [
              {
                id: createdL2Id || makeUid('v2'),
                name: '',
                price: '',
                stock: '',
                image: null,
                sub_group_name: '',
                sub_options: [],
              },
            ],
    }));

    setExpandedL1((prev) => {
      const next = new Set(prev);
      next.add(optId);
      return next;
    });
    if (createdL2Id) {
      setExpandedL2((prev) => {
        const next = new Set(prev);
        next.add(createdL2Id);
        return next;
      });
    }
  };

  const disableSubVariants = (optId: string) => {
    updateLevel1(optId, (opt) => ({
      ...opt,
      has_sub_variants: false,
      sub_group_name: '',
      sub_options: [],
    }));
  };

  const addLevel2Option = (optId: string) => {
    const newL2Id = makeUid('v2');
    updateLevel1(optId, (opt) => ({
      ...opt,
      has_sub_variants: true,
      sub_options: [
        ...opt.sub_options,
        {
          id: newL2Id,
          name: '',
          price: '',
          stock: '',
          image: null,
          sub_group_name: '',
          sub_options: [],
        },
      ],
    }));
    setExpandedL1((prev) => {
      const next = new Set(prev);
      next.add(optId);
      return next;
    });
    setExpandedL2((prev) => {
      const next = new Set(prev);
      next.add(newL2Id);
      return next;
    });
  };

  const updateLevel2 = (
    optId: string,
    l2Id: string,
    updater: (prev: ProductVariantLevel2Draft) => ProductVariantLevel2Draft
  ) => {
    updateLevel1(optId, (opt) => ({
      ...opt,
      sub_options: opt.sub_options.map((sub) => (sub.id === l2Id ? updater(sub) : sub)),
    }));
  };

  const removeLevel2 = (optId: string, l2Id: string) => {
    updateLevel1(optId, (opt) => {
      const remaining = opt.sub_options.filter((sub) => sub.id !== l2Id);
      return {
        ...opt,
        sub_options: remaining,
        has_sub_variants: remaining.length > 0 || Boolean(opt.sub_group_name.trim()),
      };
    });
    setExpandedL2((prev) => {
      if (!prev.has(l2Id)) return prev;
      const next = new Set(prev);
      next.delete(l2Id);
      return next;
    });
  };

  const addLevel3Option = (optId: string, l2Id: string) => {
    const newL3Id = makeUid('v3');
    updateLevel2(optId, l2Id, (l2) => ({
      ...l2,
      sub_options: [
        ...l2.sub_options,
        {
          id: newL3Id,
          name: '',
          price: '',
          stock: '',
          image: null,
        },
      ],
    }));
    setExpandedL1((prev) => {
      const next = new Set(prev);
      next.add(optId);
      return next;
    });
    setExpandedL2((prev) => {
      const next = new Set(prev);
      next.add(l2Id);
      return next;
    });
    setExpandedL3((prev) => {
      const next = new Set(prev);
      next.add(newL3Id);
      return next;
    });
  };

  const updateLevel3 = (
    optId: string,
    l2Id: string,
    l3Id: string,
    updater: (prev: ProductVariantLevel3Draft) => ProductVariantLevel3Draft
  ) => {
    updateLevel2(optId, l2Id, (l2) => ({
      ...l2,
      sub_options: l2.sub_options.map((l3) => (l3.id === l3Id ? updater(l3) : l3)),
    }));
  };

  const removeLevel3 = (optId: string, l2Id: string, l3Id: string) => {
    updateLevel2(optId, l2Id, (l2) => ({
      ...l2,
      sub_options: l2.sub_options.filter((l3) => l3.id !== l3Id),
    }));
    setExpandedL3((prev) => {
      if (!prev.has(l3Id)) return prev;
      const next = new Set(prev);
      next.delete(l3Id);
      return next;
    });
  };

  const anyExpanded = expandedL1.size > 0 || expandedL2.size > 0 || expandedL3.size > 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-700 dark:bg-slate-900">
      {/* Main Variants Section Header (Collapsible Accordion + Expand All / Collapse All) */}
      <div className="px-3 py-2.5 bg-slate-50/90 flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setSectionExpanded((s) => !s)}
          aria-expanded={sectionExpanded}
          className="flex items-center gap-1.5 min-w-0 text-left hover:text-teal-800 cursor-pointer"
        >
          {sectionExpanded ? (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 dark:text-slate-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0 dark:text-slate-400" />
          )}
          <Layers className="w-4 h-4 text-teal-700 shrink-0 dark:text-teal-400" />
          <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate dark:text-slate-100">
            {lang === 'bn'
              ? 'প্রোডাক্ট ভেরিয়েন্ট ও সাব-ভেরিয়েন্ট'
              : 'Product Variants & Sub-Variants'}
          </span>
          {value.options.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0 dark:text-slate-400">
              · {value.options.length}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {value.options.length > 0 && (
            <>
              <button
                type="button"
                onClick={expandAll}
                className="min-h-[30px] px-2 py-1 rounded-md text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-700 dark:border-slate-700"
              >
                {lang === 'bn' ? 'সব খুলুন' : 'Expand All'}
              </button>
              <button
                type="button"
                onClick={collapseAll}
                disabled={!anyExpanded}
                className="min-h-[30px] px-2 py-1 rounded-md text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-100 disabled:opacity-45 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap dark:text-slate-300 dark:bg-slate-900 dark:hover:bg-slate-700 dark:border-slate-700"
              >
                {lang === 'bn' ? 'সব বন্ধ করুন' : 'Collapse All'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={addLevel1Option}
            className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ভেরিয়েন্ট যোগ' : 'Add Option'}</span>
          </button>
        </div>
      </div>

      {sectionExpanded && (
        <div className="p-3 space-y-3 border-t border-slate-200 dark:border-slate-700">
          {/* Level 1 Group Name Input */}
          <div className="space-y-1">
            <label
              htmlFor="prod-v1-group"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              {lang === 'bn'
                ? 'মূল ভেরিয়েন্ট গ্রুপের নাম (যেমন: কালার, সাইজ, ফ্লেভার)'
                : 'Variant Group Name (e.g., Color, Size, Flavor)'}
            </label>
            <input
              id="prod-v1-group"
              type="text"
              value={value.group_name}
              onChange={(e) => onChange({ ...value, group_name: e.target.value })}
              placeholder={
                lang === 'bn' ? 'যেমন: কালার অথবা ফ্লেভার' : 'e.g., Color, Size, Flavor'
              }
              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
            />
          </div>

          {value.options.length === 0 ? (
            <div className="p-3.5 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-center dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'এখনো কোনো ভেরিয়েন্ট যোগ করা হয়নি। কালার, সাইজ বা ফ্লেভার অনুযায়ী আলাদা দাম, স্টক ও ছবি দিতে "ভেরিয়েন্ট যোগ" বাটনে চাপুন।'
                  : 'No variants added yet. Click "Add Option" to set custom photos, prices, stock, or nested sub-variants.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {value.options.map((opt, idx) => {
                const isL1Open = expandedL1.has(opt.id);
                const l1Title =
                  opt.name.trim() ||
                  (lang === 'bn' ? `অপশন #${idx + 1}` : `Option #${idx + 1}`);
                const subCount = opt.has_sub_variants ? opt.sub_options.length : 0;

                return (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-slate-200 border-l-4 border-l-teal-500 bg-white overflow-hidden dark:border-slate-700 dark:bg-slate-900"
                  >
                    {/* Level 1 Clickable Compact Header Bar */}
                    <div className="bg-teal-50/70 hover:bg-teal-50 px-2.5 py-2 flex items-center justify-between gap-2 transition-colors">
                      <button
                        type="button"
                        onClick={() => toggleSetId(setExpandedL1, opt.id)}
                        aria-expanded={isL1Open}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        {isL1Open ? (
                          <ChevronDown className="w-4 h-4 text-teal-700 shrink-0 dark:text-teal-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-teal-700 shrink-0 dark:text-teal-400" />
                        )}

                        {opt.image && (
                          <span className="w-6 h-6 rounded border border-teal-200 overflow-hidden shrink-0 bg-white dark:border-teal-800/70 dark:bg-slate-900">
                            <ResilientProductImage
                              src={opt.image}
                              alt={l1Title}
                              iconClassName="w-3 h-3 text-slate-400"
                            />
                          </span>
                        )}

                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-teal-600 text-white shrink-0">
                          L1
                        </span>

                        <span className="text-xs text-slate-800 truncate dark:text-slate-200">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{l1Title}</span>
                          {opt.price.trim() && (
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              {' '}
                              · ৳{opt.price.trim()}
                            </span>
                          )}
                          {opt.stock.trim() && (
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              {' '}
                              · {lang === 'bn' ? 'স্টক' : 'Stock'}: {opt.stock.trim()}
                            </span>
                          )}
                          {subCount > 0 && (
                            <span className="text-teal-800 font-medium dark:text-teal-300">
                              {' '}
                              ·{' '}
                              {lang === 'bn'
                                ? `${subCount}টি সাব-ভেরিয়েন্ট`
                                : `${subCount} ${subCount === 1 ? 'sub-variant' : 'sub-variants'}`}
                            </span>
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeLevel1(opt.id);
                        }}
                        aria-label={lang === 'bn' ? 'অপশন মুছুন' : 'Remove option'}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Level 1 Expanded Body */}
                    {isL1Open && (
                      <div className="p-3 space-y-3 border-t border-teal-100 bg-white dark:bg-slate-900">
                        {/* Option Name */}
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {lang === 'bn' ? 'অপশনের নাম' : 'Option Name'}
                          </label>
                          <input
                            type="text"
                            value={opt.name}
                            onChange={(e) =>
                              updateLevel1(opt.id, (prev) => ({ ...prev, name: e.target.value }))
                            }
                            placeholder={lang === 'bn' ? 'যেমন: নীল / Blue' : 'e.g., Blue'}
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                          />
                        </div>

                        {/* Price & Stock 2-Column Grid */}
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {lang === 'bn' ? 'দাম (৳)' : 'Price (৳)'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={opt.price}
                              onChange={(e) =>
                                updateLevel1(opt.id, (prev) => ({ ...prev, price: e.target.value }))
                              }
                              placeholder={lang === 'bn' ? 'মূল দাম' : 'Base price'}
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {lang === 'bn' ? 'স্টক' : 'Stock'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={opt.stock}
                              onChange={(e) =>
                                updateLevel1(opt.id, (prev) => ({ ...prev, stock: e.target.value }))
                              }
                              placeholder={lang === 'bn' ? 'মূল স্টক' : 'Base stock'}
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 dark:bg-slate-900 dark:border-slate-700"
                            />
                          </div>
                        </div>

                        {/* Photo Strip */}
                        <LinkedPhotoPicker
                          productImages={productImages}
                          selectedImage={opt.image}
                          onSelect={(url) =>
                            updateLevel1(opt.id, (prev) => ({ ...prev, image: url }))
                          }
                          onOpenSheet={() =>
                            setPhotoPickerTarget({
                              level: 1,
                              l1Id: opt.id,
                              title: l1Title,
                            })
                          }
                          lang={lang}
                        />

                        {/* Level 2 Sub-Variants Container */}
                        <div className="pt-2.5 border-t border-slate-100 space-y-2.5 dark:border-slate-800">
                          {!opt.has_sub_variants ? (
                            <button
                              type="button"
                              onClick={() => enableSubVariants(opt.id)}
                              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg bg-blue-50/70 hover:bg-blue-100/70 text-blue-800 border border-blue-200 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 text-blue-600" />
                              <span>
                                {lang === 'bn' ? 'সাব-ভেরিয়েন্ট যোগ করুন' : 'Add Sub-Variants'}
                              </span>
                            </button>
                          ) : (
                            <div className="pl-2 sm:pl-3 space-y-2.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-[11px] font-bold text-blue-800">
                                  {lang === 'bn'
                                    ? `"${opt.name.trim() || `#${idx + 1}`}" এর সাব-ভেরিয়েন্ট`
                                    : `Sub-Variants for "${opt.name.trim() || `Option #${idx + 1}`}"`}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => addLevel2Option(opt.id)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{lang === 'bn' ? 'নতুন অপশন' : 'Add Option'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => disableSubVariants(opt.id)}
                                    className="text-[11px] font-medium text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'সব বাদ দিন' : 'Remove All'}
                                  </button>
                                </div>
                              </div>

                              {/* Level 2 Group Name Input with Explicit Label */}
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  {lang === 'bn'
                                    ? 'সাব-ভেরিয়েন্টের নাম (যেমন: সাইজ)'
                                    : 'Sub-Variant Group Name (e.g., Size)'}
                                </label>
                                <input
                                  type="text"
                                  value={opt.sub_group_name}
                                  onChange={(e) =>
                                    updateLevel1(opt.id, (prev) => ({
                                      ...prev,
                                      sub_group_name: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    lang === 'bn'
                                      ? 'যেমন: সাইজ, র‍্যাম, ওজন'
                                      : 'e.g., Size, RAM, Pack'
                                  }
                                  className="w-full min-h-[36px] px-3 py-1 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 dark:bg-slate-900 dark:border-slate-700"
                                />
                              </div>

                              {/* Level 2 Accordion Cards */}
                              <div className="space-y-2">
                                {opt.sub_options.map((l2, l2Idx) => {
                                  const isL2Open = expandedL2.has(l2.id);
                                  const l2Title =
                                    l2.name.trim() ||
                                    (lang === 'bn'
                                      ? `অপশন #${l2Idx + 1}`
                                      : `Option #${l2Idx + 1}`);
                                  const l3Count = l2.sub_options.length;

                                  return (
                                    <div
                                      key={l2.id}
                                      className="rounded-lg border border-slate-200 border-l-4 border-l-blue-400 bg-white overflow-hidden dark:border-slate-700 dark:bg-slate-900"
                                    >
                                      {/* Level 2 Clickable Compact Header Bar */}
                                      <div className="bg-blue-50/70 hover:bg-blue-50 px-2.5 py-2 flex items-center justify-between gap-2 transition-colors">
                                        <button
                                          type="button"
                                          onClick={() => toggleSetId(setExpandedL2, l2.id)}
                                          aria-expanded={isL2Open}
                                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                        >
                                          {isL2Open ? (
                                            <ChevronDown className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                                          ) : (
                                            <ChevronRight className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                                          )}

                                          {l2.image && (
                                            <span className="w-5 h-5 rounded border border-blue-200 overflow-hidden shrink-0 bg-white dark:bg-slate-900">
                                              <ResilientProductImage
                                                src={l2.image}
                                                alt={l2Title}
                                                iconClassName="w-3 h-3 text-slate-400"
                                              />
                                            </span>
                                          )}

                                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-blue-600 text-white shrink-0">
                                            L2
                                          </span>

                                          <span className="text-xs text-slate-800 truncate dark:text-slate-200">
                                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                                              {l2Title}
                                            </span>
                                            {l2.price.trim() && (
                                              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                                {' '}
                                                · ৳{l2.price.trim()}
                                              </span>
                                            )}
                                            {l2.stock.trim() && (
                                              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                                {' '}
                                                · {lang === 'bn' ? 'স্টক' : 'Stock'}:{' '}
                                                {l2.stock.trim()}
                                              </span>
                                            )}
                                            {l3Count > 0 && (
                                              <span className="text-purple-700 font-medium">
                                                {' '}
                                                ·{' '}
                                                {lang === 'bn'
                                                  ? `${l3Count}টি সাব-অপশন`
                                                  : `${l3Count} ${l3Count === 1 ? 'sub-option' : 'sub-options'}`}
                                              </span>
                                            )}
                                          </span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            removeLevel2(opt.id, l2.id);
                                          }}
                                          aria-label={
                                            lang === 'bn' ? 'সাব-অপশন মুছুন' : 'Remove sub-variant'
                                          }
                                          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>

                                      {/* Level 2 Expanded Body */}
                                      {isL2Open && (
                                        <div className="p-2.5 space-y-2.5 border-t border-blue-100 bg-white dark:bg-slate-900">
                                          <div className="space-y-1">
                                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                              {lang === 'bn' ? 'অপশনের নাম' : 'Option Name'}
                                            </label>
                                            <input
                                              type="text"
                                              value={l2.name}
                                              onChange={(e) =>
                                                updateLevel2(opt.id, l2.id, (prev) => ({
                                                  ...prev,
                                                  name: e.target.value,
                                                }))
                                              }
                                              placeholder={
                                                lang === 'bn'
                                                  ? `যেমন: M / L / XL`
                                                  : `e.g., M, L, XL`
                                              }
                                              className="w-full min-h-[36px] px-2.5 py-1 text-xs sm:text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500 dark:bg-slate-900 dark:border-slate-700"
                                            />
                                          </div>

                                          <div className="grid grid-cols-2 gap-2">
                                            <div className="space-y-1">
                                              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                {lang === 'bn' ? 'দাম (৳)' : 'Price (৳)'}
                                              </label>
                                              <input
                                                type="number"
                                                min={0}
                                                value={l2.price}
                                                onChange={(e) =>
                                                  updateLevel2(opt.id, l2.id, (prev) => ({
                                                    ...prev,
                                                    price: e.target.value,
                                                  }))
                                                }
                                                placeholder={lang === 'bn' ? 'দাম' : 'Price'}
                                                className="w-full min-h-[36px] px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500 dark:bg-slate-900 dark:border-slate-700"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                {lang === 'bn' ? 'স্টক' : 'Stock'}
                                              </label>
                                              <input
                                                type="number"
                                                min={0}
                                                value={l2.stock}
                                                onChange={(e) =>
                                                  updateLevel2(opt.id, l2.id, (prev) => ({
                                                    ...prev,
                                                    stock: e.target.value,
                                                  }))
                                                }
                                                placeholder={lang === 'bn' ? 'স্টক' : 'Stock'}
                                                className="w-full min-h-[36px] px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500 dark:bg-slate-900 dark:border-slate-700"
                                              />
                                            </div>
                                          </div>

                                          <LinkedPhotoPicker
                                            productImages={productImages}
                                            selectedImage={l2.image}
                                            onSelect={(url) =>
                                              updateLevel2(opt.id, l2.id, (prev) => ({
                                                ...prev,
                                                image: url,
                                              }))
                                            }
                                            onOpenSheet={() =>
                                              setPhotoPickerTarget({
                                                level: 2,
                                                l1Id: opt.id,
                                                l2Id: l2.id,
                                                title: l2Title,
                                              })
                                            }
                                            lang={lang}
                                            compact
                                          />

                                          {/* Level 3 Sub-Options Container */}
                                          <div className="pt-2 border-t border-slate-100 space-y-2 dark:border-slate-800">
                                            {l2.sub_options.length === 0 ? (
                                              <button
                                                type="button"
                                                onClick={() => addLevel3Option(opt.id, l2.id)}
                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900 cursor-pointer"
                                              >
                                                <Plus className="w-3 h-3" />
                                                <span>
                                                  {lang === 'bn'
                                                    ? 'আরও সাব-অপশন যোগ করুন'
                                                    : 'Add Sub-Option'}
                                                </span>
                                              </button>
                                            ) : (
                                              <div className="pl-2 space-y-2">
                                                <div className="flex items-center justify-between gap-2">
                                                  <span className="text-[11px] font-bold text-purple-800">
                                                    {lang === 'bn'
                                                      ? 'সাব-অপশন তালিকা'
                                                      : 'Sub-Options'}
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => addLevel3Option(opt.id, l2.id)}
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900 cursor-pointer"
                                                  >
                                                    <Plus className="w-3 h-3" />
                                                    <span>
                                                      {lang === 'bn'
                                                        ? 'সাব-অপশন যোগ'
                                                        : 'Add Sub-Option'}
                                                    </span>
                                                  </button>
                                                </div>

                                                {/* Level 3 Group Name Input with Explicit Label */}
                                                <div className="space-y-1">
                                                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                    {lang === 'bn'
                                                      ? 'সাব-ভেরিয়েন্টের নাম (যেমন: এডিশন, প্যাক)'
                                                      : 'Sub-Variant Group Name (e.g., Edition, Pack)'}
                                                  </label>
                                                  <input
                                                    type="text"
                                                    value={l2.sub_group_name}
                                                    onChange={(e) =>
                                                      updateLevel2(opt.id, l2.id, (prev) => ({
                                                        ...prev,
                                                        sub_group_name: e.target.value,
                                                      }))
                                                    }
                                                    placeholder={
                                                      lang === 'bn'
                                                        ? 'যেমন: এডিশন অথবা প্যাক'
                                                        : 'e.g., Edition, Pack'
                                                    }
                                                    className="w-full min-h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-purple-500 dark:bg-slate-900 dark:border-slate-700"
                                                  />
                                                </div>

                                                {/* Level 3 Sub-Option Accordion Rows */}
                                                <div className="space-y-1.5">
                                                  {l2.sub_options.map((l3, l3Idx) => {
                                                    const isL3Open = expandedL3.has(l3.id);
                                                    const l3Title =
                                                      l3.name.trim() ||
                                                      (lang === 'bn'
                                                        ? `সাব-অপশন #${l3Idx + 1}`
                                                        : `Sub-Option #${l3Idx + 1}`);

                                                    return (
                                                      <div
                                                        key={l3.id}
                                                        className="rounded-lg border border-slate-200 border-l-4 border-l-purple-400 bg-purple-50/50 overflow-hidden dark:border-slate-700"
                                                      >
                                                        {/* Level 3 Clickable Compact Header Bar */}
                                                        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-purple-100/50 transition-colors">
                                                          <button
                                                            type="button"
                                                            onClick={() =>
                                                              toggleSetId(setExpandedL3, l3.id)
                                                            }
                                                            aria-expanded={isL3Open}
                                                            className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                                                          >
                                                            {isL3Open ? (
                                                              <ChevronDown className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                                                            ) : (
                                                              <ChevronRight className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                                                            )}

                                                            {l3.image && (
                                                              <span className="w-5 h-5 rounded border border-purple-200 overflow-hidden shrink-0 bg-white dark:bg-slate-900">
                                                                <ResilientProductImage
                                                                  src={l3.image}
                                                                  alt={l3Title}
                                                                  iconClassName="w-3 h-3 text-slate-400"
                                                                />
                                                              </span>
                                                            )}

                                                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-purple-600 text-white shrink-0">
                                                              L3
                                                            </span>

                                                            <span className="text-xs text-slate-800 truncate dark:text-slate-200">
                                                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                                                {l3Title}
                                                              </span>
                                                              {l3.price.trim() && (
                                                                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                                                  {' '}
                                                                  · ৳{l3.price.trim()}
                                                                </span>
                                                              )}
                                                              {l3.stock.trim() && (
                                                                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                                                  {' '}
                                                                  ·{' '}
                                                                  {lang === 'bn'
                                                                    ? 'স্টক'
                                                                    : 'Stock'}
                                                                  : {l3.stock.trim()}
                                                                </span>
                                                              )}
                                                            </span>
                                                          </button>

                                                          <button
                                                            type="button"
                                                            onClick={(e) => {
                                                              e.stopPropagation();
                                                              removeLevel3(opt.id, l2.id, l3.id);
                                                            }}
                                                            aria-label={
                                                              lang === 'bn'
                                                                ? 'সাব-অপশন মুছুন'
                                                                : 'Remove sub-option'
                                                            }
                                                            className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                                                          >
                                                            <X className="w-3.5 h-3.5" />
                                                          </button>
                                                        </div>

                                                        {/* Level 3 Expanded Body */}
                                                        {isL3Open && (
                                                          <div className="p-2.5 space-y-2 border-t border-purple-100 bg-white/80">
                                                            <div className="space-y-1">
                                                              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                                {lang === 'bn'
                                                                  ? 'অপশনের নাম'
                                                                  : 'Option Name'}
                                                              </label>
                                                              <input
                                                                type="text"
                                                                value={l3.name}
                                                                onChange={(e) =>
                                                                  updateLevel3(
                                                                    opt.id,
                                                                    l2.id,
                                                                    l3.id,
                                                                    (prev) => ({
                                                                      ...prev,
                                                                      name: e.target.value,
                                                                    })
                                                                  )
                                                                }
                                                                placeholder={
                                                                  lang === 'bn'
                                                                    ? `সাব-অপশন #${l3Idx + 1}`
                                                                    : `Sub-Option #${l3Idx + 1}`
                                                                }
                                                                className="w-full min-h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-purple-500 dark:bg-slate-900 dark:border-slate-700"
                                                              />
                                                            </div>

                                                            <div className="grid grid-cols-2 gap-2">
                                                              <div className="space-y-1">
                                                                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                                  {lang === 'bn'
                                                                    ? 'দাম (৳)'
                                                                    : 'Price (৳)'}
                                                                </label>
                                                                <input
                                                                  type="number"
                                                                  min={0}
                                                                  value={l3.price}
                                                                  onChange={(e) =>
                                                                    updateLevel3(
                                                                      opt.id,
                                                                      l2.id,
                                                                      l3.id,
                                                                      (prev) => ({
                                                                        ...prev,
                                                                        price: e.target.value,
                                                                      })
                                                                    )
                                                                  }
                                                                  placeholder={
                                                                    lang === 'bn' ? 'দাম' : 'Price'
                                                                  }
                                                                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-purple-500 dark:bg-slate-900 dark:border-slate-700"
                                                                />
                                                              </div>
                                                              <div className="space-y-1">
                                                                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                                  {lang === 'bn' ? 'স্টক' : 'Stock'}
                                                                </label>
                                                                <input
                                                                  type="number"
                                                                  min={0}
                                                                  value={l3.stock}
                                                                  onChange={(e) =>
                                                                    updateLevel3(
                                                                      opt.id,
                                                                      l2.id,
                                                                      l3.id,
                                                                      (prev) => ({
                                                                        ...prev,
                                                                        stock: e.target.value,
                                                                      })
                                                                    )
                                                                  }
                                                                  placeholder={
                                                                    lang === 'bn' ? 'স্টক' : 'Stock'
                                                                  }
                                                                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-purple-500 dark:bg-slate-900 dark:border-slate-700"
                                                                />
                                                              </div>
                                                            </div>

                                                            <LinkedPhotoPicker
                                                              productImages={productImages}
                                                              selectedImage={l3.image}
                                                              onSelect={(url) =>
                                                                updateLevel3(
                                                                  opt.id,
                                                                  l2.id,
                                                                  l3.id,
                                                                  (prev) => ({
                                                                    ...prev,
                                                                    image: url,
                                                                  })
                                                                )
                                                              }
                                                              onOpenSheet={() =>
                                                                setPhotoPickerTarget({
                                                                  level: 3,
                                                                  l1Id: opt.id,
                                                                  l2Id: l2.id,
                                                                  l3Id: l3.id,
                                                                  title: l3Title,
                                                                })
                                                              }
                                                              lang={lang}
                                                              compact
                                                            />
                                                          </div>
                                                        )}
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bright-White Variant Photo Picker Sheet */}
      {photoPickerTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const l1Opt = value.options.find((o) => o.id === photoPickerTarget.l1Id);
            const l2Opt = photoPickerTarget.l2Id
              ? l1Opt?.sub_options.find((s) => s.id === photoPickerTarget.l2Id)
              : undefined;
            const l3Opt = photoPickerTarget.l3Id
              ? l2Opt?.sub_options.find((s) => s.id === photoPickerTarget.l3Id)
              : undefined;

            const currentSelected =
              photoPickerTarget.level === 1
                ? l1Opt?.image ?? null
                : photoPickerTarget.level === 2
                  ? l2Opt?.image ?? null
                  : l3Opt?.image ?? null;

            const applyPickedPhoto = (url: string | null) => {
              if (photoPickerTarget.level === 1) {
                updateLevel1(photoPickerTarget.l1Id, (prev) => ({ ...prev, image: url }));
              } else if (photoPickerTarget.level === 2 && photoPickerTarget.l2Id) {
                updateLevel2(photoPickerTarget.l1Id, photoPickerTarget.l2Id, (prev) => ({
                  ...prev,
                  image: url,
                }));
              } else if (
                photoPickerTarget.level === 3 &&
                photoPickerTarget.l2Id &&
                photoPickerTarget.l3Id
              ) {
                updateLevel3(
                  photoPickerTarget.l1Id,
                  photoPickerTarget.l2Id,
                  photoPickerTarget.l3Id,
                  (prev) => ({ ...prev, image: url })
                );
              }
              setPhotoPickerTarget(null);
            };

            return (
              <div
                className="fixed inset-0 z-[80] bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
                role="dialog"
                aria-modal="true"
                aria-label={lang === 'bn' ? 'ভ্যারিয়েন্ট ছবি বাছাই' : 'Pick Variant Photo'}
                onClick={() => setPhotoPickerTarget(null)}
              >
                <div
                  className="w-full sm:max-w-md max-h-[80vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col dark:bg-slate-900 dark:border-slate-700"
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
                          if (!goBack()) setPhotoPickerTarget(null);
                        }}
                        aria-label={lang === 'bn' ? 'পেছনে যান' : 'Back'}
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate dark:text-slate-100">
                          {lang === 'bn' ? 'ভ্যারিয়েন্টের ছবি বাছাই করুন' : 'Choose Variant Photo'}
                        </h3>
                        <p className="text-[11px] text-slate-500 truncate dark:text-slate-400">
                          {photoPickerTarget.title}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPhotoPickerTarget(null)}
                      aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                      className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer dark:hover:bg-slate-700 dark:text-slate-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 flex-1 overflow-y-auto bg-white space-y-3 pb-safe dark:bg-slate-900">
                    {productImages.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6 dark:text-slate-400">
                        {lang === 'bn'
                          ? 'প্রথমে ওপরে পণ্যের ছবি আপলোড করুন।'
                          : 'Upload product photos above first.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                        {productImages.map((imgUrl, idx) => {
                          const isSelected = currentSelected === imgUrl;
                          return (
                            <button
                              key={`${idx}-${imgUrl.slice(-14)}`}
                              type="button"
                              onClick={() => applyPickedPhoto(isSelected ? null : imgUrl)}
                              className={`relative aspect-square rounded-xl border-2 overflow-hidden bg-slate-50 transition-all cursor-pointer dark:bg-slate-950${
                                isSelected
                                  ? 'border-teal-600 ring-2 ring-teal-600/25'
                                  : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
                              }`}
                            >
                              <ResilientProductImage
                                src={imgUrl}
                                alt={`Photo ${idx + 1}`}
                                iconClassName="w-5 h-5 text-slate-400"
                              />
                              {isSelected && (
                                <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center shadow-xs">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {currentSelected && (
                      <div className="pt-2 border-t border-slate-100 flex justify-end dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => applyPickedPhoto(null)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer dark:bg-rose-950/40 dark:border-rose-900/70"
                        >
                          {lang === 'bn' ? 'লিঙ্ক করা ছবি সরান' : 'Remove Linked Photo'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
}
