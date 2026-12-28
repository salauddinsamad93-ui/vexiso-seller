import { createClient } from '@supabase/supabase-js';
import { applyDynamicFavicon, cachePlatformBranding } from './branding';
import {
  DEFAULT_PAYMENT_CONFIG,
  LandingPageFaq,
  LandingPagePackage,
  LandingPageRecord,
  normalizeAnnouncementDirection,
  normalizeBankAccounts,
  normalizeBannerIntervalSec,
  normalizeCourierConfig,
  normalizeCustomDeliveryAreas,
  normalizeCustomSections,
  normalizeExtraDetails,
  normalizeHeroBanners,
  normalizeMobileBankingAccounts,
  normalizeOrderStatus,
  normalizePhoneDigits,
  normalizeSectionOrder,
  normalizeSupportLinks,
  normalizeVariantsTree,
  NotificationRecord,
  OrderItem,
  OrderRecord,
  OrderStatus,
  phonesMatch,
  PlatformSettingsRecord,
  PlatformSupportMessageRecord,
  ProductExtraDetail,
  ProductRecord,
  PromoCoupon,
  ReturnRequestRecord,
  ReturnRequestStatus,
  ReturnRequestType,
  ReviewRecord,
  StoreCustomerAddress,
  StoreCustomerRecord,
  StoreMessageRecord,
  StorePromoCodeEntry,
  StoreRecord,
  StoreThemeId,
  SubscriptionPlanRecord,
  SubscriptionRequestRecord,
} from '../types/vexiso';
import { sanitizeStoreSlug, STORE_SUBDOMAIN_SUFFIX } from './storeUrl';

// Initialized with environment overrides and direct Supabase fallback credentials
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL || 'https://nmbjamddeviahkohaidh.supabase.co';
export const SUPABASE_ANON_KEY: string =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5tYmphbWRkZXZpYWhrb2hhaWRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjg4OTksImV4cCI6MjExMTg0NDg5OX0.DGC0hFbdUsBQsX6AtPo8GFVjhbsb4ZlhmZM8J7ffmhY';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function formatSupabaseError(err: unknown, _lang: 'en' | 'bn' = 'en'): string {
  const msg =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : String(err || 'Unknown error');

  return msg;
}

/**
 * Extracts a missing column name from PostgREST (PGRST204) or Postgres (42703) schema errors.
 */
function extractMissingColumn(error: { code?: string; message?: string } | null): string | null {
  if (!error) return null;
  const msg = error.message || '';
  const pgrstMatch = msg.match(/Could not find the ['"]([^'"]+)['"] column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];
  const pgMatch = msg.match(/column ['"]?([a-zA-Z0-9_]+)['"]? of relation/i);
  if (pgMatch?.[1]) return pgMatch[1];
  const pgDoesNotExist = msg.match(
    /column (?:[a-zA-Z0-9_]+\.)?['"]?([a-zA-Z0-9_]+)['"]? does not exist/i
  );
  if (pgDoesNotExist?.[1]) return pgDoesNotExist[1];
  return null;
}

function parsePromoCodesColumn(raw: unknown): StorePromoCodeEntry[] | null {
  if (!raw) return null;
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return null;
    }
  } else {
    return null;
  }

  return list
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((x) => ({
      code: String(x.code || '').trim().toUpperCase(),
      discount_type: (x.discount_type === 'percentage' ? 'percentage' : 'fixed') as
        | 'fixed'
        | 'percentage',
      discount_value: Number(x.discount_value || 0),
      min_order: Math.max(0, Number(x.min_order ?? 0)),
      active: x.active !== false,
    }))
    .filter((x) => Boolean(x.code));
}

export function normalizeStoreRow(raw: Record<string, unknown>): StoreRecord {
  const row = raw as unknown as StoreRecord;
  const rawTheme = String(row.theme_id || row.theme || 'vexiso_commerce_v1');
  const resolvedTheme: StoreThemeId =
    rawTheme === 'minimal_fashion_v2' || rawTheme === 'dark_gadget_v3'
      ? rawTheme
      : 'vexiso_commerce_v1';
  const promoCodes = parsePromoCodesColumn(row.promo_codes);
  const rawPolicies =
    row.store_policies && typeof row.store_policies === 'object'
      ? row.store_policies
      : row.payment_config?.store_policies && typeof row.payment_config.store_policies === 'object'
        ? row.payment_config.store_policies
        : null;
  const topAreas = normalizeCustomDeliveryAreas(row.custom_delivery_areas);
  const nestedAreas = normalizeCustomDeliveryAreas(row.payment_config?.storefront?.custom_delivery_areas);
  const resolvedCourier = normalizeCourierConfig(
    (row.courier_config as StoreRecord['courier_config']) ?? row.payment_config?.courier_config
  );
  const resolvedSupportLinks = normalizeSupportLinks({
    support_links: row.support_links,
    whatsapp_number: row.whatsapp_number,
    telegram_number: row.telegram_number,
    support_email: row.support_email,
    payment_config: row.payment_config,
  });
  const topHeroBanners = normalizeHeroBanners(row.hero_banners);
  const nestedHeroBanners = normalizeHeroBanners(row.payment_config?.storefront?.hero_banners);
  const topCustomSections = normalizeCustomSections(row.custom_sections);
  const nestedCustomSections = normalizeCustomSections(
    row.payment_config?.storefront?.custom_sections
  );
  const topMfsAccounts = normalizeMobileBankingAccounts(row.mobile_banking_accounts);
  const nestedMfsAccounts = normalizeMobileBankingAccounts(
    row.payment_config?.mobile_banking_accounts
  );
  const topBankAccounts = normalizeBankAccounts(row.bank_accounts);
  const nestedBankAccounts = normalizeBankAccounts(row.payment_config?.bank_accounts);

  return {
    ...row,
    account_tier:
      typeof row.account_tier === 'string' && row.account_tier.trim()
        ? row.account_tier.trim()
        : null,
    theme: resolvedTheme,
    theme_id: resolvedTheme,
    announcement_direction: normalizeAnnouncementDirection(
      row.announcement_direction ?? row.payment_config?.storefront?.announcement_direction
    ),
    telegram_number:
      typeof row.telegram_number === 'string' && row.telegram_number.trim()
        ? row.telegram_number.trim()
        : resolvedSupportLinks.telegram || null,
    hero_banners: topHeroBanners.length > 0 ? topHeroBanners : nestedHeroBanners,
    hero_banner_interval_sec: normalizeBannerIntervalSec(
      row.hero_banner_interval_sec ?? row.payment_config?.storefront?.hero_banner_interval_sec
    ),
    custom_sections: topCustomSections.length > 0 ? topCustomSections : nestedCustomSections,
    delivery_time_inside:
      row.delivery_time_inside ??
      row.delivery_inside_days ??
      row.payment_config?.storefront?.delivery_inside_days ??
      row.payment_config?.storefront?.delivery_time_inside ??
      '',
    delivery_time_outside:
      row.delivery_time_outside ??
      row.delivery_outside_days ??
      row.payment_config?.storefront?.delivery_outside_days ??
      row.payment_config?.storefront?.delivery_time_outside ??
      '',
    delivery_inside_days:
      row.delivery_inside_days ??
      row.payment_config?.storefront?.delivery_inside_days ??
      row.delivery_time_inside ??
      row.payment_config?.storefront?.delivery_time_inside ??
      '',
    delivery_outside_days:
      row.delivery_outside_days ??
      row.payment_config?.storefront?.delivery_outside_days ??
      row.delivery_time_outside ??
      row.payment_config?.storefront?.delivery_time_outside ??
      '',
    free_cancel_enabled:
      row.free_cancel_enabled ?? row.payment_config?.storefront?.free_cancel_enabled ?? true,
    free_cancel_hours:
      Number.isFinite(
        Number(row.free_cancel_hours ?? row.payment_config?.storefront?.free_cancel_hours)
      ) &&
      Number(row.free_cancel_hours ?? row.payment_config?.storefront?.free_cancel_hours) > 0
        ? Math.round(
            Number(row.free_cancel_hours ?? row.payment_config?.storefront?.free_cancel_hours)
          )
        : 12,
    cod_enabled: row.cod_enabled ?? row.payment_config?.cod_enabled ?? true,
    mobile_banking_enabled:
      row.mobile_banking_enabled ?? row.payment_config?.mobile_banking_enabled ?? false,
    mobile_banking_accounts: topMfsAccounts.length > 0 ? topMfsAccounts : nestedMfsAccounts,
    bank_payment_enabled:
      row.bank_payment_enabled ?? row.payment_config?.bank_payment_enabled ?? false,
    bank_accounts: topBankAccounts.length > 0 ? topBankAccounts : nestedBankAccounts,
    advance_payment_enabled:
      row.advance_payment_enabled ?? row.payment_config?.advance_payment_enabled ?? false,
    advance_discount_type:
      row.advance_discount_type === 'percentage' ||
      row.payment_config?.advance_discount_type === 'percentage' ||
      row.payment_config?.discount_type === 'percentage'
        ? 'percentage'
        : 'fixed',
    advance_discount_amount: Math.max(
      0,
      Number(
        row.advance_discount_amount ??
          row.payment_config?.advance_discount_amount ??
          row.payment_config?.discount_value ??
          0
      ) || 0
    ),
    custom_delivery_areas: topAreas.length > 0 ? topAreas : nestedAreas,
    courier_config: resolvedCourier,
    support_links: resolvedSupportLinks,
    return_policy_enabled:
      row.return_policy_enabled ?? rawPolicies?.return_policy_enabled ?? false,
    custom_return_policy:
      row.custom_return_policy ?? rawPolicies?.custom_return_policy ?? '',
    custom_refund_policy:
      row.custom_refund_policy ?? rawPolicies?.custom_refund_policy ?? '',
    section_order: normalizeSectionOrder(
      row.section_order ?? row.payment_config?.storefront?.section_order
    ),
    auto_welcome_message:
      row.auto_welcome_message ?? row.payment_config?.storefront?.auto_welcome_message ?? '',
    store_pixel_id:
      row.store_pixel_id ?? row.payment_config?.marketing?.fb_pixel_id ?? '',
    tiktok_pixel_id:
      row.tiktok_pixel_id ?? row.payment_config?.marketing?.tiktok_pixel_id ?? '',
    ga4_measurement_id:
      row.ga4_measurement_id ?? row.payment_config?.marketing?.ga4_measurement_id ?? '',
    gtm_container_id:
      row.gtm_container_id ?? row.payment_config?.marketing?.gtm_container_id ?? '',
    custom_pixel_code:
      row.custom_pixel_code ?? row.payment_config?.marketing?.custom_pixel_code ?? '',
    store_policies: rawPolicies
      ? {
          ...rawPolicies,
          return_policy_enabled:
            row.return_policy_enabled ?? rawPolicies.return_policy_enabled ?? false,
          custom_return_policy:
            row.custom_return_policy ?? rawPolicies.custom_return_policy ?? '',
          custom_refund_policy:
            row.custom_refund_policy ?? rawPolicies.custom_refund_policy ?? '',
        }
      : null,
    promo_codes: promoCodes ?? row.promo_codes ?? null,
    owner_avatar_url:
      typeof row.owner_avatar_url === 'string' && row.owner_avatar_url.trim()
        ? row.owner_avatar_url.trim()
        : null,
    owner_name: typeof row.owner_name === 'string' ? row.owner_name : null,
    owner_email: typeof row.owner_email === 'string' ? row.owner_email : null,
    owner_phone: typeof row.owner_phone === 'string' ? row.owner_phone : null,
    owner_alt_phone: typeof row.owner_alt_phone === 'string' ? row.owner_alt_phone : null,
    owner_division: typeof row.owner_division === 'string' ? row.owner_division : null,
    owner_district: typeof row.owner_district === 'string' ? row.owner_district : null,
    owner_address: typeof row.owner_address === 'string' ? row.owner_address : null,
  };
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /relation .* does not exist|could not find the table/i.test(error.message || '')
  );
}

/**
 * Extracts `{ bucket, path }` from a Supabase Storage public/authenticated URL.
 * Safely ignores `data:` URLs and third-party external image links.
 */
export function extractStorageObjectFromUrl(
  rawUrl: string | null | undefined
): { bucket: string; path: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname || '';
    const match = pathname.match(
      /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/
    ) || pathname.match(/\/storage\/v1\/object\/([^/]+)\/(.+)$/);

    if (!match?.[1] || !match?.[2]) return null;
    const bucket = decodeURIComponent(match[1]);
    const path = decodeURIComponent(match[2]).replace(/^\/+/, '');
    if (!bucket || !path) return null;
    return { bucket, path };
  } catch {
    return null;
  }
}

/**
 * Permanently removes all matching Supabase Storage objects across buckets in batches.
 */
export async function deleteStorageFilesByUrls(
  urls: Array<string | null | undefined>
): Promise<void> {
  const byBucket = new Map<string, Set<string>>();

  for (const url of urls) {
    const parsed = extractStorageObjectFromUrl(url);
    if (!parsed) continue;
    if (!byBucket.has(parsed.bucket)) {
      byBucket.set(parsed.bucket, new Set());
    }
    byBucket.get(parsed.bucket)!.add(parsed.path);
  }

  for (const [bucket, pathSet] of byBucket.entries()) {
    const allPaths = Array.from(pathSet);
    for (let i = 0; i < allPaths.length; i += 50) {
      const chunk = allPaths.slice(i, i + 50);
      const { error } = await supabase.storage.from(bucket).remove(chunk);
      if (error) {
        const msg = String(error.message || '');
        const status = Number((error as { statusCode?: unknown; status?: unknown }).statusCode ?? (error as { status?: unknown }).status ?? 0);
        if (status !== 404 && !/not found|does not exist/i.test(msg)) {
          throw error;
        }
      }
    }
  }
}

/**
 * Collects every image URL referenced on a product (primary, gallery, and nested variants tree).
 */
export function collectProductImageUrls(
  product: Partial<ProductRecord> | null | undefined
): string[] {
  if (!product) return [];
  const urls = new Set<string>();
  const add = (val: unknown) => {
    if (typeof val === 'string' && val.trim()) urls.add(val.trim());
  };

  add(product.image_url);
  add(product.image);
  if (Array.isArray(product.images)) {
    for (const img of product.images) add(img);
  }
  if (Array.isArray(product.variants?._gallery)) {
    for (const img of product.variants._gallery) add(img);
  }

  const tree = product.variants_tree ?? product.variants?._variants_tree;
  if (tree && Array.isArray(tree.options)) {
    for (const l1 of tree.options) {
      add(l1.image);
      if (Array.isArray(l1.sub_options)) {
        for (const l2 of l1.sub_options) {
          add(l2.image);
          if (Array.isArray(l2.sub_options)) {
            for (const l3 of l2.sub_options) {
              add(l3.image);
            }
          }
        }
      }
    }
  }

  return Array.from(urls);
}

/**
 * Resolves the seller's store row strictly isolated to the authenticated user.
 */
export async function fetchSellerStore(userId: string): Promise<StoreRecord | null> {
  const byOwner = await supabase
    .from('stores')
    .select('*')
    .eq('owner_id', userId)
    .maybeSingle();

  if (!byOwner.error) {
    return byOwner.data ? normalizeStoreRow(byOwner.data as Record<string, unknown>) : null;
  }

  if (byOwner.error.code === '42703' || /owner_id/i.test(byOwner.error.message)) {
    const byUser = await supabase
      .from('stores')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (byUser.error) throw byUser.error;
    return byUser.data ? normalizeStoreRow(byUser.data as Record<string, unknown>) : null;
  }

  throw byOwner.error;
}

