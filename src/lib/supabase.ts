import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_PAYMENT_CONFIG,
  NotificationRecord,
  OrderItem,
  OrderRecord,
  OrderStatus,
  ProductRecord,
  ReviewRecord,
  StoreRecord,
} from '../types/vexiso';

// Directly initialized per project specification
export const SUPABASE_URL: string = 'https://nmbjamddeviahkohaidh.supabase.co';
export const SUPABASE_ANON_KEY: string =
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
  return null;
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
    return (byOwner.data as StoreRecord) ?? null;
  }

  if (byOwner.error.code === '42703' || /owner_id/i.test(byOwner.error.message)) {
    const byUser = await supabase
      .from('stores')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (byUser.error) throw byUser.error;
    return (byUser.data as StoreRecord) ?? null;
  }

  throw byOwner.error;
}

/**
 * Resolves an individual seller store for the multi-tenant public storefront:
 * 1. Matches `id = store_id` if provided.
 * 2. Matches `subdomain` equal to `<slug>.vexiso.com`, starting with `<slug>.`, or equal to `<slug>` (case-insensitive).
 * 3. If visited directly without parameters, loads `deshbajar.vexiso.com` or falls back to the latest store.
 */
export async function resolvePublicStore(options: {
  storeId?: string | null;
  storeSlug?: string | null;
}): Promise<StoreRecord | null> {
  const cleanId = options.storeId?.trim() || '';
  const cleanSlug = (options.storeSlug || '')
    .trim()
    .toLowerCase()
    .replace(/\.(vexiso|myshopbd)\.com$/i, '')
    .replace(/[^a-z0-9-]/g, '');

  if (cleanId) {
    const { data, error } = await supabase
      .from('stores')
      .select('*')
      .eq('id', cleanId)
      .maybeSingle();

    if (!error && data) {
      return data as StoreRecord;
    }

    if (!cleanSlug) {
      return null;
    }
  }

  if (cleanSlug) {
    const { data, error } = await supabase
      .from('stores')
      .select('*')
      .or(
        `subdomain.ilike.${cleanSlug}.vexiso.com,subdomain.ilike.${cleanSlug}.%,subdomain.ilike.${cleanSlug}`
      )
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return data as StoreRecord;
    }

    // Explicit slug or store_id was requested but did not match any store
    return null;
  }

  // Visited directly without parameters -> prefer `deshbajar.vexiso.com`
  const defaultStore = await supabase
    .from('stores')
    .select('*')
    .or('subdomain.ilike.deshbajar.vexiso.com,subdomain.ilike.deshbajar.%')
    .limit(1)
    .maybeSingle();

  if (!defaultStore.error && defaultStore.data) {
    return defaultStore.data as StoreRecord;
  }

  // Fallback to the latest active store in `stores`
  const latestStore = await supabase
    .from('stores')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestStore.error) throw latestStore.error;
  return (latestStore.data as StoreRecord) ?? null;
}

/**
 * Looks up customer orders strictly isolated to the resolved `store_id`
 * by order code or phone number.
 */
