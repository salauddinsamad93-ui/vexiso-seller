import { StoreRecord } from '../types/vexiso';

export const STOREFRONT_BASE_URL = 'https://vexiso-store.netlify.app';
export const STORE_SUBDOMAIN_SUFFIX = '.vexiso.com';

const RESERVED_SUBDOMAINS = new Set(['www', 'admin', 'seller', 'panel', 'app', 'api']);

/**
 * Sanitizes user input or a raw subdomain string into a clean URL slug.
 */
export function sanitizeStoreSlug(raw: string): string {
  const withoutProtocol = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');

  const withoutDomain = withoutProtocol
    .split('/')[0]
    .replace(/\.(vexiso|myshopbd)\.com$/i, '');

  return withoutDomain
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Extracts the seller's individual store slug from `store.subdomain`
 * (the part before `.vexiso.com`, e.g. `deshbajar.vexiso.com` -> `deshbajar`).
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
 * Formats the prefix of `store.subdomain` (before `.`) in Title Case
 * (e.g., `deshbajar.vexiso.com` -> `Deshbajar`, `dhaka-mart.vexiso.com` -> `Dhaka Mart`).
 * Falls back to `store.name` only if `subdomain` is empty.
 */
export function formatStoreDisplayName(
  store: Pick<StoreRecord, 'subdomain' | 'name'>
): string {
  const rawSub = (store.subdomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '');
  const prefix = rawSub.split('/')[0].split('.')[0]?.trim() || '';

  if (prefix) {
    const words = prefix
      .split(/[-_\s]+/)
      .map((w) => w.trim())
      .filter(Boolean);
    if (words.length > 0) {
      return words
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
  }

  return (store.name || 'Store').trim();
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
 * `https://vexiso-store.netlify.app/?store=<slug>`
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

export interface PublicStorefrontRoute {
  isPublicStorefront: boolean;
  storeId: string | null;
  storeSlug: string | null;
  fromSeller: boolean;
}

/**
 * Detects whether the current window URL should render the public multi-tenant
 * customer storefront (via `*.vexiso.com`, `?store=`, `?store_id=`, or `vexiso-store.netlify.app`).
 */
export function detectPublicStorefrontRoute(): PublicStorefrontRoute {
  if (typeof window === 'undefined') {
    return {
      isPublicStorefront: false,
      storeId: null,
      storeSlug: null,
      fromSeller: false,
    };
  }

  const params = new URLSearchParams(window.location.search);
  const storeIdParam = params.get('store_id')?.trim() || null;
  const storeSlugParam = params.get('store')?.trim() || null;
  const fromSeller = params.get('from') === 'seller';
  const hostname = window.location.hostname.toLowerCase();

  let hostSlug: string | null = null;
  if (hostname.endsWith(STORE_SUBDOMAIN_SUFFIX)) {
    const prefix = hostname.slice(0, -STORE_SUBDOMAIN_SUFFIX.length).split('.')[0];
    if (prefix && !RESERVED_SUBDOMAINS.has(prefix)) {
      hostSlug = sanitizeStoreSlug(prefix) || null;
    }
  }

  const isStorefrontHost =
    Boolean(hostSlug) ||
    hostname === 'vexiso-store.netlify.app' ||
    hostname.includes('vexiso-store');

  const resolvedSlug = storeSlugParam ? sanitizeStoreSlug(storeSlugParam) || null : hostSlug;
  const isPublicStorefront = Boolean(storeIdParam || resolvedSlug || isStorefrontHost);

  return {
    isPublicStorefront,
    storeId: storeIdParam,
    storeSlug: resolvedSlug,
    fromSeller,
  };
}