export interface CreateStoreInput {
  userId: string;
  name: string;
  subdomain: string;
  category: string;
  customCategories?: string[];
  termsAccepted: boolean;
}

export async function createSellerStore(input: CreateStoreInput): Promise<StoreRecord> {
  const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const basePayload: Record<string, unknown> = {
    name: input.name.trim(),
    subdomain: input.subdomain.trim().toLowerCase(),
    category: input.category,
    ...(input.customCategories ? { custom_categories: input.customCategories } : {}),
    plan: 'starter',
    trial_ends_at: trialEndsAt,
    terms_accepted: input.termsAccepted,
    primary_color: '#0F766E',
    theme: 'vexiso_commerce_v1',
    theme_id: 'vexiso_commerce_v1',
    delivery_inside_dhaka: 60,
    delivery_outside_dhaka: 120,
    payment_config: DEFAULT_PAYMENT_CONFIG,
    promo_codes: [],
  };

  let payload: Record<string, unknown> = { ...basePayload, owner_id: input.userId };
  for (let attempt = 0; attempt < 15; attempt++) {
    const { data, error } = await supabase
      .from('stores')
      .insert(payload)
      .select()
      .single();

    if (!error) return normalizeStoreRow(data as Record<string, unknown>);

    const missing = extractMissingColumn(error);
    if (missing === 'owner_id') {
      const { owner_id: _, ...rest } = payload;
      payload = { ...rest, user_id: input.userId };
      continue;
    }
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not create store.');
}

/**
 * Checks whether a desired store slug/subdomain is free (excluding `storeId`)
 * and appends `-2`, `-3`, ... if another seller already owns that exact slug.
 */
export async function checkAndResolveAvailableStoreSlug(
  storeId: string,
  desiredSlug: string
): Promise<{ slug: string; subdomain: string; wasAdjusted: boolean }> {
  const cleanBase = sanitizeStoreSlug(desiredSlug) || 'store';
  let checkSlugCol = true;

  for (let suffix = 1; suffix <= 50; suffix++) {
    const candidate = suffix === 1 ? cleanBase : `${cleanBase.slice(0, 36)}-${suffix}`;
    const candidateSubdomain = `${candidate}${STORE_SUBDOMAIN_SUFFIX}`;

    const subRes = await supabase
      .from('stores')
      .select('id')
      .eq('subdomain', candidateSubdomain)
      .neq('id', storeId)
      .limit(1);

    if (subRes.error) {
      const missing = extractMissingColumn(subRes.error);
      if (missing !== 'subdomain') throw subRes.error;
    } else if ((subRes.data ?? []).length > 0) {
      continue;
    }

    if (checkSlugCol) {
      const slugRes = await supabase
        .from('stores')
        .select('id')
        .eq('slug', candidate)
        .neq('id', storeId)
        .limit(1);

      if (slugRes.error) {
        const missing = extractMissingColumn(slugRes.error);
        if (missing === 'slug') {
          checkSlugCol = false;
        } else {
          throw slugRes.error;
        }
      } else if ((slugRes.data ?? []).length > 0) {
        continue;
      }
    }

    return {
      slug: candidate,
      subdomain: candidateSubdomain,
      wasAdjusted: candidate !== cleanBase,
    };
  }

  const fallback = `${cleanBase.slice(0, 32)}-${Date.now().toString().slice(-4)}`;
  return {
    slug: fallback,
    subdomain: `${fallback}${STORE_SUBDOMAIN_SUFFIX}`,
    wasAdjusted: true,
  };
}

export async function updateSellerStore(
  storeId: string,
  patch: Partial<StoreRecord> & { slug?: string }
): Promise<StoreRecord> {
  let payload: Record<string, unknown> = { ...patch };

  for (let attempt = 0; attempt < 28; attempt++) {
    const { data, error } = await supabase
      .from('stores')
      .update(payload)
      .eq('id', storeId)
      .select()
      .single();

    if (!error) return normalizeStoreRow(data as Record<string, unknown>);

    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not update store settings.');
}

export function normalizeProductRow(raw: Record<string, unknown>): ProductRecord {
  const row = raw as unknown as ProductRecord;
  const numericPrice = Number(row.selling_price ?? row.price ?? 0);
  const imagesArr = Array.isArray(row.images)
    ? row.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];
  const primaryImage =
    (row.image_url && row.image_url.trim()) ||
    (row.image && row.image.trim()) ||
    imagesArr[0] ||
    (Array.isArray(row.variants?._gallery) ? row.variants._gallery[0] : undefined) ||
    null;
  const statusVal =
    row.status === 'draft' || row.variants?._status === 'draft' ? 'draft' : 'active';
  const skuVal = row.sku ?? row.variants?._sku ?? null;
  const warrantyVal = row.warranty ?? row.variants?._warranty ?? null;
  const soldVal = Math.max(
    0,
    Math.floor(Number(row.sold_count ?? row.variants?._sold_count ?? 0) || 0)
  );
  const videoVal =
    (row.video_url && row.video_url.trim()) ||
    (row.fb_video_url && row.fb_video_url.trim()) ||
    (row.variants?._video_url && row.variants._video_url.trim()) ||
    null;
  const flashVal = Boolean(row.is_flash_sale ?? row.variants?._is_flash_sale ?? false);

  const rawCost =
    row.cost_price ??
    row.buying_price ??
    row.purchase_price ??
    row.cost ??
    row.variants?._cost_price ??
    null;
  const resolvedCost =
    rawCost !== null && rawCost !== undefined && Number.isFinite(Number(rawCost))
      ? Number(rawCost)
      : null;

  const rawMin = row.min_price ?? row.variants?._min_price ?? null;
  const resolvedMin =
    rawMin !== null && rawMin !== undefined && Number.isFinite(Number(rawMin))
      ? Number(rawMin)
      : null;

  const resolvedExtraDetails = normalizeExtraDetails(
    row.extra_details,
    row.specs,
    row.variants?._extra_details
  );
  const resolvedSpecs = resolvedExtraDetails.map((d) => ({ key: d.label, value: d.value }));
  const resolvedVariantsTree = normalizeVariantsTree(row.variants_tree, row.variants);

  return {
    ...row,
    price: numericPrice,
    selling_price: numericPrice,
    buying_price: resolvedCost,
    cost_price: resolvedCost,
    min_price: resolvedMin,
    status: statusVal,
    sku: skuVal,
    warranty: warrantyVal,
    sold_count: soldVal,
    video_url: videoVal,
    fb_video_url: videoVal,
    is_flash_sale: flashVal,
    extra_details: resolvedExtraDetails,
    specs: resolvedSpecs,
    variants_tree: resolvedVariantsTree,
    image_url: primaryImage,
    image: primaryImage,
    images: imagesArr.length > 0 ? imagesArr : primaryImage ? [primaryImage] : [],
  };
}

export function normalizeOrderRow(raw: Record<string, unknown>): OrderRecord {
  const row = raw as unknown as OrderRecord;
  const deliveryAddr = row.delivery_address;
  let addrObj: Record<string, unknown> | null = null;
  let addrText: string | null = null;

  if (deliveryAddr && typeof deliveryAddr === 'object' && !Array.isArray(deliveryAddr)) {
    addrObj = deliveryAddr as Record<string, unknown>;
  } else if (typeof deliveryAddr === 'string') {
    const trimmed = deliveryAddr.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') addrObj = parsed as Record<string, unknown>;
      } catch {
        addrText = trimmed;
      }
    } else {
      addrText = trimmed;
    }
  }

  const deliveryCharge = Number(row.delivery_charge ?? 0);
  const discountAmount = Number(row.discount_amount ?? 0);
  const rawVatAmt = row.vat_amount ?? addrObj?.vat_amount;
  const taxAmount = Number(row.tax_amount ?? rawVatAmt ?? addrObj?.tax_amount ?? 0);
  const grandTotal = Number(
    row.grand_total ??
      row.total_amount ??
      (row.subtotal != null ? Number(row.subtotal) + deliveryCharge + taxAmount - discountAmount : 0)
  );
  const subtotal = Number(
    row.subtotal ?? Math.max(0, grandTotal - deliveryCharge - taxAmount + discountAmount)
  );
  const code = row.order_code || row.order_number || null;

  let parsedItems: OrderItem[] | null = null;
  if (Array.isArray(raw.items)) {
    parsedItems = raw.items as OrderItem[];
  } else if (typeof raw.items === 'string' && raw.items.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw.items);
      if (Array.isArray(parsed)) parsedItems = parsed as OrderItem[];
    } catch {
      parsedItems = null;
    }
  }

  const rawPaid = row.paid_amount ?? addrObj?.paid_amount;
  const rawDue = row.due_amount ?? addrObj?.due_amount;
  const rawDiscountPct = row.discount_percent ?? addrObj?.discount_percent;
  const rawVatPct = row.vat_percent ?? addrObj?.vat_percent;
  const rawPkgQty = row.landing_package_qty ?? row.package_qty ?? addrObj?.landing_package_qty;
  const rawPkgDiscount = row.package_discount ?? addrObj?.package_discount;
  const rawRealUnitPrice = row.real_unit_price ?? addrObj?.real_unit_price;

  return {
    ...row,
    items: parsedItems,
    order_code: code,
    order_number: code,
    order_source:
      row.order_source || (addrObj?.order_source ? String(addrObj.order_source) : null),
    customer_name:
      row.customer_name ||
      String(addrObj?.customer_name || addrObj?.name || '') ||
      'Customer',
    customer_phone:
      row.customer_phone ||
      (addrObj?.customer_phone || addrObj?.phone
        ? String(addrObj.customer_phone || addrObj.phone)
        : null),
    customer_email:
      row.customer_email ||
      (addrObj?.customer_email || addrObj?.email
        ? String(addrObj.customer_email || addrObj.email)
        : null),
    division: row.division || (addrObj?.division ? String(addrObj.division) : null),
    district: row.district || (addrObj?.district ? String(addrObj.district) : null),
    upazila: row.upazila || (addrObj?.upazila ? String(addrObj.upazila) : null),
    delivery_division:
      row.delivery_division ||
      (addrObj?.delivery_division ? String(addrObj.delivery_division) : null) ||
      row.division ||
      null,
    delivery_district:
      row.delivery_district ||
      (addrObj?.delivery_district ? String(addrObj.delivery_district) : null) ||
      row.district ||
      null,
    delivery_upazila:
      row.delivery_upazila ||
      (addrObj?.delivery_upazila ? String(addrObj.delivery_upazila) : null) ||
      row.upazila ||
      null,
    delivery_zone_label:
      row.delivery_zone_label ||
      (addrObj?.delivery_zone_label ? String(addrObj.delivery_zone_label) : null),
    address_detail:
      row.address_detail ||
      (addrObj?.address_detail || addrObj?.address
        ? String(addrObj.address_detail || addrObj.address)
        : addrText),
    subtotal,
    delivery_charge: deliveryCharge,
    discount_amount: discountAmount,
    discount_percent:
      rawDiscountPct != null && Number.isFinite(Number(rawDiscountPct))
        ? Number(rawDiscountPct)
        : null,
    tax_amount: Number.isFinite(taxAmount) ? taxAmount : 0,
    vat_amount: Number.isFinite(taxAmount) ? taxAmount : 0,
    vat_percent:
      rawVatPct != null && Number.isFinite(Number(rawVatPct)) ? Number(rawVatPct) : null,
    paid_amount: rawPaid != null && Number.isFinite(Number(rawPaid)) ? Number(rawPaid) : null,
    due_amount: rawDue != null && Number.isFinite(Number(rawDue)) ? Number(rawDue) : null,
    payment_status:
      row.payment_status || (addrObj?.payment_status ? String(addrObj.payment_status) : null),
    payment_category:
      row.payment_category ||
      (addrObj?.payment_category ? String(addrObj.payment_category) : null),
    payment_provider:
      row.payment_provider ||
      (addrObj?.payment_provider ? String(addrObj.payment_provider) : null),
    notes:
      row.notes ||
      row.seller_notes ||
      (addrObj?.notes || addrObj?.seller_notes
        ? String(addrObj.notes || addrObj.seller_notes)
        : null),
    seller_notes:
      row.seller_notes ||
      row.notes ||
      (addrObj?.seller_notes || addrObj?.notes
        ? String(addrObj.seller_notes || addrObj.notes)
        : null),
    landing_page_id:
      row.landing_page_id ||
      (addrObj?.landing_page_id ? String(addrObj.landing_page_id) : null),
    landing_package_qty:
      rawPkgQty != null && Number.isFinite(Number(rawPkgQty)) && Number(rawPkgQty) > 0
        ? Number(rawPkgQty)
        : null,
    package_qty:
      rawPkgQty != null && Number.isFinite(Number(rawPkgQty)) && Number(rawPkgQty) > 0
        ? Number(rawPkgQty)
        : null,
    landing_package_name:
      row.landing_package_name ||
      row.package_name ||
      (addrObj?.landing_package_name ? String(addrObj.landing_package_name) : null),
    package_name:
      row.package_name ||
      row.landing_package_name ||
      (addrObj?.package_name ? String(addrObj.package_name) : null),
    landing_page_hero_image:
      row.landing_page_hero_image ||
      (addrObj?.landing_page_hero_image ? String(addrObj.landing_page_hero_image) : null),
    package_discount:
      rawPkgDiscount != null && Number.isFinite(Number(rawPkgDiscount))
        ? Number(rawPkgDiscount)
        : null,
    real_unit_price:
      rawRealUnitPrice != null && Number.isFinite(Number(rawRealUnitPrice))
        ? Number(rawRealUnitPrice)
        : null,
    grand_total: grandTotal,
    total_amount: grandTotal,
    status: normalizeOrderStatus(row.status),
    created_at: row.created_at || new Date().toISOString(),
  };
}