export async function lookupPublicStoreOrders(
  storeId: string,
  query: string
): Promise<OrderRecord[]> {
  const clean = query.trim();
  if (!clean) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) return [];
  const normalized = ((data as Record<string, unknown>[]) ?? []).map(normalizeOrderRow);
  const q = clean.toLowerCase();
  return normalized.filter(
    (o) =>
      (o.order_code || '').toLowerCase().includes(q) ||
      (o.order_number || '').toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) ||
      (o.customer_phone || '').toLowerCase().includes(q)
  );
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
    theme: 'daraz_modern_v1',
    delivery_inside_dhaka: 60,
    delivery_outside_dhaka: 120,
    payment_config: DEFAULT_PAYMENT_CONFIG,
  };

  let payload: Record<string, unknown> = { ...basePayload, owner_id: input.userId };
  for (let attempt = 0; attempt < 12; attempt++) {
    const { data, error } = await supabase
      .from('stores')
      .insert(payload)
      .select()
      .single();

    if (!error) return data as StoreRecord;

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

export async function updateSellerStore(
  storeId: string,
  patch: Partial<StoreRecord>
): Promise<StoreRecord> {
  let payload: Record<string, unknown> = { ...patch };

  for (let attempt = 0; attempt < 22; attempt++) {
    const { data, error } = await supabase
      .from('stores')
      .update(payload)
      .eq('id', storeId)
      .select()
      .single();

    if (!error) return data as StoreRecord;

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
  const imagesArr = Array.isArray(row.images) ? row.images.filter(Boolean) : [];
  const statusVal =
    row.status === 'draft' || row.variants?._status === 'draft' ? 'draft' : 'active';
  const skuVal = row.sku ?? row.variants?._sku ?? null;
  const warrantyVal = row.warranty ?? row.variants?._warranty ?? null;
  const soldVal = Number(row.sold_count ?? row.variants?._sold_count ?? 0);
  return {
    ...row,
    price: numericPrice,
    selling_price: numericPrice,
    status: statusVal,
    sku: skuVal,
    warranty: warrantyVal,
    sold_count: Number.isFinite(soldVal) ? soldVal : 0,
    image_url: row.image_url ?? imagesArr[0] ?? null,
    images: imagesArr.length > 0 ? imagesArr : row.image_url ? [row.image_url] : [],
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
  const grandTotal = Number(
    row.grand_total ??
      row.total_amount ??
      (row.subtotal != null ? Number(row.subtotal) + deliveryCharge - discountAmount : 0)
  );
  const subtotal = Number(
    row.subtotal ?? Math.max(0, grandTotal - deliveryCharge + discountAmount)
  );
  const code = row.order_code || row.order_number || null;

  return {
    ...row,
    order_code: code,
    order_number: code,
    customer_name:
      row.customer_name ||
      String(addrObj?.customer_name || addrObj?.name || '') ||
      'Customer',
    customer_phone:
      row.customer_phone ||
      (addrObj?.customer_phone || addrObj?.phone
        ? String(addrObj.customer_phone || addrObj.phone)
        : null),
    division: row.division || (addrObj?.division ? String(addrObj.division) : null),
    district: row.district || (addrObj?.district ? String(addrObj.district) : null),
    upazila: row.upazila || (addrObj?.upazila ? String(addrObj.upazila) : null),
    address_detail:
      row.address_detail ||
      (addrObj?.address_detail || addrObj?.address
        ? String(addrObj.address_detail || addrObj.address)
        : addrText),
    subtotal,
    delivery_charge: deliveryCharge,
    discount_amount: discountAmount,
    grand_total: grandTotal,
    total_amount: grandTotal,
  };
}

export async function fetchStoreProducts(storeId: string): Promise<ProductRecord[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ((data as Record<string, unknown>[]) ?? []).map(normalizeProductRow);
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
    ? input.images.filter(Boolean)
    : input.image_url
      ? [input.image_url]
      : [];

  const videoLink = (input.video_url || input.fb_video_url || '').trim() || null;
  const numericPrice = Number(input.price ?? input.selling_price ?? 0);
  const statusVal = input.status === 'draft' ? 'draft' : 'active';
  const skuVal = (input.sku || '').trim() || undefined;
  const warrantyVal = (input.warranty || '').trim() || undefined;
  const soldVal = Math.max(0, Math.floor(Number(input.sold_count ?? 0) || 0));

  let payload: Record<string, unknown> = {
    store_id: storeId,
    title: input.title,
    category: input.category,
    price: numericPrice,
    selling_price: numericPrice,
    original_price: input.original_price ?? null,
    buying_price: input.buying_price ?? null,
    min_price: input.min_price ?? null,
    stock: Number(input.stock ?? 0),
    status: statusVal,
    sku: skuVal ?? null,
    warranty: warrantyVal ?? null,
    sold_count: soldVal,
    description: input.description ?? null,
    image_url: gallery[0] ?? null,
    images: gallery,
    video_url: videoLink,
    is_flash_sale: Boolean(input.is_flash_sale),
    variants: {
      colors: input.variants?.colors ?? [],
      sizes: input.variants?.sizes ?? [],
      _gallery: gallery,
      _status: statusVal,
      ...(skuVal ? { _sku: skuVal } : {}),
      ...(warrantyVal ? { _warranty: warrantyVal } : {}),
      ...(soldVal > 0 ? { _sold_count: soldVal } : {}),
    },
    specs: input.specs ?? [],
  };

  for (let attempt = 0; attempt < 22; attempt++) {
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

export async function deleteStoreProduct(storeId: string, productId: string): Promise<void> {
  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('store_id', storeId);

  if (error) throw error;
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
  division: string;
  district: string;
  upazila: string;
  address_detail: string;
  delivery_address?: string | Record<string, unknown>;
  items: OrderItem[];
  subtotal?: number;
  total_amount: number;
  grand_total?: number;
  delivery_charge: number;
  discount_amount: number;
  payment_method: string;
  trx_id?: string | null;
  sender_phone?: string | null;
  status?: OrderStatus;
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
  const subtotal = Number(
    input.subtotal ?? Math.max(0, grandTotal - deliveryCharge + discountAmount)
  );

  const addressObj = {
    customer_name: input.customer_name.trim(),
    customer_phone: input.customer_phone.trim(),
    division: input.division,
    district: input.district,
    upazila: input.upazila,
    address_detail: input.address_detail.trim(),
  };
  const formattedAddress =
    typeof input.delivery_address === 'string'
      ? input.delivery_address
      : [
          input.address_detail.trim(),
          input.upazila,
          input.district,
          input.division,
        ]
          .filter(Boolean)
          .join(', ');

  let payload: Record<string, unknown> = {
    store_id: storeId,
    order_code: orderCode,
    order_number: orderCode,
    customer_name: input.customer_name.trim(),
    customer_phone: input.customer_phone.trim(),
    division: input.division,
    district: input.district,
    upazila: input.upazila,
    address_detail: input.address_detail.trim(),
    delivery_address:
      input.delivery_address !== undefined ? input.delivery_address : formattedAddress,
    items: input.items,
    subtotal,
    delivery_charge: deliveryCharge,
    discount_amount: discountAmount,
    grand_total: grandTotal,
    total_amount: grandTotal,
    payment_method: input.payment_method,
    trx_id: input.trx_id?.trim() || null,
    sender_phone: input.sender_phone?.trim() || null,
    status: input.status || 'pending_12h',
    ...(input.created_at ? { created_at: input.created_at } : {}),
  };

  for (let attempt = 0; attempt < 18; attempt++) {
    const { data, error } = await supabase
      .from('orders')
      .insert(payload)
      .select()
      .single();

    if (!error) return normalizeOrderRow(data as Record<string, unknown>);

    // If `delivery_address` is JSONB and rejected a plain string, retry with structured object
    if (
      (error.code === '22P02' || /invalid input syntax for type json/i.test(error.message || '')) &&
      typeof payload.delivery_address === 'string'
    ) {
      payload = { ...payload, delivery_address: addressObj };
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

export async function deleteStoreOrder(storeId: string, orderId: string): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .delete()
    .eq('id', orderId)
    .eq('store_id', storeId);

  if (error) throw error;
}

export async function fetchStoreReviews(storeId: string): Promise<ReviewRecord[]> {
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as ReviewRecord[]) ?? [];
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

    if (!error) return data as ReviewRecord;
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
  const { data, error } = await supabase
    .from('reviews')
    .update({
      seller_reply: replyText.trim(),
      seller_reply_date: new Date().toISOString(),
    })
    .eq('id', reviewId)
    .eq('store_id', storeId)
    .select()
    .single();

  if (error) throw error;
  return data as ReviewRecord;
}

export async function deleteStoreReview(storeId: string, reviewId: string): Promise<void> {
  const { error } = await supabase
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .eq('store_id', storeId);

  if (error) throw error;
}

export async function fetchStoreNotifications(storeId: string): Promise<NotificationRecord[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) throw error;
  return (data as NotificationRecord[]) ?? [];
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

  if (error) throw error;
}

export async function deleteStoreNotifications(
  storeId: string,
  notificationIds: string[]
): Promise<void> {
  const dbIds = notificationIds.filter(
    (id) => !id.startsWith('live-') && !id.startsWith('order-') && !id.startsWith('review-')
  );
  if (dbIds.length === 0) return;

  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('store_id', storeId)
    .in('id', dbIds);

  if (error) throw error;
}
