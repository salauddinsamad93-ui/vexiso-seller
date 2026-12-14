import { StoreRecord } from '../types/vexiso';

export const STOREFRONT_BASE_URL = 'https://vexiso-store.vercel.app';
export const STORE_SUBDOMAIN_SUFFIX = '.vexiso.com';

/**
 * Sanitizes user input or a raw subdomain string into a clean URL slug.
 */
export function sanitizeStoreSlug(raw: string): string {
  const withoutProtocol = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');

  const hostPart = withoutProtocol.split('/')[0] || '';
  const beforeDot = hostPart.includes('.') ? hostPart.split('.')[0] : hostPart;

  return beforeDot
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Extracts the seller's individual store slug from `store.subdomain`
 * (the part before `.`, e.g. `deshbajar.vexiso.com` -> `deshbajar`).
 */
export function extractStoreSlug(
  subdomain?: string | null,
  fallbackName?: string | null
): string {
  const fromSubdomain = sanitizeStoreSlug(subdomain || '');
  if (fromSubdomain) return fromSubdomain;

  const fromName = sanitizeStoreSlug(fallbackName || '');
  if (fromName) return fromName;

  return 'store';
}

/**
 * Formats a slug or raw subdomain into `<slug>.vexiso.com`.
 */
export function formatStoreSubdomain(
  slugOrSubdomain?: string | null,
  fallbackName?: string | null
): string {
  return `${extractStoreSlug(slugOrSubdomain, fallbackName)}${STORE_SUBDOMAIN_SUFFIX}`;
}

/**
 * Returns the clean public customer storefront URL:
 * `https://vexiso-store.vercel.app/?store=<slug>`
 */
export function getPublicStorefrontUrl(
  store: Pick<StoreRecord, 'subdomain' | 'name'>
): string {
  const slug = extractStoreSlug(store.subdomain, store.name);
  return `${STOREFRONT_BASE_URL}/?store=${encodeURIComponent(slug)}`;
}

/**
 * Returns the seller storefront preview URL (opens in same tab with `from=seller`
 * so the customer storefront can render the back-to-seller control).
 */
export function getSellerStorefrontUrl(
  store: Pick<StoreRecord, 'subdomain' | 'name'>
): string {
  const slug = extractStoreSlug(store.subdomain, store.name);
  return `${STOREFRONT_BASE_URL}/?store=${encodeURIComponent(slug)}&from=seller`;
}

/**
 * Sanitizes a landing page title or custom URL slug into a clean slug.
 */
export function sanitizeLandingPageSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Returns the live customer URL for a specific landing page:
 * `https://vexiso-store.vercel.app/?store=<store_slug>&lp=<page_slug>`
 */
export function getLandingPageUrl(
  store: Pick<StoreRecord, 'subdomain' | 'name'>,
  pageSlug: string
): string {
  const storeSlug = extractStoreSlug(store.subdomain, store.name);
  const lpSlug = sanitizeLandingPageSlug(pageSlug) || 'offer';
  return `${STOREFRONT_BASE_URL}/?store=${encodeURIComponent(storeSlug)}&lp=${encodeURIComponent(lpSlug)}`;
}

/**
 * Returns the actual product detail URL on the customer storefront:
 * `https://vexiso-store.vercel.app/?store=<store_slug>&product=<product_id>`
 */
export function getStorefrontProductUrl(
  store: Pick<StoreRecord, 'subdomain' | 'name'>,
  productId: string
): string {
  const storeSlug = extractStoreSlug(store.subdomain, store.name);
  return `${STOREFRONT_BASE_URL}/?store=${encodeURIComponent(storeSlug)}&product=${encodeURIComponent(productId)}`;
}