export async function fetchStoreProducts(storeId: string): Promise<ProductRecord[]> {
  const pageSize = 1000;
  const allRows: Record<string, unknown>[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    const chunk = (data as Record<string, unknown>[]) ?? [];
    allRows.push(...chunk);

    if (chunk.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return allRows.map(normalizeProductRow);
}

/**
 * Schema-resilient product insert/update:
 * Populates both `price` (required NOT NULL in Supabase) and `selling_price`,
 * maps `video_url` <-> `fb_video_url`, and stores extra images cleanly.
 */
export async function upsertStoreProduct(
  storeId: string,
  input: Omit<ProductRecord, 'id' | 'store_id' | 'created_at'>,
  productId?: string
): Promise<ProductRecord> {
  const gallery = Array.isArray(input.images)
    ? input.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : input.image_url
      ? [input.image_url]
      : input.image
        ? [input.image]
        : [];
  const primaryImage = gallery[0] ?? input.image_url ?? input.image ?? null;

  const videoLink = (input.video_url || input.fb_video_url || '').trim() || null;
  const numericPrice = Number(input.price ?? input.selling_price ?? 0);
  const statusVal = input.status === 'draft' ? 'draft' : 'active';
  const skuVal = (input.sku || '').trim() || undefined;
  const warrantyVal = (input.warranty || '').trim() || undefined;
  const soldVal = Math.max(0, Math.floor(Number(input.sold_count ?? 0) || 0));

  const rawCost = input.cost_price ?? input.buying_price ?? null;
  const costVal =
    rawCost !== null && rawCost !== undefined && Number.isFinite(Number(rawCost))
      ? Number(rawCost)
      : null;

  const rawMin = input.min_price ?? null;
  const minVal =
    rawMin !== null && rawMin !== undefined && Number.isFinite(Number(rawMin))
      ? Number(rawMin)
      : null;

  const extraDetailsList: ProductExtraDetail[] = normalizeExtraDetails(
    input.extra_details,
    input.specs
  );
  const specsList = extraDetailsList.map((d) => ({ key: d.label, value: d.value }));
  const cleanTree = normalizeVariantsTree(input.variants_tree, input.variants ?? undefined);

  // Derive legacy colors/sizes cleanly if the seller used Color/Size in the multi-level tree
  let derivedColors: string[] = input.variants?.colors ?? [];
  let derivedSizes: string[] = input.variants?.sizes ?? [];
  if (cleanTree && cleanTree.options.length > 0) {
    const g1 = cleanTree.group_name.trim().toLowerCase();
    if (/color|colour|রং|কালার/.test(g1)) {
      derivedColors = cleanTree.options.map((o) => o.name);
      const l2Set = new Set<string>();
      for (const opt of cleanTree.options) {
        if (/size|সাইজ/.test((opt.sub_group_name || '').toLowerCase())) {
          for (const sub of opt.sub_options || []) l2Set.add(sub.name);
        }
      }
      derivedSizes = Array.from(l2Set);
    } else if (/size|সাইজ/.test(g1)) {
      derivedSizes = cleanTree.options.map((o) => o.name);
    }
  } else {
    derivedColors = [];
    derivedSizes = [];
  }

  let payload: Record<string, unknown> = {
    store_id: storeId,
    title: input.title,
    category: input.category,
    price: numericPrice,
    selling_price: numericPrice,
    original_price: input.original_price ?? null,
    buying_price: costVal,
    cost_price: costVal,
    min_price: minVal,
    stock: Number(input.stock ?? 0),
    status: statusVal,
    sku: skuVal ?? null,
    warranty: warrantyVal ?? null,
    sold_count: soldVal,
    description: input.description ?? null,
    image_url: primaryImage,
    image: primaryImage,
    images: gallery,
    video_url: videoLink,
    fb_video_url: videoLink,
    is_flash_sale: Boolean(input.is_flash_sale),
    variants_tree: cleanTree,
    variants: {
      colors: derivedColors,
      sizes: derivedSizes,
      _gallery: gallery,
      _status: statusVal,
      ...(skuVal ? { _sku: skuVal } : {}),
      ...(warrantyVal ? { _warranty: warrantyVal } : {}),
      ...(soldVal > 0 ? { _sold_count: soldVal } : {}),
      ...(videoLink ? { _video_url: videoLink } : {}),
      ...(input.is_flash_sale ? { _is_flash_sale: true } : {}),
      ...(costVal !== null ? { _cost_price: costVal } : {}),
      ...(minVal !== null ? { _min_price: minVal } : {}),
      ...(extraDetailsList.length > 0 ? { _extra_details: extraDetailsList } : {}),
      ...(cleanTree ? { _variants_tree: cleanTree } : {}),
    },
    extra_details: extraDetailsList,
    specs: specsList,
  };

  for (let attempt = 0; attempt < 26; attempt++) {
    const query = productId
      ? supabase
          .from('products')
          .update(payload)
          .eq('id', productId)
          .eq('store_id', storeId)
          .select()
          .single()
      : supabase.from('products').insert(payload).select().single();

    const { data, error } = await query;
    if (!error) return normalizeProductRow(data as Record<string, unknown>);

    const missing = extractMissingColumn(error);
    if (!missing) throw error;

    const next = { ...payload };
    if (missing === 'video_url') {
      delete next.video_url;
      if (videoLink) next.fb_video_url = videoLink;
      payload = next;
      continue;
    }
    if (missing in next) {
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not save product.');
}

export async function deleteStoreProduct(
  storeId: string,
  productId: string,
  options?: { product?: Partial<ProductRecord> | null; otherProducts?: ProductRecord[] }
): Promise<{ deletedLandingPageIds: string[]; deletedReviewIds: string[] }> {
  let targetProduct = options?.product ?? null;
  if (!targetProduct) {
    const { data: prodRow } = await supabase
      .from('products')
      .select('*')
      .eq('id', productId)
      .eq('store_id', storeId)
      .maybeSingle();
    if (prodRow) {
      targetProduct = normalizeProductRow(prodRow as Record<string, unknown>);
    }
  }

  const sharedOtherUrls = new Set<string>();
  for (const other of options?.otherProducts ?? []) {
    for (const u of collectProductImageUrls(other)) {
      sharedOtherUrls.add(u);
    }
  }

  const deletedLandingPageIds: string[] = [];
  const landingHeroUrls: string[] = [];

  const lpRes = await supabase
    .from('landing_pages')
    .select('id, hero_image')
    .eq('store_id', storeId)
    .eq('product_id', productId);

  if (lpRes.error) {
    if (!isMissingTableError(lpRes.error) && extractMissingColumn(lpRes.error) !== 'product_id') {
      throw lpRes.error;
    }
  } else {
    const lpRows = (lpRes.data as Array<{ id?: string; hero_image?: string | null }>) ?? [];
    for (const lp of lpRows) {
      if (lp.id) deletedLandingPageIds.push(String(lp.id));
      if (lp.hero_image) landingHeroUrls.push(String(lp.hero_image));
    }
    if (deletedLandingPageIds.length > 0) {
      const { error: lpDelErr } = await supabase
        .from('landing_pages')
        .delete()
        .eq('store_id', storeId)
        .eq('product_id', productId);
      if (lpDelErr && !isMissingTableError(lpDelErr)) throw lpDelErr;
    }
  }

  const deletedReviewIds: string[] = [];
  const reviewMediaUrls: string[] = [];
  const revRes = await supabase
    .from('reviews')
    .select('*')
    .eq('store_id', storeId)
    .eq('product_id', productId);

  if (revRes.error) {
    if (!isMissingTableError(revRes.error) && extractMissingColumn(revRes.error) !== 'product_id') {
      throw revRes.error;
    }
  } else {
    const revRows = (revRes.data as Record<string, unknown>[]) ?? [];
    for (const rev of revRows) {
      if (rev.id) deletedReviewIds.push(String(rev.id));
      reviewMediaUrls.push(
        ...parsePhotoArray(rev.media_urls),
        ...parsePhotoArray(rev.photos),
        ...parsePhotoArray(rev.images)
      );
    }
    if (reviewMediaUrls.length > 0) {
      await deleteStorageFilesByUrls(reviewMediaUrls);
    }
    if (deletedReviewIds.length > 0) {
      const { error: revDelErr } = await supabase
        .from('reviews')
        .delete()
        .eq('store_id', storeId)
        .eq('product_id', productId);
      if (revDelErr && !isMissingTableError(revDelErr)) throw revDelErr;
    }
  }

  const productUrls = collectProductImageUrls(targetProduct);
  const deletableUrls = [...productUrls, ...landingHeroUrls].filter(
    (u) => !sharedOtherUrls.has(u)
  );
  if (deletableUrls.length > 0) {
    await deleteStorageFilesByUrls(deletableUrls);
  }

  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('store_id', storeId);

  if (error) throw error;

  return { deletedLandingPageIds, deletedReviewIds };
}

export async function fetchStoreOrders(storeId: string): Promise<OrderRecord[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ((data as Record<string, unknown>[]) ?? []).map(normalizeOrderRow);
}

export interface CreateOrderInput {
  order_number?: string;
  order_code?: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  division: string;
  district: string;
  upazila: string;
  delivery_division?: string | null;
  delivery_district?: string | null;
  delivery_upazila?: string | null;
  delivery_zone_label?: string | null;
  address_detail: string;
  delivery_address?: string | Record<string, unknown>;
  items: OrderItem[];
  subtotal?: number;
  total_amount: number;
  grand_total?: number;
  delivery_charge: number;
  discount_amount: number;
  discount_percent?: number;
  tax_amount?: number;
  vat_percent?: number;
  vat_amount?: number;
  paid_amount?: number | null;
  due_amount?: number | null;
  payment_status?: string | null;
  payment_category?: string | null;
  payment_provider?: string | null;
  payment_method: string;
  trx_id?: string | null;
  sender_phone?: string | null;
  status?: OrderStatus;
  order_source?: string | null;
  notes?: string | null;
  seller_notes?: string | null;
  created_at?: string;
}

export async function createStoreOrder(
  storeId: string,
  input: CreateOrderInput
): Promise<OrderRecord> {
  const orderCode =
    input.order_code || input.order_number || `VX-${Date.now().toString().slice(-6)}`;
  const grandTotal = Number(input.grand_total ?? input.total_amount ?? 0);
  const deliveryCharge = Number(input.delivery_charge ?? 0);
  const discountAmount = Number(input.discount_amount ?? 0);
  const discountPercent = Number(input.discount_percent ?? 0);
  const vatAmount = Number(input.vat_amount ?? input.tax_amount ?? 0);
  const vatPercent = Number(input.vat_percent ?? 0);
  const taxAmount = vatAmount;
  const subtotal = Number(
    input.subtotal ?? Math.max(0, grandTotal - deliveryCharge - taxAmount + discountAmount)
  );
  const cleanNotes = (input.seller_notes ?? input.notes ?? '').trim() || null;
  const cleanDiv = (input.delivery_division ?? input.division ?? '').trim();
  const cleanDist = (input.delivery_district ?? input.district ?? '').trim();
  const cleanUpz = (input.delivery_upazila ?? input.upazila ?? '').trim();
  const cleanZoneLabel = (input.delivery_zone_label ?? '').trim() || null;

  const addressObj = {
    customer_name: input.customer_name.trim(),
    customer_phone: input.customer_phone.trim(),
    customer_email: input.customer_email?.trim() || null,
    division: cleanDiv,
    district: cleanDist,
    upazila: cleanUpz,
    delivery_division: cleanDiv || null,
    delivery_district: cleanDist || null,
    delivery_upazila: cleanUpz || null,
    delivery_zone_label: cleanZoneLabel,
    address_detail: input.address_detail.trim(),
    ...(input.order_source ? { order_source: input.order_source } : {}),
    ...(input.payment_category ? { payment_category: input.payment_category } : {}),
    ...(input.payment_provider ? { payment_provider: input.payment_provider } : {}),
    ...(input.payment_status ? { payment_status: input.payment_status } : {}),
    ...(input.paid_amount != null ? { paid_amount: input.paid_amount } : {}),
    ...(input.due_amount != null ? { due_amount: input.due_amount } : {}),
    ...(discountPercent > 0 ? { discount_percent: discountPercent } : {}),
    ...(vatPercent > 0 ? { vat_percent: vatPercent } : {}),
    ...(vatAmount > 0 ? { vat_amount: vatAmount, tax_amount: vatAmount } : {}),
    ...(cleanNotes ? { notes: cleanNotes, seller_notes: cleanNotes } : {}),
  };
  const formattedAddress =
    typeof input.delivery_address === 'string'
      ? input.delivery_address
      : [input.address_detail.trim(), cleanUpz, cleanDist, cleanDiv]
          .filter(Boolean)
          .join(', ');

  let payload: Record<string, unknown> = {
    store_id: storeId,
    order_code: orderCode,
    order_number: orderCode,
    customer_name: input.customer_name.trim(),
    customer_phone: input.customer_phone.trim(),
    ...(input.customer_email?.trim() ? { customer_email: input.customer_email.trim() } : {}),
    division: input.division,
    district: input.district,
    upazila: input.upazila,
    ...(cleanDiv ? { delivery_division: cleanDiv } : {}),
    ...(cleanDist ? { delivery_district: cleanDist } : {}),
    ...(cleanUpz ? { delivery_upazila: cleanUpz } : {}),
    ...(cleanZoneLabel ? { delivery_zone_label: cleanZoneLabel } : {}),
    address_detail: input.address_detail.trim(),
    delivery_address:
      input.delivery_address !== undefined ? input.delivery_address : formattedAddress,
    items: input.items,
    subtotal,
    delivery_charge: deliveryCharge,
    discount_amount: discountAmount,
    ...(discountPercent > 0 ? { discount_percent: discountPercent } : {}),
    ...(vatPercent > 0 ? { vat_percent: vatPercent } : {}),
    ...(vatAmount > 0 ? { vat_amount: vatAmount, tax_amount: vatAmount } : {}),
    ...(input.paid_amount != null ? { paid_amount: input.paid_amount } : {}),
    ...(input.due_amount != null ? { due_amount: input.due_amount } : {}),
    ...(input.payment_status ? { payment_status: input.payment_status } : {}),
    ...(input.payment_category ? { payment_category: input.payment_category } : {}),
    ...(input.payment_provider ? { payment_provider: input.payment_provider } : {}),
    grand_total: grandTotal,
    total_amount: grandTotal,
    payment_method: input.payment_method,
    trx_id: input.trx_id?.trim() || null,
    sender_phone: input.sender_phone?.trim() || null,
    status: input.status || 'pending_12h',
    ...(input.order_source ? { order_source: input.order_source } : {}),
    ...(cleanNotes ? { notes: cleanNotes, seller_notes: cleanNotes } : {}),
    ...(input.created_at ? { created_at: input.created_at } : {}),
  };

  let triedCapitalStatus = false;

  for (let attempt = 0; attempt < 45; attempt++) {
    const { data, error } = await supabase
      .from('orders')
      .insert(payload)
      .select()
      .single();

    if (!error) {
      const normalized = normalizeOrderRow(data as Record<string, unknown>);
      return {
        ...normalized,
        order_source: normalized.order_source ?? input.order_source ?? null,
        customer_email: normalized.customer_email ?? input.customer_email?.trim() ?? null,
        delivery_division: normalized.delivery_division ?? (cleanDiv || null),
        delivery_district: normalized.delivery_district ?? (cleanDist || null),
        delivery_upazila: normalized.delivery_upazila ?? (cleanUpz || null),
        delivery_zone_label: normalized.delivery_zone_label ?? cleanZoneLabel,
        discount_percent: normalized.discount_percent ?? (discountPercent > 0 ? discountPercent : null),
        vat_percent: normalized.vat_percent ?? (vatPercent > 0 ? vatPercent : null),
        vat_amount: normalized.vat_amount || vatAmount,
        tax_amount: normalized.tax_amount || taxAmount,
        paid_amount: normalized.paid_amount ?? input.paid_amount ?? null,
        due_amount: normalized.due_amount ?? input.due_amount ?? null,
        payment_status: normalized.payment_status ?? input.payment_status ?? null,
        payment_category: normalized.payment_category ?? input.payment_category ?? null,
        payment_provider: normalized.payment_provider ?? input.payment_provider ?? null,
        notes: normalized.notes ?? cleanNotes,
        seller_notes: normalized.seller_notes ?? cleanNotes,
      };
    }

    // If `delivery_address` is JSONB and rejected a plain string, retry with structured object
    if (
      (error.code === '22P02' || /invalid input syntax for type json/i.test(error.message || '')) &&
      typeof payload.delivery_address === 'string'
    ) {
      payload = { ...payload, delivery_address: addressObj };
      continue;
    }

    // If `status` hits a check constraint / enum requiring Title Case (e.g. 'Delivered', 'Confirmed')
    if (
      !triedCapitalStatus &&
      typeof payload.status === 'string' &&
      !/json/i.test(error.message || '') &&
      (error.code === '23514' ||
        error.code === '22P02' ||
        /check constraint|enum/i.test(error.message || ''))
    ) {
      triedCapitalStatus = true;
      const rawStatus = payload.status;
      const capitalized =
        rawStatus === 'pending_12h'
          ? 'Pending'
          : rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
      payload = { ...payload, status: capitalized };
      continue;
    }

    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not place order.');
}

export async function decrementStoreProductsStock(
  storeId: string,
  orderedItems: Array<{ productId: string; quantity: number }>,
  currentProducts: ProductRecord[]
): Promise<ProductRecord[]> {
  const qtyById = new Map<string, number>();
  for (const item of orderedItems) {
    if (!item.productId || item.quantity <= 0) continue;
    qtyById.set(item.productId, (qtyById.get(item.productId) || 0) + item.quantity);
  }
  if (qtyById.size === 0) return currentProducts;

  const updatedMap = new Map<string, ProductRecord>();

  await Promise.all(
    Array.from(qtyById.entries()).map(async ([productId, qty]) => {
      const localProd = currentProducts.find((p) => p.id === productId);
      let baseStock = Number(localProd?.stock ?? 0);

      try {
        const { data: latestRow } = await supabase
          .from('products')
          .select('stock')
          .eq('id', productId)
          .eq('store_id', storeId)
          .maybeSingle();

        if (latestRow && typeof latestRow.stock !== 'undefined' && latestRow.stock !== null) {
          baseStock = Number(latestRow.stock);
        }
      } catch {
        // Fallback to local stock if pre-read fails
      }

      const nextStock = Math.max(0, baseStock - qty);

      try {
        const { data, error } = await supabase
          .from('products')
          .update({ stock: nextStock })
          .eq('id', productId)
          .eq('store_id', storeId)
          .select()
          .single();

        if (!error && data) {
          updatedMap.set(productId, normalizeProductRow(data as Record<string, unknown>));
          return;
        }
      } catch {
        // Fallback to optimistic local update below
      }

      if (localProd) {
        updatedMap.set(productId, { ...localProd, stock: nextStock });
      }
    })
  );

  return currentProducts.map((p) => updatedMap.get(p.id) ?? p);
}

export async function updateOrderStatus(
  storeId: string,
  orderId: string,
  status: OrderStatus
): Promise<OrderRecord> {
  const { data, error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId)
    .eq('store_id', storeId)
    .select()
    .single();

  if (error) throw error;
  return normalizeOrderRow(data as Record<string, unknown>);
}

/**
 * Atomically transitions an expired Pending (12h) order to Confirmed.
 * Only returns the updated row if this call actually performed the transition,
 * preventing duplicate customer notifications/messages across concurrent tabs.
 */
export async function autoConfirmPendingOrder(
  storeId: string,
  orderId: string
): Promise<OrderRecord | null> {
  const pendingStatuses = ['pending', 'Pending', 'pending_12h', 'Pending (12h)'];
  const firstAttempt = await supabase
    .from('orders')
    .update({ status: 'Confirmed' })
    .eq('id', orderId)
    .eq('store_id', storeId)
    .in('status', pendingStatuses)
    .select();

  if (!firstAttempt.error) {
    if (Array.isArray(firstAttempt.data) && firstAttempt.data.length > 0) {
      return normalizeOrderRow(firstAttempt.data[0] as Record<string, unknown>);
    }
    return null;
  }

  if (
    firstAttempt.error.code === '23514' ||
    firstAttempt.error.code === '22P02' ||
    /check constraint|enum/i.test(firstAttempt.error.message || '')
  ) {
    const fallbackAttempt = await supabase
      .from('orders')
      .update({ status: 'confirmed' })
      .eq('id', orderId)
      .eq('store_id', storeId)
      .in('status', pendingStatuses)
      .select();

    if (fallbackAttempt.error) throw fallbackAttempt.error;
    if (Array.isArray(fallbackAttempt.data) && fallbackAttempt.data.length > 0) {
      return normalizeOrderRow(fallbackAttempt.data[0] as Record<string, unknown>);
    }
    return null;
  }

  throw firstAttempt.error;
}

export async function deleteStoreOrder(
  storeId: string,
  orderId: string,
  order?: Partial<OrderRecord> | null
): Promise<{ deletedReturnRequestIds: string[] }> {
  const deletedReturnRequestIds: string[] = [];

  const retRes = await supabase
    .from('return_requests')
    .select('*')
    .eq('store_id', storeId);

  if (retRes.error) {
    if (!isMissingTableError(retRes.error)) throw retRes.error;
  } else {
    const orderCodeClean = String(order?.order_code || order?.order_number || '')
      .trim()
      .toLowerCase();
    const matchedRows = ((retRes.data as Record<string, unknown>[]) ?? []).filter((row) => {
      if (row.order_id && String(row.order_id) === orderId) return true;
      const reqOrderNum = String(row.order_number || row.order_code || '')
        .trim()
        .toLowerCase();
      return Boolean(orderCodeClean && reqOrderNum && reqOrderNum === orderCodeClean);
    });

    if (matchedRows.length > 0) {
      const proofUrls: string[] = [];
      for (const row of matchedRows) {
        if (row.id) deletedReturnRequestIds.push(String(row.id));
        proofUrls.push(
          ...parsePhotoArray(row.photos),
          ...parsePhotoArray(row.proof_images),
          ...parsePhotoArray(row.images),
          ...parsePhotoArray(row.photo_urls),
          ...parsePhotoArray(row.evidence_photos)
        );
      }

      if (proofUrls.length > 0) {
        await deleteStorageFilesByUrls(proofUrls);
      }

      const { error: delReqErr } = await supabase
        .from('return_requests')
        .delete()
        .eq('store_id', storeId)
        .in('id', deletedReturnRequestIds);

      if (delReqErr && !isMissingTableError(delReqErr)) throw delReqErr;
    }
  }

  const { error } = await supabase
    .from('orders')
    .delete()
    .eq('id', orderId)
    .eq('store_id', storeId);

  if (error) throw error;
  return { deletedReturnRequestIds };
}

export function normalizeReviewRow(raw: Record<string, unknown>): ReviewRecord {
  const row = raw as unknown as ReviewRecord;
  const productTitle =
    row.product_name || row.product_title ? String(row.product_name || row.product_title) : null;
  const replyDate =
    row.replied_at || row.seller_reply_date
      ? String(row.replied_at || row.seller_reply_date)
      : null;

  return {
    ...row,
    product_title: productTitle,
    product_name: productTitle,
    product_image: row.product_image ? String(row.product_image) : null,
    seller_reply_date: replyDate,
    replied_at: replyDate,
    hidden_from_seller: Boolean(row.hidden_from_seller),
  };
}

export async function fetchStoreReviews(storeId: string): Promise<ReviewRecord[]> {
  const filtered = await supabase
    .from('reviews')
    .select('*')
    .eq('store_id', storeId)
    .or('hidden_from_seller.is.null,hidden_from_seller.eq.false')
    .order('created_at', { ascending: false });

  if (!filtered.error) {
    return ((filtered.data as Record<string, unknown>[]) ?? [])
      .filter((r) => r.hidden_from_seller !== true)
      .map(normalizeReviewRow);
  }

  // Graceful fallback if hidden_from_seller column does not exist yet in older DB
  const missing = extractMissingColumn(filtered.error);
  if (missing === 'hidden_from_seller' || /hidden_from_seller/i.test(filtered.error.message || '')) {
    const fallback = await supabase
      .from('reviews')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false });

    if (fallback.error) throw fallback.error;
    return ((fallback.data as Record<string, unknown>[]) ?? [])
      .filter((r) => r.hidden_from_seller !== true)
      .map(normalizeReviewRow);
  }

  throw filtered.error;
}

export async function createStoreReview(
  storeId: string,
  input: {
    product_id?: string | null;
    product_title?: string | null;
    customer_name: string;
    rating: number;
    comment: string;
    seller_reply?: string | null;
    seller_reply_date?: string | null;
    created_at?: string;
  }
): Promise<ReviewRecord> {
  let payload: Record<string, unknown> = {
    store_id: storeId,
    product_id: input.product_id ?? null,
    product_title: input.product_title ?? null,
    customer_name: input.customer_name.trim(),
    rating: input.rating,
    comment: input.comment.trim(),
    seller_reply: input.seller_reply ? input.seller_reply.trim() : null,
    ...(input.seller_reply_date ? { seller_reply_date: input.seller_reply_date } : {}),
    ...(input.created_at ? { created_at: input.created_at } : {}),
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const { data, error } = await supabase
      .from('reviews')
      .insert(payload)
      .select()
      .single();

    if (!error) return normalizeReviewRow(data as Record<string, unknown>);
    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not submit review.');
}

export async function saveSellerReviewReply(
  storeId: string,
  reviewId: string,
  replyText: string
): Promise<ReviewRecord> {
  const nowIso = new Date().toISOString();
  let payload: Record<string, unknown> = {
    seller_reply: replyText.trim(),
    replied_at: nowIso,
    seller_reply_date: nowIso,
  };

  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await supabase
      .from('reviews')
      .update(payload)
      .eq('id', reviewId)
      .eq('store_id', storeId)
      .select()
      .single();

    if (!error) return normalizeReviewRow(data as Record<string, unknown>);
    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not save review reply.');
}

export async function insertCustomerStoreNotification(input: {
  store_id: string;
  customer_phone?: string | null;
  customer_name?: string | null;
  order_id?: string | null;
  title: string;
  message: string;
  type?: 'order' | 'review_reply' | 'seller_manual' | string;
  source?: 'auto_order' | 'seller_manual' | 'system' | string;
  throwOnError?: boolean;
}): Promise<boolean> {
  let payload: Record<string, unknown> = {
    store_id: input.store_id,
    customer_phone: input.customer_phone?.trim() || null,
    ...(input.customer_name?.trim() ? { customer_name: input.customer_name.trim() } : {}),
    ...(input.order_id ? { order_id: input.order_id } : {}),
    title: input.title.trim(),
    message: input.message.trim(),
    type: input.type || 'order',
    ...(input.source ? { source: input.source } : {}),
    is_read: false,
  };

  for (let attempt = 0; attempt < 12; attempt++) {
    const { error } = await supabase.from('store_notifications').insert(payload);
    if (!error) return true;
    if (isMissingTableError(error)) {
      if (input.throwOnError) throw error;
      return false;
    }

    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    if (input.throwOnError) throw error;
    return false;
  }
  return false;
}

export async function deleteStoreReview(storeId: string, reviewId: string): Promise<void> {
  // NEVER hard-delete customer reviews from the reviews table — only hide from seller panel
  const { error } = await supabase
    .from('reviews')
    .update({ hidden_from_seller: true })
    .eq('id', reviewId)
    .eq('store_id', storeId);

  if (error) throw error;
}

function normalizeSellerNotificationRow(raw: Record<string, unknown>): NotificationRecord {
  return {
    id: String(raw.id || ''),
    store_id: String(raw.store_id || ''),
    title: String(raw.title || '').trim() || 'Notification',
    message: String(raw.message ?? raw.body ?? raw.content ?? '').trim(),
    type: raw.type ? String(raw.type) : 'new_orders',
    is_read: Boolean(raw.is_read ?? raw.read ?? false),
    created_at: String(raw.created_at || new Date().toISOString()),
  };
}

export async function fetchStoreNotifications(storeId: string): Promise<NotificationRecord[]> {
  const merged = new Map<string, NotificationRecord>();

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error && !isMissingTableError(error)) throw error;
  for (const row of (data as Record<string, unknown>[]) ?? []) {
    const norm = normalizeSellerNotificationRow(row);
    if (norm.id) merged.set(norm.id, norm);
  }

  // Also include seller/store-wide alerts from store_notifications (customer_phone IS NULL)
  const storeNotifRes = await supabase
    .from('store_notifications')
    .select('*')
    .eq('store_id', storeId)
    .is('customer_phone', null)
    .order('created_at', { ascending: false })
    .limit(40);

  if (!storeNotifRes.error) {
    for (const row of (storeNotifRes.data as Record<string, unknown>[]) ?? []) {
      const norm = normalizeSellerNotificationRow(row);
      if (norm.id && !merged.has(norm.id)) merged.set(norm.id, norm);
    }
  } else if (extractMissingColumn(storeNotifRes.error) === 'customer_phone') {
    const fallbackRes = await supabase
      .from('store_notifications')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(40);
    if (!fallbackRes.error) {
      for (const row of (fallbackRes.data as Record<string, unknown>[]) ?? []) {
        const norm = normalizeSellerNotificationRow(row);
        if (norm.id && !merged.has(norm.id)) merged.set(norm.id, norm);
      }
    }
  }

  return Array.from(merged.values())
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 50);
}

export async function insertSellerNotificationRecord(input: {
  store_id: string;
  title: string;
  message: string;
  type?: string;
}): Promise<NotificationRecord | null> {
  let payload: Record<string, unknown> = {
    store_id: input.store_id,
    title: input.title.trim(),
    message: input.message.trim(),
    type: input.type || 'new_orders',
    is_read: false,
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await supabase
      .from('notifications')
      .insert(payload)
      .select()
      .single();

    if (!error && data) return normalizeSellerNotificationRow(data as Record<string, unknown>);
    if (isMissingTableError(error)) return null;

    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    return null;
  }
  return null;
}

export async function markNotificationRead(
  storeId: string,
  notificationId: string
): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('store_id', storeId);

  if (error && extractMissingColumn(error) === 'is_read') {
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', notificationId)
      .eq('store_id', storeId);
  }

  const { error: storeNotifErr } = await supabase
    .from('store_notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('store_id', storeId);

  if (storeNotifErr && extractMissingColumn(storeNotifErr) === 'is_read') {
    await supabase
      .from('store_notifications')
      .update({ read: true })
      .eq('id', notificationId)
      .eq('store_id', storeId);
  }
}

export async function markAllStoreNotificationsRead(storeId: string): Promise<void> {
  const { error: notifErr } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('store_id', storeId)
    .eq('is_read', false);

  if (notifErr && extractMissingColumn(notifErr) === 'is_read') {
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('store_id', storeId)
      .eq('read', false);
  }

  // Also clear store-wide announcements in store_notifications without wiping customer-specific order alerts
  const { error: storeNotifErr } = await supabase
    .from('store_notifications')
    .update({ is_read: true })
    .eq('store_id', storeId)
    .is('customer_phone', null)
    .eq('is_read', false);

  if (storeNotifErr) {
    const missing = extractMissingColumn(storeNotifErr);
    if (missing === 'is_read') {
      await supabase
        .from('store_notifications')
        .update({ read: true })
        .eq('store_id', storeId)
        .is('customer_phone', null)
        .eq('read', false);
    } else if (missing === 'customer_phone') {
      await supabase
        .from('store_notifications')
        .update({ is_read: true })
        .eq('store_id', storeId)
        .eq('is_read', false);
    }
  }
}

export async function deleteStoreNotifications(
  storeId: string,
  notificationIds: string[]
): Promise<void> {
  const dbIds = notificationIds.filter(
    (id) =>
      !id.startsWith('live-') &&
      !id.startsWith('order-') &&
      !id.startsWith('review-') &&
      !id.startsWith('msg-') &&
      !id.startsWith('ret-') &&
      !id.startsWith('auto-confirm-')
  );
  if (dbIds.length === 0) return;

  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('store_id', storeId)
    .in('id', dbIds);

  if (error && !isMissingTableError(error)) throw error;

  const { error: storeNotifErr } = await supabase
    .from('store_notifications')
    .delete()
    .eq('store_id', storeId)
    .in('id', dbIds);

  if (storeNotifErr && !isMissingTableError(storeNotifErr)) throw storeNotifErr;
}

export async function clearReadStoreNotifications(storeId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('store_id', storeId)
    .eq('is_read', true);

  if (error && !isMissingTableError(error)) {
    if (extractMissingColumn(error) === 'is_read') {
      const fallback = await supabase
        .from('notifications')
        .delete()
        .eq('store_id', storeId)
        .eq('read', true);
      if (fallback.error && !isMissingTableError(fallback.error)) throw fallback.error;
    } else {
      throw error;
    }
  }

  const { error: storeNotifErr } = await supabase
    .from('store_notifications')
    .delete()
    .eq('store_id', storeId)
    .is('customer_phone', null)
    .eq('is_read', true);

  if (storeNotifErr && !isMissingTableError(storeNotifErr)) {
    const missing = extractMissingColumn(storeNotifErr);
    if (missing === 'is_read') {
      await supabase
        .from('store_notifications')
        .delete()
        .eq('store_id', storeId)
        .is('customer_phone', null)
        .eq('read', true);
    } else if (missing === 'customer_phone') {
      await supabase
        .from('store_notifications')
        .delete()
        .eq('store_id', storeId)
        .eq('is_read', true);
    } else {
      throw storeNotifErr;
    }
  }
}

export async function clearAllStoreNotifications(storeId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('store_id', storeId);

  if (error && !isMissingTableError(error)) throw error;

  const { error: storeNotifErr } = await supabase
    .from('store_notifications')
    .delete()
    .eq('store_id', storeId)
    .is('customer_phone', null);

  if (storeNotifErr && !isMissingTableError(storeNotifErr)) {
    if (extractMissingColumn(storeNotifErr) === 'customer_phone') {
      const fallback = await supabase
        .from('store_notifications')
        .delete()
        .eq('store_id', storeId);
      if (fallback.error && !isMissingTableError(fallback.error)) throw fallback.error;
    } else {
      throw storeNotifErr;
    }
  }
}

// ============================================================================
// STORE MESSAGES (Real-time bidirectional Customer <-> Seller sync)
// ============================================================================

export function normalizeStoreMessageRow(raw: Record<string, unknown>): StoreMessageRecord {
  const rawSender = String(
    raw.sender_role ?? raw.sender_type ?? raw.sender ?? raw.direction ?? raw.role ?? ''
  )
    .trim()
    .toLowerCase();
  const isSeller =
    raw.is_from_seller === true ||
    rawSender === 'seller' ||
    rawSender === 'admin' ||
    rawSender === 'merchant' ||
    rawSender === 'store' ||
    rawSender === 'outbound';

  return {
    id: String(raw.id || ''),
    store_id: String(raw.store_id || ''),
    customer_id: raw.customer_id ? String(raw.customer_id) : null,
    customer_name:
      String(raw.customer_name || raw.sender_name || raw.name || '').trim() || 'Customer',
    customer_phone:
      raw.customer_phone || raw.phone || raw.sender_phone
        ? String(raw.customer_phone || raw.phone || raw.sender_phone)
        : null,
    customer_email:
      raw.customer_email || raw.email ? String(raw.customer_email || raw.email) : null,
    subject: raw.subject ? String(raw.subject) : null,
    message: String(raw.message ?? raw.body ?? raw.content ?? raw.text ?? '').trim(),
    sender_type: isSeller ? 'seller' : 'customer',
    seller_reply:
      raw.seller_reply || raw.reply ? String(raw.seller_reply || raw.reply) : null,
    seller_reply_at:
      raw.seller_reply_at || raw.replied_at
        ? String(raw.seller_reply_at || raw.replied_at)
        : null,
    is_read: Boolean(raw.is_read ?? raw.read ?? isSeller),
    product_id: raw.product_id ? String(raw.product_id) : null,
    product_title: raw.product_title ? String(raw.product_title) : null,
    order_id: raw.order_id ? String(raw.order_id) : null,
    created_at: String(raw.created_at || new Date().toISOString()),
    has_seller_reply_col: 'seller_reply' in raw,
    has_sender_type_col:
      'sender_role' in raw ||
      'sender_type' in raw ||
      'sender' in raw ||
      'is_from_seller' in raw ||
      'direction' in raw,
  };
}

export async function fetchStoreMessages(
  storeId: string
): Promise<{ messages: StoreMessageRecord[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('store_messages')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    if (isMissingTableError(error)) {
      return { messages: [], tableMissing: true };
    }
    throw error;
  }

  return {
    messages: ((data as Record<string, unknown>[]) ?? []).map(normalizeStoreMessageRow),
    tableMissing: false,
  };
}

export async function markStoreMessagesRead(
  storeId: string,
  messageIds: string[]
): Promise<void> {
  const ids = Array.from(new Set(messageIds.filter(Boolean)));
  if (ids.length === 0) return;

  const { error } = await supabase
    .from('store_messages')
    .update({ is_read: true })
    .eq('store_id', storeId)
    .in('id', ids);

  if (!error || isMissingTableError(error)) return;

  const missing = extractMissingColumn(error);
  if (missing === 'is_read') {
    const { error: readColErr } = await supabase
      .from('store_messages')
      .update({ read: true })
      .eq('store_id', storeId)
      .in('id', ids);
    if (readColErr && !isMissingTableError(readColErr) && !extractMissingColumn(readColErr)) {
      throw readColErr;
    }
    return;
  }

  if (!missing) {
    throw error;
  }
}

export async function markStoreMessageRead(storeId: string, messageId: string): Promise<void> {
  await markStoreMessagesRead(storeId, [messageId]);
}

export async function sendSellerMessageReply(
  storeId: string,
  targetMessage: StoreMessageRecord,
  replyText: string
): Promise<{ mode: 'updated' | 'inserted'; record: StoreMessageRecord }> {
  const cleanReply = replyText.trim();
  const nowIso = new Date().toISOString();

  // If the schema uses single-row inquiry with seller_reply column and no sender_type column, update inline
  if (targetMessage.has_seller_reply_col && !targetMessage.has_sender_type_col) {
    let updatePayload: Record<string, unknown> = {
      seller_reply: cleanReply,
      seller_reply_at: nowIso,
      is_read: true,
    };

    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await supabase
        .from('store_messages')
        .update(updatePayload)
        .eq('id', targetMessage.id)
        .eq('store_id', storeId)
        .select()
        .single();

      if (!error) {
        return {
          mode: 'updated',
          record: normalizeStoreMessageRow(data as Record<string, unknown>),
        };
      }
      const missing = extractMissingColumn(error);
      if (missing && missing in updatePayload) {
        const next = { ...updatePayload };
        delete next[missing];
        updatePayload = next;
        continue;
      }
      throw error;
    }
  }

  // Otherwise insert a seller message row (and gracefully fall back to updating seller_reply if schema is single-row)
  let insertPayload: Record<string, unknown> = {
    store_id: storeId,
    customer_id: targetMessage.customer_id ?? null,
    customer_name: targetMessage.customer_name,
    customer_phone: targetMessage.customer_phone ?? null,
    customer_email: targetMessage.customer_email ?? null,
    subject: targetMessage.subject ?? null,
    message: cleanReply,
    body: cleanReply,
    sender_role: 'seller',
    sender_type: 'seller',
    sender: 'seller',
    is_from_seller: true,
    is_read: true,
    product_id: targetMessage.product_id ?? null,
    product_title: targetMessage.product_title ?? null,
    order_id: targetMessage.order_id ?? null,
  };

  let shouldFallbackToInlineUpdate = false;

  for (let attempt = 0; attempt < 18; attempt++) {
    if (
      !('sender_role' in insertPayload) &&
      !('sender_type' in insertPayload) &&
      !('sender' in insertPayload) &&
      !('is_from_seller' in insertPayload)
    ) {
      shouldFallbackToInlineUpdate = true;
      break;
    }

    const { data, error } = await supabase
      .from('store_messages')
      .insert(insertPayload)
      .select()
      .single();

    if (!error) {
      if (!targetMessage.is_read) {
        markStoreMessageRead(storeId, targetMessage.id).catch(() => {});
      }
      return {
        mode: 'inserted',
        record: normalizeStoreMessageRow(data as Record<string, unknown>),
      };
    }

    const missing = extractMissingColumn(error);
    if (!missing) throw error;

    if (missing === 'message' && 'body' in insertPayload) {
      const next = { ...insertPayload };
      delete next.message;
      insertPayload = next;
      continue;
    }
    if (missing === 'body' && 'message' in insertPayload) {
      const next = { ...insertPayload };
      delete next.body;
      insertPayload = next;
      continue;
    }
    if (missing in insertPayload) {
      const next = { ...insertPayload };
      delete next[missing];
      insertPayload = next;
      continue;
    }
    throw error;
  }

  if (shouldFallbackToInlineUpdate) {
    let fallbackPayload: Record<string, unknown> = {
      seller_reply: cleanReply,
      seller_reply_at: nowIso,
      is_read: true,
    };
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await supabase
        .from('store_messages')
        .update(fallbackPayload)
        .eq('id', targetMessage.id)
        .eq('store_id', storeId)
        .select()
        .single();
      if (!error) {
        return {
          mode: 'updated',
          record: normalizeStoreMessageRow(data as Record<string, unknown>),
        };
      }
      const missing = extractMissingColumn(error);
      if (missing && missing in fallbackPayload) {
        const next = { ...fallbackPayload };
        delete next[missing];
        fallbackPayload = next;
        continue;
      }
      throw error;
    }
  }

  throw new Error('Could not send reply.');
}

