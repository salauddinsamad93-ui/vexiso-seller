import React from 'react';
import {
  Check,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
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
        has_sub_variants: Boolean((opt.sub_group_name && opt.sub_group_name.trim()) || l2List.length > 0),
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
  lang: Language;
  compact?: boolean;
}

function LinkedPhotoPicker({
  productImages,
  selectedImage,
  onSelect,
  lang,
  compact = false,
}: LinkedPhotoPickerProps) {
  const thumbSize = compact ? 'w-9 h-9' : 'w-11 h-11';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
          <ImageIcon className="w-3 h-3 text-slate-400" />
          <span>{lang === 'bn' ? 'লিংক করা পণ্যের ছবি (ঐচ্ছিক)' : 'Linked Product Photo'}</span>
        </span>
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

      {productImages.length === 0 ? (
        <p className="text-[11px] text-slate-400">
          {lang === 'bn'
            ? 'ছবি লিংক করতে উপরে পণ্যের ছবি আপলোড করুন'
            : 'Upload product photos above to pick one here'}
        </p>
      ) : (
        <div className="flex items-center gap-1.5 flex-wrap">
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
                      ? 'লিংক সরান'
                      : 'Remove linked photo'
                    : lang === 'bn'
                      ? `ছবি ${idx + 1} লিংক করুন`
                      : `Link photo ${idx + 1}`
                }
                className={`relative ${thumbSize} rounded-lg border overflow-hidden shrink-0 bg-slate-100 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-teal-600 ring-2 ring-teal-600/30 scale-[1.03]'
                    : 'border-slate-200 hover:border-slate-400 opacity-80 hover:opacity-100'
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
  onChange: (next: ProductVariantsTreeDraft) => void;
}

export function ProductVariantsBuilder({
  value,
  productImages,
  lang,
  onChange,
}: ProductVariantsBuilderProps) {
  const addLevel1Option = () => {
    onChange({
      ...value,
      options: [
        ...value.options,
        {
          id: makeUid('v1'),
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
  };

  const enableSubVariants = (optId: string) => {
    updateLevel1(optId, (opt) => ({
      ...opt,
      has_sub_variants: true,
      sub_options:
        opt.sub_options.length > 0
          ? opt.sub_options
          : [
              {
                id: makeUid('v2'),
                name: '',
                price: '',
                stock: '',
                image: null,
                sub_group_name: '',
                sub_options: [],
              },
            ],
    }));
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
    updateLevel1(optId, (opt) => ({
      ...opt,
      has_sub_variants: true,
      sub_options: [
        ...opt.sub_options,
        {
          id: makeUid('v2'),
          name: '',
          price: '',
          stock: '',
          image: null,
          sub_group_name: '',
          sub_options: [],
        },
      ],
    }));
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
  };

  const addLevel3Option = (optId: string, l2Id: string) => {
    updateLevel2(optId, l2Id, (l2) => ({
      ...l2,
      sub_options: [
        ...l2.sub_options,
        {
          id: makeUid('v3'),
          name: '',
          price: '',
          stock: '',
          image: null,
        },
      ],
    }));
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
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-teal-700 shrink-0" />
          <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
            {lang === 'bn'
              ? 'প্রোডাক্ট ভ্যারিয়েন্ট ও সাব-ভ্যারিয়েন্ট'
              : 'Product Variants & Sub-Variants'}
          </h3>
        </div>
        <button
          type="button"
          onClick={addLevel1Option}
          className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{lang === 'bn' ? 'ভ্যারিয়েন্ট অপশন যোগ করুন' : 'Add Variant Option'}</span>
        </button>
      </div>

      {/* Level 1 Variant Group Name */}
      <div className="space-y-1">
        <label htmlFor="prod-v1-group" className="block text-[11px] font-medium text-slate-600">
          {lang === 'bn'
            ? 'ভ্যারিয়েন্ট গ্রুপের নাম (যেমন: Color, Size, Flavor, Storage)'
            : 'Variant Group Name (e.g., Color, Size, Flavor, Storage)'}
        </label>
        <input
          id="prod-v1-group"
          type="text"
          value={value.group_name}
          onChange={(e) => onChange({ ...value, group_name: e.target.value })}
          placeholder={
            lang === 'bn'
              ? 'যেমন: Color অথবা Flavor অথবা Storage'
              : 'e.g., Color, Size, Flavor, Storage'
          }
          className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
        />
      </div>

      {value.options.length === 0 ? (
        <div className="p-3.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center space-y-2">
          <p className="text-xs text-slate-500">
            {lang === 'bn'
              ? 'কোনো ভ্যারিয়েন্ট যোগ করা হয়নি। রং, সাইজ, ফ্লেভার বা স্টোরেজ অনুযায়ী দাম ও ছবি সেট করতে নিচের বাটনে ট্যাপ করুন।'
              : 'No variants added yet. Add options to let buyers pick colors, sizes, flavors, or editions with custom photos & prices.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {value.options.map((opt, idx) => (
            <div
              key={opt.id}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3"
            >
              {/* Level 1 Option Header + Delete */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600">
                  {value.group_name.trim()
                    ? `${value.group_name.trim()} #${idx + 1}`
                    : `${lang === 'bn' ? 'অপশন' : 'Option'} #${idx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => removeLevel1(opt.id)}
                  aria-label={lang === 'bn' ? 'অপশন মুছুন' : 'Remove variant option'}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'মুছুন' : 'Remove'}</span>
                </button>
              </div>

              {/* Level 1 Option Name + Optional Price & Stock */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6 space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">
                    {lang === 'bn' ? 'অপশনের নাম *' : 'Option Name *'}
                  </label>
                  <input
                    type="text"
                    value={opt.name}
                    onChange={(e) =>
                      updateLevel1(opt.id, (prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder={lang === 'bn' ? 'যেমন: লাল / Red' : 'e.g., Red'}
                    className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div className="grid grid-cols-2 sm:col-span-6 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600 truncate">
                      {lang === 'bn' ? 'দাম (৳) (ঐচ্ছিক)' : 'Price (৳) (Opt.)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={opt.price}
                      onChange={(e) =>
                        updateLevel1(opt.id, (prev) => ({ ...prev, price: e.target.value }))
                      }
                      placeholder={lang === 'bn' ? 'মূল দাম' : 'Base'}
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600 truncate">
                      {lang === 'bn' ? 'স্টক (ঐচ্ছিক)' : 'Stock (Opt.)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={opt.stock}
                      onChange={(e) =>
                        updateLevel1(opt.id, (prev) => ({ ...prev, stock: e.target.value }))
                      }
                      placeholder={lang === 'bn' ? 'মূল স্টক' : 'Base'}
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              </div>

              {/* Linked Product Photo Picker */}
              <LinkedPhotoPicker
                productImages={productImages}
                selectedImage={opt.image}
                onSelect={(url) => updateLevel1(opt.id, (prev) => ({ ...prev, image: url }))}
                lang={lang}
              />

              {/* Level 2 Sub-Variants Toggle / Section */}
              <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                {!opt.has_sub_variants ? (
                  <button
                    type="button"
                    onClick={() => enableSubVariants(opt.id)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-700" />
                    <span>{lang === 'bn' ? 'সাব-ভ্যারিয়েন্ট যোগ করুন' : 'Add Sub-Variants'}</span>
                  </button>
                ) : (
                  <div className="space-y-2.5 pl-2 sm:pl-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-teal-800">
                        {lang === 'bn'
                          ? `"${opt.name.trim() || `#${idx + 1}`}" এর সাব-ভ্যারিয়েন্ট`
                          : `Sub-Variants for "${opt.name.trim() || `Option #${idx + 1}`}"`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => addLevel2Option(opt.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'সাব-অপশন যোগ' : 'Add Option'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => disableSubVariants(opt.id)}
                          className="text-[11px] font-medium text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          {lang === 'bn' ? 'বাদ দিন' : 'Remove All'}
                        </button>
                      </div>
                    </div>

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
                          ? 'সাব-ভ্যারিয়েন্ট গ্রুপের নাম (যেমন: Size, RAM, Weight)'
                          : 'Sub-Variant Group Name (e.g., Size, RAM, Pack)'
                      }
                      className="w-full min-h-[36px] px-3 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />

                    <div className="space-y-2">
                      {opt.sub_options.map((l2, l2Idx) => (
                        <div
                          key={l2.id}
                          className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2.5"
                        >
                          <div className="grid grid-cols-12 gap-2 items-center">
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
                                  ? `সাব-অপশন #${l2Idx + 1} (যেমন: M)`
                                  : `Option #${l2Idx + 1} (e.g., M)`
                              }
                              className="col-span-12 sm:col-span-5 min-h-[36px] px-2.5 py-1 text-xs sm:text-sm border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                            />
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
                              placeholder={lang === 'bn' ? 'দাম (৳)' : 'Price (৳)'}
                              className="col-span-5 sm:col-span-3 min-h-[36px] px-2.5 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                            />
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
                              className="col-span-5 sm:col-span-3 min-h-[36px] px-2.5 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                            />
                            <button
                              type="button"
                              onClick={() => removeLevel2(opt.id, l2.id)}
                              aria-label={lang === 'bn' ? 'সাব-অপশন মুছুন' : 'Remove sub-variant'}
                              className="col-span-2 sm:col-span-1 min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <LinkedPhotoPicker
                            productImages={productImages}
                            selectedImage={l2.image}
                            onSelect={(url) =>
                              updateLevel2(opt.id, l2.id, (prev) => ({ ...prev, image: url }))
                            }
                            lang={lang}
                            compact
                          />

                          {/* Level 3 Sub-Sub-Variant List */}
                          <div className="pt-1.5 border-t border-slate-100 space-y-2">
                            {l2.sub_options.length === 0 ? (
                              <button
                                type="button"
                                onClick={() => addLevel3Option(opt.id, l2.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>
                                  {lang === 'bn'
                                    ? 'আরও সাব-অপশন যোগ করুন'
                                    : 'Add Sub-Option'}
                                </span>
                              </button>
                            ) : (
                              <div className="space-y-2 pl-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                                    {lang === 'bn'
                                      ? 'লেভেল ৩ সাব-অপশন'
                                      : 'Sub-Options'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => addLevel3Option(opt.id, l2.id)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>
                                      {lang === 'bn' ? 'সাব-অপশন যোগ' : 'Add Sub-Option'}
                                    </span>
                                  </button>
                                </div>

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
                                      ? 'গ্রুপ নাম (যেমন: Edition, Pack)'
                                      : 'Group Name (e.g., Edition, Pack)'
                                  }
                                  className="w-full min-h-[32px] px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-indigo-500"
                                />

                                <div className="space-y-1.5">
                                  {l2.sub_options.map((l3, l3Idx) => (
                                    <div
                                      key={l3.id}
                                      className="p-2 rounded-md bg-slate-50 border border-slate-200/80 space-y-2"
                                    >
                                      <div className="grid grid-cols-12 gap-1.5 items-center">
                                        <input
                                          type="text"
                                          value={l3.name}
                                          onChange={(e) =>
                                            updateLevel3(opt.id, l2.id, l3.id, (prev) => ({
                                              ...prev,
                                              name: e.target.value,
                                            }))
                                          }
                                          placeholder={
                                            lang === 'bn'
                                              ? `সাব-অপশন #${l3Idx + 1}`
                                              : `Sub-Option #${l3Idx + 1}`
                                          }
                                          className="col-span-12 sm:col-span-5 min-h-[34px] px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-indigo-500"
                                        />
                                        <input
                                          type="number"
                                          min={0}
                                          value={l3.price}
                                          onChange={(e) =>
                                            updateLevel3(opt.id, l2.id, l3.id, (prev) => ({
                                              ...prev,
                                              price: e.target.value,
                                            }))
                                          }
                                          placeholder={lang === 'bn' ? 'দাম (৳)' : 'Price (৳)'}
                                          className="col-span-5 sm:col-span-3 min-h-[34px] px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-indigo-500"
                                        />
                                        <input
                                          type="number"
                                          min={0}
                                          value={l3.stock}
                                          onChange={(e) =>
                                            updateLevel3(opt.id, l2.id, l3.id, (prev) => ({
                                              ...prev,
                                              stock: e.target.value,
                                            }))
                                          }
                                          placeholder={lang === 'bn' ? 'স্টক' : 'Stock'}
                                          className="col-span-5 sm:col-span-3 min-h-[34px] px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-indigo-500"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => removeLevel3(opt.id, l2.id, l3.id)}
                                          aria-label={
                                            lang === 'bn' ? 'সাব-অপশন মুছুন' : 'Remove sub-option'
                                          }
                                          className="col-span-2 sm:col-span-1 min-h-[34px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>

                                      <LinkedPhotoPicker
                                        productImages={productImages}
                                        selectedImage={l3.image}
                                        onSelect={(url) =>
                                          updateLevel3(opt.id, l2.id, l3.id, (prev) => ({
                                            ...prev,
                                            image: url,
                                          }))
                                        }
                                        lang={lang}
                                        compact
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