export async function deleteStoreMessagesByIds(
  storeId: string,
  messageIds: string[]
): Promise<void> {
  const cleanIds = Array.from(new Set(messageIds.filter(Boolean)));
  if (cleanIds.length === 0) return;

  const { error } = await supabase
    .from('store_messages')
    .delete()
    .eq('store_id', storeId)
    .in('id', cleanIds);

  if (error) throw error;
}

/**
 * Inserts an automated seller message into `store_messages` (non-blocking if table/columns differ).
 */
export async function insertAutomatedSellerOrderMessage(input: {
  store_id: string;
  customer_name: string;
  customer_phone?: string | null;
  order_id?: string | null;
  message: string;
}): Promise<StoreMessageRecord | null> {
  const cleanMsg = input.message.trim();
  let payload: Record<string, unknown> = {
    store_id: input.store_id,
    customer_name: input.customer_name.trim() || 'Customer',
    customer_phone: input.customer_phone?.trim() || null,
    order_id: input.order_id ?? null,
    sender_role: 'seller',
    sender_type: 'seller',
    sender: 'seller',
    is_from_seller: true,
    message: cleanMsg,
    body: cleanMsg,
    is_read: true,
  };

  for (let attempt = 0; attempt < 16; attempt++) {
    const { data, error } = await supabase
      .from('store_messages')
      .insert(payload)
      .select()
      .single();

    if (!error && data) {
      return normalizeStoreMessageRow(data as Record<string, unknown>);
    }
    if (isMissingTableError(error)) return null;

    const missing = extractMissingColumn(error);
    if (!missing) return null;

    if (missing === 'message' && 'body' in payload) {
      const next = { ...payload };
      delete next.message;
      payload = next;
      continue;
    }
    if (missing === 'body' && 'message' in payload) {
      const next = { ...payload };
      delete next.body;
      payload = next;
      continue;
    }
    if (missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    return null;
  }

  return null;
}

// ============================================================================
// PRIVACY-SAFE CUSTOMERS DIRECTORY (`store_customers`)
// Strict privacy: NEVER uses select('*') and NEVER fetches or returns
// passwords, OTPs, verification codes, or auth tokens.
// ============================================================================

const PRIMARY_CUSTOMER_SELECT_COLUMNS = [
  'id',
  'store_id',
  'full_name',
  'phone',
  'email',
  'district',
  'address',
  'saved_addresses',
  'created_at',
] as const;

function normalizeSavedAddresses(raw: unknown): Array<string | StoreCustomerAddress> {
  if (!raw) return [];
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        if (trimmed) list = [trimmed];
      }
    } else if (trimmed) {
      list = [trimmed];
    }
  } else if (typeof raw === 'object') {
    list = [raw];
  }

  return list.filter(
    (entry): entry is string | StoreCustomerAddress =>
      (typeof entry === 'string' && entry.trim().length > 0) ||
      (Boolean(entry) && typeof entry === 'object')
  );
}

function normalizeCustomerRow(raw: Record<string, unknown>): StoreCustomerRecord {
  const fullName = String(raw.full_name || raw.name || '').trim() || 'Customer';
  const phone = String(raw.phone || raw.customer_phone || '').trim();
  const savedAddresses = normalizeSavedAddresses(raw.saved_addresses);

  return {
    id: String(raw.id || ''),
    store_id: String(raw.store_id || ''),
    full_name: fullName,
    phone,
    email: raw.email ? String(raw.email).trim() : null,
    district: raw.district ? String(raw.district).trim() : null,
    address: raw.address ? String(raw.address).trim() : null,
    saved_addresses: savedAddresses,
    created_at: String(raw.created_at || new Date().toISOString()),
  };
}

export async function fetchStoreCustomers(
  storeId: string
): Promise<{ customers: StoreCustomerRecord[]; tableMissing: boolean }> {
  let columns: string[] = [...PRIMARY_CUSTOMER_SELECT_COLUMNS];
  const triedFallbackCols = new Set<string>();

  for (let attempt = 0; attempt < PRIMARY_CUSTOMER_SELECT_COLUMNS.length + 4; attempt++) {
    if (columns.length === 0) break;
    const { data, error } = await supabase
      .from('store_customers')
      .select(columns.join(', '))
      .eq('store_id', storeId)
      .order('created_at', { ascending: false });

    if (!error) {
      const rows = (data as unknown as Record<string, unknown>[]) ?? [];
      return {
        customers: rows.map(normalizeCustomerRow),
        tableMissing: false,
      };
    }

    if (isMissingTableError(error)) {
      return { customers: [], tableMissing: true };
    }

    const missing = extractMissingColumn(error);
    if (missing === 'full_name' && !triedFallbackCols.has('name')) {
      triedFallbackCols.add('name');
      columns = columns.map((col) => (col === 'full_name' ? 'name' : col));
      continue;
    }
    if (missing === 'phone' && !triedFallbackCols.has('customer_phone')) {
      triedFallbackCols.add('customer_phone');
      columns = columns.map((col) => (col === 'phone' ? 'customer_phone' : col));
      continue;
    }
    if (missing && columns.includes(missing)) {
      columns = columns.filter((col) => col !== missing);
      continue;
    }

    throw error;
  }

  return { customers: [], tableMissing: false };
}

export async function upsertStoreCustomerFromOrder(
  storeId: string,
  input: {
    full_name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    district?: string | null;
  }
): Promise<void> {
  const cleanPhone = input.phone.trim();
  const normalizedDigits = normalizePhoneDigits(cleanPhone);
  if (!normalizedDigits) return;

  const cleanName = input.full_name.trim() || 'Customer';
  const cleanEmail = input.email?.trim() || null;
  const cleanAddress = input.address?.trim() || null;
  const cleanDistrict = input.district?.trim() || null;

  try {
    const { customers, tableMissing } = await fetchStoreCustomers(storeId);
    if (tableMissing) return;

    const existing = customers.find((c) => phonesMatch(c.phone, cleanPhone));

    if (existing?.id) {
      let patch: Record<string, unknown> = {};
      if (
        cleanName &&
        cleanName !== 'Walk-in Customer' &&
        (!existing.full_name || existing.full_name === 'Customer' || existing.full_name === 'Walk-in Customer')
      ) {
        patch.full_name = cleanName;
      }
      if (cleanEmail) patch.email = cleanEmail;
      if (cleanAddress) patch.address = cleanAddress;
      if (cleanDistrict) patch.district = cleanDistrict;
      if (Object.keys(patch).length === 0) return;

      const triedNameFallback = { done: false };
      for (let attempt = 0; attempt < 6; attempt++) {
        if (Object.keys(patch).length === 0) return;
        const { error } = await supabase
          .from('store_customers')
          .update(patch)
          .eq('id', existing.id)
          .eq('store_id', storeId);

        if (!error) return;
        if (isMissingTableError(error)) return;
        const missing = extractMissingColumn(error);
        if (missing === 'full_name' && !triedNameFallback.done) {
          triedNameFallback.done = true;
          const next: Record<string, unknown> = { ...patch, name: patch.full_name };
          delete next.full_name;
          patch = next;
          continue;
        }
        if (missing && missing in patch) {
          const next: Record<string, unknown> = { ...patch };
          delete next[missing];
          patch = next;
          continue;
        }
        return;
      }
      return;
    }

    let payload: Record<string, unknown> = {
      store_id: storeId,
      full_name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      district: cleanDistrict,
      address: cleanAddress,
    };

    let triedNameFallback = false;
    let triedPhoneFallback = false;

    for (let attempt = 0; attempt < 8; attempt++) {
      const { error } = await supabase.from('store_customers').insert(payload);
      if (!error) return;
      if (isMissingTableError(error)) return;

      const missing = extractMissingColumn(error);
      if (missing === 'full_name' && !triedNameFallback) {
        triedNameFallback = true;
        const next: Record<string, unknown> = { ...payload, name: payload.full_name };
        delete next.full_name;
        payload = next;
        continue;
      }
      if (missing === 'phone' && !triedPhoneFallback) {
        triedPhoneFallback = true;
        const next: Record<string, unknown> = { ...payload, customer_phone: payload.phone };
        delete next.phone;
        payload = next;
        continue;
      }
      if (missing && missing in payload) {
        const next: Record<string, unknown> = { ...payload };
        delete next[missing];
        payload = next;
        continue;
      }
      return;
    }
  } catch {
    // Non-blocking customer directory sync
  }
}

export async function deleteStoreCustomer(
  storeId: string,
  customer: { id: string; phone?: string | null },
  options?: { deleteMessagesAndNotifications?: boolean }
): Promise<{ deletedMessageIds: string[] }> {
  const { error } = await supabase
    .from('store_customers')
    .delete()
    .eq('id', customer.id)
    .eq('store_id', storeId);

  if (error) throw error;

  const deletedMessageIds: string[] = [];

  if (options?.deleteMessagesAndNotifications) {
    const cleanPhone = customer.phone?.trim() || '';

    // 1. Permanently delete matching store_messages rows
    const msgRes = await supabase
      .from('store_messages')
      .select('id, customer_id, customer_phone')
      .eq('store_id', storeId);

    if (msgRes.error) {
      if (!isMissingTableError(msgRes.error)) throw msgRes.error;
    } else {
      const matchingMsgIds = ((msgRes.data as Array<{
        id?: string;
        customer_id?: string | null;
        customer_phone?: string | null;
      }>) ?? [])
        .filter((row) => {
          if (row.customer_id && String(row.customer_id) === customer.id) return true;
          if (cleanPhone && row.customer_phone && phonesMatch(row.customer_phone, cleanPhone)) {
            return true;
          }
          return false;
        })
        .map((row) => String(row.id || ''))
        .filter(Boolean);

      if (matchingMsgIds.length > 0) {
        deletedMessageIds.push(...matchingMsgIds);
        const { error: msgDelErr } = await supabase
          .from('store_messages')
          .delete()
          .eq('store_id', storeId)
          .in('id', matchingMsgIds);

        if (msgDelErr && !isMissingTableError(msgDelErr)) throw msgDelErr;
      }
    }

    // 2. Permanently delete matching customer store_notifications rows if phone is present
    if (cleanPhone) {
      const notifRes = await supabase
        .from('store_notifications')
        .select('id, customer_phone')
        .eq('store_id', storeId);

      if (notifRes.error) {
        if (!isMissingTableError(notifRes.error)) throw notifRes.error;
      } else {
        const matchingNotifIds = ((notifRes.data as Array<{
          id?: string;
          customer_phone?: string | null;
        }>) ?? [])
          .filter((row) => row.customer_phone && phonesMatch(row.customer_phone, cleanPhone))
          .map((row) => String(row.id || ''))
          .filter(Boolean);

        if (matchingNotifIds.length > 0) {
          const { error: notifDelErr } = await supabase
            .from('store_notifications')
            .delete()
            .eq('store_id', storeId)
            .in('id', matchingNotifIds);

          if (notifDelErr && !isMissingTableError(notifDelErr)) throw notifDelErr;
        }
      }
    }
  }

  return { deletedMessageIds };
}

// ============================================================================
// RETURN & REFUND REQUESTS (`return_requests`)
// ============================================================================

function parsePhotoArray(raw: unknown): string[] {
  if (!raw) return [];
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = trimmed ? [trimmed] : [];
      }
    } else if (trimmed) {
      list = trimmed.split(',').map((s) => s.trim());
    }
  }
  return list.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
}

function normalizeReturnRequestType(
  raw: Record<string, unknown>,
  refundMethod: string | null,
  refundAccount: string | null,
  reason: string
): ReturnRequestType {
  const rawType = String(
    raw.request_type ?? raw.type ?? raw.return_type ?? raw.claim_type ?? ''
  )
    .trim()
    .toLowerCase()
    .replace(/[\s&-]+/g, '_');

  if (rawType === 'return') return 'return';
  if (rawType === 'refund') return 'refund';
  if (rawType === 'return_refund' || rawType === 'both' || rawType === 'return_and_refund') {
    return 'return_refund';
  }

  const hasRefundDetails = Boolean(refundMethod || refundAccount || raw.refund_amount != null);
  const mentionsReturn = /return|রিটার্ন|ফেরত|replace|exchange/i.test(reason);
  const mentionsRefund = /refund|রিফান্ড|টাকা/i.test(reason);

  if (hasRefundDetails && !mentionsReturn) return 'refund';
  if (hasRefundDetails || (mentionsReturn && mentionsRefund)) return 'return_refund';
  if (mentionsRefund) return 'refund';
  return 'return';
}

export function normalizeReturnRequestRow(raw: Record<string, unknown>): ReturnRequestRecord {
  const rawStatus = String(raw.status || 'pending')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  const status: ReturnRequestStatus =
    rawStatus === 'approved' || rawStatus === 'accepted'
      ? 'approved'
      : rawStatus === 'refunded'
        ? 'refunded'
        : rawStatus === 'need_info' ||
            rawStatus === 'needs_info' ||
            rawStatus === 'info_needed' ||
            rawStatus === 'more_info'
          ? 'need_info'
          : rawStatus === 'rejected' ||
              rawStatus === 'declined' ||
              rawStatus === 'not_eligible'
            ? 'rejected'
            : 'pending';

  const photos = [
    ...parsePhotoArray(raw.photos),
    ...parsePhotoArray(raw.proof_images),
    ...parsePhotoArray(raw.images),
    ...parsePhotoArray(raw.photo_urls),
    ...parsePhotoArray(raw.evidence_photos),
  ];
  const uniquePhotos = Array.from(new Set(photos));

  const reason = String(raw.reason ?? raw.description ?? raw.message ?? '').trim();
  const refundMethodRaw =
    raw.refund_method ?? raw.payout_method ?? raw.mfs_method ?? raw.payment_method ?? null;
  const refundMethod = refundMethodRaw ? String(refundMethodRaw).trim() : null;

  const refundAccountRaw =
    raw.refund_account ??
    raw.refund_number ??
    raw.payout_account ??
    raw.account_number ??
    raw.mfs_number ??
    null;
  const refundAccount = refundAccountRaw ? String(refundAccountRaw).trim() : null;

  const rawAmount = raw.refund_amount != null ? Number(raw.refund_amount) : null;
  const refundAmount =
    rawAmount !== null && Number.isFinite(rawAmount) && rawAmount >= 0 ? rawAmount : null;

  const refundTrxRaw = raw.refund_trx_id ?? raw.trx_id ?? null;
  const refundTrxId = refundTrxRaw ? String(refundTrxRaw).trim() : null;

  return {
    id: String(raw.id || ''),
    store_id: String(raw.store_id || ''),
    order_id: raw.order_id ? String(raw.order_id) : null,
    order_number:
      raw.order_number || raw.order_code
        ? String(raw.order_number || raw.order_code)
        : null,
    customer_name:
      String(raw.customer_name || raw.full_name || raw.name || '').trim() || 'Customer',
    customer_phone:
      raw.customer_phone || raw.phone
        ? String(raw.customer_phone || raw.phone)
        : null,
    request_type: normalizeReturnRequestType(raw, refundMethod, refundAccount, reason),
    reason,
    photos: uniquePhotos,
    status,
    seller_note: raw.seller_note ? String(raw.seller_note) : null,
    refund_method: refundMethod,
    refund_account: refundAccount,
    refund_amount: refundAmount,
    refund_trx_id: refundTrxId,
    reviewed_at: raw.reviewed_at ? String(raw.reviewed_at) : null,
    created_at: String(raw.created_at || new Date().toISOString()),
  };
}

export async function fetchStoreReturnRequests(
  storeId: string
): Promise<{ requests: ReturnRequestRecord[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('return_requests')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      return { requests: [], tableMissing: true };
    }
    throw error;
  }

  return {
    requests: ((data as Record<string, unknown>[]) ?? []).map(normalizeReturnRequestRow),
    tableMissing: false,
  };
}

export interface UpdateReturnRequestExtra {
  refund_amount?: number | null;
  refund_method?: string | null;
  refund_trx_id?: string | null;
}

export async function updateReturnRequestStatus(
  storeId: string,
  requestId: string,
  status: ReturnRequestStatus,
  sellerNote?: string,
  extra?: UpdateReturnRequestExtra
): Promise<ReturnRequestRecord> {
  let payload: Record<string, unknown> = {
    status,
    ...(sellerNote !== undefined ? { seller_note: sellerNote.trim() || null } : {}),
    ...(extra?.refund_amount !== undefined && extra.refund_amount !== null
      ? { refund_amount: extra.refund_amount }
      : {}),
    ...(extra?.refund_method ? { refund_method: extra.refund_method.trim() } : {}),
    ...(extra?.refund_trx_id
      ? {
          refund_trx_id: extra.refund_trx_id.trim(),
          trx_id: extra.refund_trx_id.trim(),
        }
      : {}),
    reviewed_at: new Date().toISOString(),
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const { data, error } = await supabase
      .from('return_requests')
      .update(payload)
      .eq('id', requestId)
      .eq('store_id', storeId)
      .select()
      .single();

    if (!error) return normalizeReturnRequestRow(data as Record<string, unknown>);
    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not update return request.');
}

export async function deleteStoreReturnRequest(
  storeId: string,
  req: { id: string; photos?: string[] | null }
): Promise<void> {
  const { data: rowData } = await supabase
    .from('return_requests')
    .select('*')
    .eq('id', req.id)
    .eq('store_id', storeId)
    .maybeSingle();

  const rawRow = (rowData as Record<string, unknown> | null) ?? null;
  const proofUrls = [
    ...(req.photos ?? []),
    ...(rawRow ? parsePhotoArray(rawRow.photos) : []),
    ...(rawRow ? parsePhotoArray(rawRow.proof_images) : []),
    ...(rawRow ? parsePhotoArray(rawRow.images) : []),
    ...(rawRow ? parsePhotoArray(rawRow.photo_urls) : []),
    ...(rawRow ? parsePhotoArray(rawRow.evidence_photos) : []),
  ];

  if (proofUrls.length > 0) {
    await deleteStorageFilesByUrls(proofUrls);
  }

  const { error } = await supabase
    .from('return_requests')
    .delete()
    .eq('id', req.id)
    .eq('store_id', storeId);

  if (error) throw error;
}

// ============================================================================
// PRODUCT LANDING PAGES (`landing_pages`)
// ============================================================================

function parseJsonArrayField(raw: unknown): unknown[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return [];
      }
    }
  }
  return [];
}

function normalizeLandingBenefits(raw: unknown): string[] {
  return parseJsonArrayField(raw)
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function normalizeOptionalFee(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function normalizeLandingPackages(raw: unknown): LandingPagePackage[] {
  return parseJsonArrayField(raw)
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry, idx) => {
      const qty = Number(entry.quantity ?? 1);
      const price = Number(entry.price ?? 0);
      const badge = entry.badge ? String(entry.badge).trim() : '';
      const rawFree = entry.free_delivery;
      const freeDelivery =
        typeof rawFree === 'boolean'
          ? rawFree
          : /free\s*delivery|ফ্রি\s*ডেলিভারি/i.test(badge);
      const rawZones = Array.isArray(entry.custom_zones) ? entry.custom_zones : [];
      const customZones = rawZones
        .filter((z): z is Record<string, unknown> => Boolean(z) && typeof z === 'object')
        .map((z, zIdx) => {
          const zFee = Number(z.fee ?? 0);
          return {
            id: String(z.id || `zone-${idx}-${zIdx}-${Date.now()}`),
            name: String(z.name || '').trim(),
            fee: Number.isFinite(zFee) && zFee >= 0 ? zFee : 0,
          };
        })
        .filter((z) => z.name.length > 0);
      const rawRealUnit = entry.real_unit_price;
      const rawBuyingCost = entry.buying_cost;
      return {
        id: String(entry.id || `pkg-${idx}-${Date.now()}`),
        name: String(entry.name || '').trim(),
        quantity: Number.isFinite(qty) && qty >= 1 ? Math.round(qty) : 1,
        price: Number.isFinite(price) && price >= 0 ? price : 0,
        badge,
        free_delivery: freeDelivery,
        inside_dhaka_fee: normalizeOptionalFee(entry.inside_dhaka_fee),
        outside_dhaka_fee: normalizeOptionalFee(entry.outside_dhaka_fee),
        custom_zones: customZones,
        product_id: entry.product_id ? String(entry.product_id) : null,
        image_url:
          typeof entry.image_url === 'string' && entry.image_url.trim()
            ? entry.image_url.trim()
            : null,
        real_unit_price:
          rawRealUnit !== null && rawRealUnit !== undefined && Number.isFinite(Number(rawRealUnit))
            ? Number(rawRealUnit)
            : null,
        buying_cost:
          rawBuyingCost !== null &&
          rawBuyingCost !== undefined &&
          Number.isFinite(Number(rawBuyingCost))
            ? Number(rawBuyingCost)
            : null,
      };
    })
    .filter((pkg) => pkg.name.length > 0);
}

function normalizeLandingFaqs(raw: unknown): LandingPageFaq[] {
  return parseJsonArrayField(raw)
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry, idx) => ({
      id: String(entry.id || `faq-${idx}-${Date.now()}`),
      question: String(entry.question || '').trim(),
      answer: String(entry.answer || '').trim(),
    }))
    .filter((faq) => faq.question.length > 0 || faq.answer.length > 0);
}

export function normalizeLandingPageRow(raw: Record<string, unknown>): LandingPageRecord {
  const rawEndAt = raw.countdown_end_at ? String(raw.countdown_end_at).trim() : '';
  const hasDaysCol = raw.countdown_days !== undefined && raw.countdown_days !== null;
  const hasHoursCol = raw.countdown_hours !== undefined && raw.countdown_hours !== null;

  const rawMins = Number(raw.countdown_minutes ?? 30);
  const safeRawMins = Number.isFinite(rawMins) && rawMins >= 0 ? Math.round(rawMins) : 30;

  let days = hasDaysCol
    ? Math.max(0, Math.round(Number(raw.countdown_days) || 0))
    : 0;
  let hours = hasHoursCol
    ? Math.max(0, Math.round(Number(raw.countdown_hours) || 0))
    : 0;
  let minutes = safeRawMins;

  if (!hasDaysCol && !hasHoursCol && safeRawMins >= 60) {
    days = Math.floor(safeRawMins / 1440);
    hours = Math.floor((safeRawMins % 1440) / 60);
    minutes = safeRawMins % 60;
  }

  const mode: 'date' | 'duration' =
    raw.countdown_mode === 'date' || (!raw.countdown_mode && Boolean(rawEndAt))
      ? 'date'
      : 'duration';

  const cleanPixel = raw.fb_pixel_id
    ? String(raw.fb_pixel_id).replace(/\D/g, '').trim()
    : '';
  const cleanTiktok = raw.tiktok_pixel_id ? String(raw.tiktok_pixel_id).trim() : '';
  const cleanGa4 = raw.ga4_measurement_id ? String(raw.ga4_measurement_id).trim() : '';
  const cleanGtm = raw.gtm_container_id ? String(raw.gtm_container_id).trim() : '';
  const cleanCustomScript = raw.custom_pixel_code ? String(raw.custom_pixel_code).trim() : '';

  return {
    id: String(raw.id || ''),
    store_id: String(raw.store_id || ''),
    product_id: raw.product_id ? String(raw.product_id) : null,
    slug: String(raw.slug || '').trim() || 'offer',
    title: String(raw.title || '').trim() || 'Untitled Landing Page',
    headline: String(raw.headline || '').trim(),
    subheadline: String(raw.subheadline || '').trim(),
    hero_image: raw.hero_image ? String(raw.hero_image) : null,
    video_url: raw.video_url ? String(raw.video_url) : null,
    accent_color: String(raw.accent_color || '#0F766E').trim() || '#0F766E',
    cta_text: String(raw.cta_text || 'অর্ডার করতে চাই').trim() || 'অর্ডার করতে চাই',
    countdown_mode: mode,
    countdown_end_at: rawEndAt || null,
    countdown_days: days,
    countdown_hours: hours,
    countdown_minutes: minutes,
    show_countdown: Boolean(raw.show_countdown ?? true),
    benefits: normalizeLandingBenefits(raw.benefits),
    packages: normalizeLandingPackages(raw.packages),
    faqs: normalizeLandingFaqs(raw.faqs),
    fb_pixel_id: cleanPixel || null,
    tiktok_pixel_id: cleanTiktok || null,
    ga4_measurement_id: cleanGa4 || null,
    gtm_container_id: cleanGtm || null,
    custom_pixel_code: cleanCustomScript || null,
    is_active: raw.is_active !== false,
    created_at: String(raw.created_at || new Date().toISOString()),
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

export async function fetchStoreLandingPages(
  storeId: string
): Promise<{ landingPages: LandingPageRecord[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('landing_pages')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      return { landingPages: [], tableMissing: true };
    }
    throw error;
  }

  return {
    landingPages: ((data as Record<string, unknown>[]) ?? []).map(normalizeLandingPageRow),
    tableMissing: false,
  };
}

export interface UpsertLandingPageInput {
  product_id: string | null;
  slug: string;
  title: string;
  headline: string;
  subheadline: string;
  hero_image: string | null;
  video_url: string | null;
  accent_color: string;
  cta_text: string;
  countdown_mode: 'date' | 'duration';
  countdown_end_at: string | null;
  countdown_days: number;
  countdown_hours: number;
  countdown_minutes: number;
  show_countdown: boolean;
  benefits: string[];
  packages: LandingPagePackage[];
  faqs: LandingPageFaq[];
  fb_pixel_id: string | null;
  tiktok_pixel_id?: string | null;
  ga4_measurement_id?: string | null;
  gtm_container_id?: string | null;
  custom_pixel_code?: string | null;
  is_active: boolean;
}

export async function upsertStoreLandingPage(
  storeId: string,
  input: UpsertLandingPageInput,
  editingId?: string
): Promise<LandingPageRecord> {
  const cleanDays = Math.max(0, Math.round(Number(input.countdown_days || 0)));
  const cleanHours = Math.max(0, Math.min(23, Math.round(Number(input.countdown_hours || 0))));
  const cleanMins = Math.max(0, Math.min(59, Math.round(Number(input.countdown_minutes || 0))));
  const totalDurationMins = Math.max(1, cleanDays * 1440 + cleanHours * 60 + cleanMins);

  const dateRemainingMins =
    input.countdown_mode === 'date' && input.countdown_end_at
      ? Math.max(1, Math.round((new Date(input.countdown_end_at).getTime() - Date.now()) / 60000))
      : totalDurationMins;

  const cleanPixel = input.fb_pixel_id
    ? input.fb_pixel_id.replace(/\D/g, '').trim()
    : '';
  const cleanTiktok = input.tiktok_pixel_id ? input.tiktok_pixel_id.trim() : '';
  const cleanGa4 = input.ga4_measurement_id ? input.ga4_measurement_id.trim() : '';
  const cleanGtm = input.gtm_container_id ? input.gtm_container_id.trim() : '';
  const cleanCustomScript = input.custom_pixel_code ? input.custom_pixel_code.trim() : '';

  let payload: Record<string, unknown> = {
    store_id: storeId,
    product_id: input.product_id || null,
    slug: input.slug.trim(),
    title: input.title.trim(),
    headline: input.headline.trim(),
    subheadline: input.subheadline.trim(),
    hero_image: input.hero_image?.trim() || null,
    video_url: input.video_url?.trim() || null,
    accent_color: input.accent_color.trim() || '#0F766E',
    cta_text: input.cta_text.trim() || 'অর্ডার করতে চাই',
    countdown_mode: input.countdown_mode,
    countdown_end_at:
      input.countdown_mode === 'date' ? input.countdown_end_at || null : null,
    countdown_days: input.countdown_mode === 'duration' ? cleanDays : 0,
    countdown_hours: input.countdown_mode === 'duration' ? cleanHours : 0,
    countdown_minutes:
      input.countdown_mode === 'duration' ? cleanMins : dateRemainingMins,
    show_countdown: Boolean(input.show_countdown),
    benefits: input.benefits,
    packages: input.packages,
    faqs: input.faqs,
    fb_pixel_id: cleanPixel || null,
    tiktok_pixel_id: cleanTiktok || null,
    ga4_measurement_id: cleanGa4 || null,
    gtm_container_id: cleanGtm || null,
    custom_pixel_code: cleanCustomScript || null,
    is_active: Boolean(input.is_active),
  };

  for (let attempt = 0; attempt < 16; attempt++) {
    const query = editingId
      ? supabase
          .from('landing_pages')
          .update(payload)
          .eq('id', editingId)
          .eq('store_id', storeId)
          .select()
          .single()
      : supabase.from('landing_pages').insert(payload).select().single();

    const { data, error } = await query;
    if (!error) return normalizeLandingPageRow(data as Record<string, unknown>);

    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      // Preserve total duration inside `countdown_minutes` if `countdown_days`/`countdown_hours` columns don't exist
      if (
        (missing === 'countdown_days' || missing === 'countdown_hours') &&
        input.countdown_mode === 'duration' &&
        'countdown_minutes' in next
      ) {
        next.countdown_minutes = totalDurationMins;
      }
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not save landing page.');
}

export async function toggleLandingPageActive(
  storeId: string,
  pageId: string,
  isActive: boolean
): Promise<LandingPageRecord> {
  const { data, error } = await supabase
    .from('landing_pages')
    .update({ is_active: isActive })
    .eq('id', pageId)
    .eq('store_id', storeId)
    .select()
    .single();

  if (error) throw error;
  return normalizeLandingPageRow(data as Record<string, unknown>);
}

export async function deleteStoreLandingPage(
  storeId: string,
  pageId: string,
  options?: { heroImageUrl?: string | null; isSharedWithProduct?: boolean }
): Promise<void> {
  const { error } = await supabase
    .from('landing_pages')
    .delete()
    .eq('id', pageId)
    .eq('store_id', storeId);

  if (error) throw error;

  if (options?.heroImageUrl && !options.isSharedWithProduct) {
    await deleteStorageFilesByUrls([options.heroImageUrl]);
  }
}

// ============================================================================
// PLATFORM SETTINGS, SUBSCRIPTION PLANS & RENEWAL REQUESTS
// ============================================================================

export async function fetchPlatformSettings(): Promise<PlatformSettingsRecord | null> {
  const mainRes = await supabase
    .from('platform_settings')
    .select('*')
    .eq('id', 'main')
    .maybeSingle();

  let raw: Record<string, unknown> | null =
    (mainRes.data as Record<string, unknown> | null) ?? null;

  if (mainRes.error || !raw) {
    if (mainRes.error && isMissingTableError(mainRes.error)) return null;
    const fallbackRes = await supabase
      .from('platform_settings')
      .select('*')
      .limit(1)
      .maybeSingle();
    if (fallbackRes.error) {
      if (isMissingTableError(fallbackRes.error)) return null;
      return null;
    }
    raw = (fallbackRes.data as Record<string, unknown> | null) ?? null;
  }

  if (!raw) return null;

  const rawLogo = raw.platform_logo_url ?? raw.logo_url ?? raw.app_logo_url;
  const rawBrandColor = raw.platform_brand_color ?? raw.brand_color ?? raw.primary_color;
  const platformName =
    String(raw.platform_name ?? raw.app_name ?? raw.brand_name ?? 'Vexiso').trim() || 'Vexiso';
  const platformLogoUrl =
    typeof rawLogo === 'string' && rawLogo.trim() ? rawLogo.trim() : null;
  const platformBrandColor =
    typeof rawBrandColor === 'string' && rawBrandColor.trim() ? rawBrandColor.trim() : null;

  const pickTrimmed = (...vals: unknown[]): string | null => {
    for (const v of vals) {
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return null;
  };

  const parsed: PlatformSettingsRecord = {
    id: String(raw.id || 'main'),
    seller_notice: String(
      raw.seller_notice ?? raw.notice ?? raw.announcement ?? ''
    ).trim(),
    bkash_number: String(
      raw.bkash_number ?? raw.bkash ?? raw.founder_bkash ?? ''
    ).trim(),
    nagad_number: String(
      raw.nagad_number ?? raw.nagad ?? raw.founder_nagad ?? ''
    ).trim(),
    rocket_number: String(
      raw.rocket_number ?? raw.rocket ?? raw.founder_rocket ?? ''
    ).trim(),
    payment_instructions: String(
      raw.payment_instructions ?? raw.instructions ?? ''
    ).trim(),
    platform_name: platformName,
    platform_logo_url: platformLogoUrl,
    platform_brand_color: platformBrandColor,
    support_whatsapp: pickTrimmed(
      raw.support_whatsapp,
      raw.whatsapp_number,
      raw.whatsapp,
      raw.founder_whatsapp
    ),
    support_phone: pickTrimmed(
      raw.support_phone,
      raw.call_support,
      raw.phone,
      raw.founder_phone
    ),
    support_messenger: pickTrimmed(
      raw.support_messenger,
      raw.messenger_url,
      raw.messenger
    ),
    support_facebook: pickTrimmed(
      raw.support_facebook,
      raw.facebook_url,
      raw.facebook_page,
      raw.facebook
    ),
    support_email: pickTrimmed(
      raw.support_email,
      raw.email,
      raw.founder_email
    ),
    support_hours: pickTrimmed(
      raw.support_hours,
      raw.working_hours,
      raw.hours
    ),
    ai_logo_url: pickTrimmed(
      raw.ai_logo_url,
      raw.ai_assistant_logo_url,
      raw.assistant_logo_url,
      raw.ai_icon_url
    ),
  };

  cachePlatformBranding(parsed);
  applyDynamicFavicon(parsed.platform_logo_url);

  return parsed;
}

export async function fetchSubscriptionPlans(): Promise<SubscriptionPlanRecord[]> {
  let { data, error } = await supabase
    .from('subscription_plans')
    .select('*')
    .eq('is_active', true);

  if (error) {
    if (isMissingTableError(error)) return [];
    const missing = extractMissingColumn(error);
    if (missing === 'is_active') {
      const fallback = await supabase.from('subscription_plans').select('*');
      if (fallback.error) return [];
      data = fallback.data;
    } else {
      return [];
    }
  }

  const rows = ((data as Record<string, unknown>[]) ?? []).map((row) => {
    const rawPrice = Number(
      row.price ?? row.monthly_price ?? row.price_bdt ?? row.amount ?? 0
    );
    const rawDays = Number(
      row.duration_days ?? row.days ?? row.validity_days ?? 30
    );
    const parsedArr = parseJsonArrayField(row.features);
    const rawFeatures =
      parsedArr.length > 0
        ? parsedArr.map((f) => (typeof f === 'string' ? f.trim() : '')).filter(Boolean)
        : typeof row.features === 'string'
          ? row.features
              .split(/\r?\n|,/)
              .map((f) => f.trim())
              .filter(Boolean)
          : [];
    const badgeRaw = row.badge ?? row.tag ?? row.highlight_label ?? null;
    return {
      id: String(row.id || ''),
      name: String(row.name ?? row.plan_name ?? row.title ?? 'Plan').trim(),
      code: row.code ? String(row.code) : row.slug ? String(row.slug) : null,
      badge: badgeRaw ? String(badgeRaw).trim() : null,
      price: Number.isFinite(rawPrice) ? rawPrice : 0,
      duration_days: Number.isFinite(rawDays) && rawDays > 0 ? Math.round(rawDays) : 30,
      description: row.description ? String(row.description).trim() : null,
      features: rawFeatures,
      is_active: row.is_active !== false,
    };
  });

  return rows
    .filter((p) => p.is_active)
    .sort((a, b) => a.price - b.price);
}

export async function fetchStoreSubscriptionRequests(
  storeId: string
): Promise<SubscriptionRequestRecord[]> {
  const { data, error } = await supabase
    .from('subscription_requests')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    if (isMissingTableError(error)) return [];
    return [];
  }

  return ((data as Record<string, unknown>[]) ?? []).map((row) => ({
    id: String(row.id || ''),
    store_id: String(row.store_id || storeId),
    plan_id: row.plan_id ? String(row.plan_id) : null,
    plan_name: String(row.plan_name ?? row.plan ?? 'Plan'),
    amount: Number(row.amount ?? row.price ?? 0),
    payment_method: String(row.payment_method ?? 'bKash'),
    sender_number: String(row.sender_number ?? row.sender_phone ?? ''),
    trx_id: String(row.trx_id ?? ''),
    status: String(row.status ?? 'pending'),
    created_at: String(row.created_at || new Date().toISOString()),
  }));
}

export interface SubmitSubscriptionRequestInput {
  storeId: string;
  storeName: string;
  ownerId?: string | null;
  planId?: string | null;
  planName: string;
  amount: number;
  paymentMethod: string;
  senderNumber: string;
  trxId: string;
}

export async function submitSubscriptionRequest(
  input: SubmitSubscriptionRequestInput
): Promise<SubscriptionRequestRecord> {
  let payload: Record<string, unknown> = {
    store_id: input.storeId,
    store_name: input.storeName,
    ...(input.ownerId ? { owner_id: input.ownerId } : {}),
    ...(input.planId ? { plan_id: input.planId } : {}),
    plan_name: input.planName,
    amount: Math.max(0, Number(input.amount || 0)),
    payment_method: input.paymentMethod,
    sender_number: input.senderNumber.trim(),
    trx_id: input.trxId.trim(),
    status: 'pending',
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const { data, error } = await supabase
      .from('subscription_requests')
      .insert(payload)
      .select()
      .single();

    if (!error) {
      const row = (data as Record<string, unknown>) || payload;
      return {
        id: String(row.id || `sub-${Date.now()}`),
        store_id: String(row.store_id || input.storeId),
        plan_id: row.plan_id ? String(row.plan_id) : input.planId || null,
        plan_name: String(row.plan_name ?? input.planName),
        amount: Number(row.amount ?? input.amount),
        payment_method: String(row.payment_method ?? input.paymentMethod),
        sender_number: String(row.sender_number ?? input.senderNumber),
        trx_id: String(row.trx_id ?? input.trxId),
        status: String(row.status ?? 'pending'),
        created_at: String(row.created_at || new Date().toISOString()),
      };
    }

    const missing = extractMissingColumn(error);
    if (missing === 'sender_number' && !('sender_phone' in payload)) {
      const next = { ...payload };
      delete next.sender_number;
      next.sender_phone = input.senderNumber.trim();
      payload = next;
      continue;
    }
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not submit subscription request.');
}

// ============================================================================
// PROMO CODES (`promo_codes` table filtered by `store_id`)
// ============================================================================

function normalizePromoCodeRow(raw: Record<string, unknown>): PromoCoupon {
  const rawType = String(raw.discount_type ?? raw.type ?? 'fixed').toLowerCase();
  const discountType: 'fixed' | 'percentage' =
    rawType === 'percentage' || rawType === 'percent' ? 'percentage' : 'fixed';
  const rawMin = raw.min_order ?? raw.min_order_amount ?? raw.minimum_order ?? 0;
  const rawUsage = raw.usage_count ?? raw.used_count ?? raw.uses_count ?? 0;
  const rawActive =
    raw.is_active !== undefined ? raw.is_active !== false : raw.active !== false;
  const rawExpires = raw.expires_at ?? raw.expiry_date ?? null;

  return {
    id: String(raw.id || `cpn-${Date.now()}`),
    code: String(raw.code || '').trim().toUpperCase(),
    discount_type: discountType,
    discount_value: Math.max(0, Number(raw.discount_value ?? raw.value ?? 0) || 0),
    min_order: Math.max(0, Number(rawMin) || 0),
    active: Boolean(rawActive),
    expires_at: rawExpires ? String(rawExpires) : null,
    usage_count: Math.max(0, Math.floor(Number(rawUsage) || 0)),
    created_at: String(raw.created_at || new Date().toISOString()),
  };
}

export async function fetchStorePromoCodes(
  storeId: string
): Promise<{ promoCodes: PromoCoupon[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('promo_codes')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      return { promoCodes: [], tableMissing: true };
    }
    throw error;
  }

  return {
    promoCodes: ((data as Record<string, unknown>[]) ?? [])
      .map(normalizePromoCodeRow)
      .filter((c) => Boolean(c.code)),
    tableMissing: false,
  };
}

export interface UpsertPromoCodeInput {
  code: string;
  discount_type: 'fixed' | 'percentage';
  discount_value: number;
  min_order: number;
  active: boolean;
  expires_at?: string | null;
  usage_count?: number;
}

export async function upsertStorePromoCode(
  storeId: string,
  input: UpsertPromoCodeInput,
  editingId?: string
): Promise<{ promo: PromoCoupon | null; tableMissing: boolean }> {
  const cleanCode = input.code.trim().toUpperCase().replace(/\s+/g, '');
  const cleanVal = Math.max(0, Number(input.discount_value || 0));
  const cleanMin = Math.max(0, Number(input.min_order || 0));
  const cleanExpires = input.expires_at ? input.expires_at : null;
  const cleanUsage = Math.max(0, Math.floor(Number(input.usage_count ?? 0) || 0));

  let payload: Record<string, unknown> = {
    store_id: storeId,
    code: cleanCode,
    discount_type: input.discount_type,
    discount_value: cleanVal,
    min_order: cleanMin,
    is_active: Boolean(input.active),
    expires_at: cleanExpires,
    usage_count: cleanUsage,
  };

  for (let attempt = 0; attempt < 12; attempt++) {
    const query = editingId
      ? supabase
          .from('promo_codes')
          .update(payload)
          .eq('id', editingId)
          .eq('store_id', storeId)
          .select()
          .single()
      : supabase.from('promo_codes').insert(payload).select().single();

    const { data, error } = await query;
    if (!error) {
      return {
        promo: normalizePromoCodeRow(data as Record<string, unknown>),
        tableMissing: false,
      };
    }

    if (isMissingTableError(error)) {
      return { promo: null, tableMissing: true };
    }

    const missing = extractMissingColumn(error);
    if (!missing) throw error;

    const next = { ...payload };
    if (missing === 'is_active' && !('active' in next)) {
      delete next.is_active;
      next.active = Boolean(input.active);
      payload = next;
      continue;
    }
    if (missing === 'min_order' && !('min_order_amount' in next)) {
      delete next.min_order;
      next.min_order_amount = cleanMin;
      payload = next;
      continue;
    }
    if (missing === 'expires_at' && !('expiry_date' in next)) {
      delete next.expires_at;
      next.expiry_date = cleanExpires;
      payload = next;
      continue;
    }
    if (missing === 'usage_count' && !('used_count' in next)) {
      delete next.usage_count;
      next.used_count = cleanUsage;
      payload = next;
      continue;
    }
    if (missing in next) {
      delete next[missing];
      payload = next;
      continue;
    }
    throw error;
  }

  throw new Error('Could not save promo code.');
}

export async function toggleStorePromoCodeActive(
  storeId: string,
  promoId: string,
  isActive: boolean
): Promise<{ promo: PromoCoupon | null; tableMissing: boolean }> {
  let payload: Record<string, unknown> = { is_active: isActive };

  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await supabase
      .from('promo_codes')
      .update(payload)
      .eq('id', promoId)
      .eq('store_id', storeId)
      .select()
      .single();

    if (!error) {
      return {
        promo: normalizePromoCodeRow(data as Record<string, unknown>),
        tableMissing: false,
      };
    }

    if (isMissingTableError(error)) {
      return { promo: null, tableMissing: true };
    }

    const missing = extractMissingColumn(error);
    if (missing === 'is_active' && !('active' in payload)) {
      payload = { active: isActive };
      continue;
    }
    throw error;
  }

  throw new Error('Could not update promo code status.');
}

export async function deleteStorePromoCode(
  storeId: string,
  promoId: string
): Promise<{ tableMissing: boolean }> {
  const { error } = await supabase
    .from('promo_codes')
    .delete()
    .eq('id', promoId)
    .eq('store_id', storeId);

  if (error) {
    if (isMissingTableError(error)) {
      return { tableMissing: true };
    }
    throw error;
  }

  return { tableMissing: false };
}

// ============================================================================
// LIGHTWEIGHT 24-HOUR AUTOMATIC STORAGE & DB CLEANUP
// ============================================================================

export async function runDailyStorageAndDbCleanup(storeId: string): Promise<void> {
  if (!storeId || typeof window === 'undefined') return;
  const cacheKey = `vexiso_last_cleanup_${storeId}`;
  const now = Date.now();
  const twentyFourHoursMs = 24 * 60 * 60 * 1000;

  try {
    const prevRaw = window.localStorage.getItem(cacheKey);
    const prevTs = prevRaw ? Number(prevRaw) : 0;
    if (Number.isFinite(prevTs) && prevTs > 0 && now - prevTs < twentyFourHoursMs) {
      return;
    }
    window.localStorage.setItem(cacheKey, String(now));
  } catch {
    return;
  }

  const cutoff30Iso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const cutoff60Iso = new Date(now - 60 * 24 * 60 * 60 * 1000).toISOString();

  // 1. Delete read notifications > 30 days and very old notifications > 60 days
  for (const table of ['notifications', 'store_notifications'] as const) {
    try {
      const readRes = await supabase
        .from(table)
        .delete()
        .eq('store_id', storeId)
        .eq('is_read', true)
        .lt('created_at', cutoff30Iso);

      if (readRes.error && extractMissingColumn(readRes.error) === 'is_read') {
        await supabase
          .from(table)
          .delete()
          .eq('store_id', storeId)
          .eq('read', true)
          .lt('created_at', cutoff30Iso);
      }

      await supabase
        .from(table)
        .delete()
        .eq('store_id', storeId)
        .lt('created_at', cutoff60Iso);
    } catch {
      // Non-blocking daily cleanup
    }
  }

  // 2. Purge proof images from old completed/rejected return_requests (> 30 days)
  try {
    const { data: oldReturns } = await supabase
      .from('return_requests')
      .select('*')
      .eq('store_id', storeId)
      .in('status', ['refunded', 'rejected', 'not_eligible'])
      .lt('created_at', cutoff30Iso);

    const rows = (oldReturns as Record<string, unknown>[]) ?? [];
    for (const row of rows) {
      const rowId = String(row.id || '');
      if (!rowId) continue;

      const urls = [
        ...parsePhotoArray(row.photos),
        ...parsePhotoArray(row.proof_images),
        ...parsePhotoArray(row.images),
        ...parsePhotoArray(row.photo_urls),
        ...parsePhotoArray(row.evidence_photos),
      ];
      if (urls.length === 0) continue;

      await deleteStorageFilesByUrls(urls).catch(() => {});

      const clearPatch: Record<string, unknown> = {};
      if ('photos' in row) clearPatch.photos = [];
      if ('proof_images' in row) clearPatch.proof_images = [];
      if ('images' in row) clearPatch.images = [];
      if ('photo_urls' in row) clearPatch.photo_urls = [];
      if ('evidence_photos' in row) clearPatch.evidence_photos = [];

      if (Object.keys(clearPatch).length > 0) {
        await supabase
          .from('return_requests')
          .update(clearPatch)
          .eq('id', rowId)
          .eq('store_id', storeId);
      }
    }
  } catch {
    // Non-blocking daily cleanup
  }
}

// ============================================================================
// PLATFORM FOUNDER SUPPORT CHAT (`platform_support_messages`)
// ============================================================================

export function normalizePlatformSupportMessageRow(
  raw: Record<string, unknown>
): PlatformSupportMessageRecord {
  const roleRaw = String(raw.sender_role ?? raw.sender_type ?? 'seller')
    .trim()
    .toLowerCase();
  const sender_role: 'seller' | 'admin' =
    roleRaw === 'admin' || roleRaw === 'founder' || roleRaw === 'support' || roleRaw === 'staff'
      ? 'admin'
      : 'seller';

  const attachmentRaw = raw.attachment_url ?? raw.image_url ?? raw.screenshot_url ?? null;
  const attachment_url =
    typeof attachmentRaw === 'string' && attachmentRaw.trim() ? attachmentRaw.trim() : null;

  return {
    id: String(raw.id || ''),
    store_id: String(raw.store_id || ''),
    store_name: typeof raw.store_name === 'string' ? raw.store_name : null,
    sender_role,
    sender_name: typeof raw.sender_name === 'string' ? raw.sender_name : null,
    message: String(raw.message ?? raw.body ?? raw.content ?? ''),
    attachment_url,
    is_read: Boolean(raw.is_read ?? raw.read ?? false),
    created_at: String(raw.created_at || new Date().toISOString()),
  };
}

export async function fetchPlatformSupportMessages(
  storeId: string
): Promise<{ messages: PlatformSupportMessageRecord[]; tableMissing: boolean }> {
  const { data, error } = await supabase
    .from('platform_support_messages')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingTableError(error)) {
      return { messages: [], tableMissing: true };
    }
    throw error;
  }

  return {
    messages: ((data as Record<string, unknown>[]) ?? []).map(normalizePlatformSupportMessageRow),
    tableMissing: false,
  };
}

export async function sendPlatformSupportMessage(input: {
  store_id: string;
  store_name?: string | null;
  sender_name?: string | null;
  message: string;
  attachment_url?: string | null;
}): Promise<PlatformSupportMessageRecord> {
  let payload: Record<string, unknown> = {
    store_id: input.store_id,
    store_name: input.store_name || null,
    sender_role: 'seller',
    sender_name: input.sender_name || null,
    message: input.message,
    attachment_url: input.attachment_url || null,
    is_read: false,
  };

  for (let attempt = 0; attempt < 8; attempt++) {
    const { data, error } = await supabase
      .from('platform_support_messages')
      .insert(payload)
      .select()
      .single();

    if (!error) {
      return normalizePlatformSupportMessageRow(data as Record<string, unknown>);
    }

    const missing = extractMissingColumn(error);
    if (missing && missing in payload) {
      const next = { ...payload };
      delete next[missing];
      payload = next;
      continue;
    }

    throw error;
  }

  throw new Error('Could not send support message.');
}

export async function markPlatformSupportMessagesRead(
  storeId: string,
  ids: string[]
): Promise<void> {
  const cleanIds = ids.filter(Boolean);
  if (cleanIds.length === 0) return;

  const { error } = await supabase
    .from('platform_support_messages')
    .update({ is_read: true })
    .eq('store_id', storeId)
    .eq('sender_role', 'admin')
    .in('id', cleanIds);

  if (error && !isMissingTableError(error)) {
    throw error;
  }
}

export async function deletePlatformSupportMessage(
  storeId: string,
  msg: Pick<PlatformSupportMessageRecord, 'id' | 'attachment_url'>
): Promise<void> {
  const { error } = await supabase
    .from('platform_support_messages')
    .delete()
    .eq('id', msg.id)
    .eq('store_id', storeId);

  if (error) {
    throw error;
  }

  if (msg.attachment_url) {
    await deleteStorageFilesByUrls([msg.attachment_url]);
  }
}




