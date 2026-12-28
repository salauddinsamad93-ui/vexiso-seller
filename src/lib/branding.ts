import { PlatformSettingsRecord } from '../types/vexiso';

export const VEXISO_PLATFORM_BRANDING_KEY = 'vexiso_platform_branding';
export const VEXISO_LAST_STORE_COLOR_KEY = 'vexiso_last_store_color';
export const DEFAULT_VEXISO_BRAND_COLOR = '#F85606';

export interface PlatformBrandingCache {
  platform_name: string;
  platform_logo_url: string | null;
  platform_brand_color: string | null;
  ai_logo_url?: string | null;
  updated_at?: string;
}

function isValidCssColor(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed);
}

export function getCachedPlatformBranding(): PlatformBrandingCache | null {
  try {
    const raw = window.localStorage.getItem(VEXISO_PLATFORM_BRANDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlatformBrandingCache>;
    if (!parsed || typeof parsed !== 'object') return null;
    const platform_name =
      typeof parsed.platform_name === 'string' && parsed.platform_name.trim()
        ? parsed.platform_name.trim()
        : 'Vexiso';
    const platform_logo_url =
      typeof parsed.platform_logo_url === 'string' && parsed.platform_logo_url.trim()
        ? parsed.platform_logo_url.trim()
        : null;
    const platform_brand_color = isValidCssColor(parsed.platform_brand_color)
      ? parsed.platform_brand_color.trim()
      : null;
    const ai_logo_url =
      typeof parsed.ai_logo_url === 'string' && parsed.ai_logo_url.trim()
        ? parsed.ai_logo_url.trim()
        : null;
    return {
      platform_name,
      platform_logo_url,
      platform_brand_color,
      ai_logo_url,
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : undefined,
    };
  } catch {
    return null;
  }
}

export function cachePlatformBranding(
  settings:
    | Pick<
        PlatformSettingsRecord,
        'platform_name' | 'platform_logo_url' | 'platform_brand_color' | 'ai_logo_url'
      >
    | null
    | undefined
): PlatformBrandingCache | null {
  if (!settings) return getCachedPlatformBranding();
  const entry: PlatformBrandingCache = {
    platform_name:
      typeof settings.platform_name === 'string' && settings.platform_name.trim()
        ? settings.platform_name.trim()
        : 'Vexiso',
    platform_logo_url:
      typeof settings.platform_logo_url === 'string' && settings.platform_logo_url.trim()
        ? settings.platform_logo_url.trim()
        : null,
    platform_brand_color: isValidCssColor(settings.platform_brand_color)
      ? settings.platform_brand_color.trim()
      : null,
    ai_logo_url:
      typeof settings.ai_logo_url === 'string' && settings.ai_logo_url.trim()
        ? settings.ai_logo_url.trim()
        : null,
    updated_at: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(VEXISO_PLATFORM_BRANDING_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota / privacy mode errors
  }
  return entry;
}

export function getCachedLastStoreColor(): string | null {
  try {
    const raw = window.localStorage.getItem(VEXISO_LAST_STORE_COLOR_KEY);
    return isValidCssColor(raw) ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function cacheLastStoreColor(color: string | null | undefined): string | null {
  if (!isValidCssColor(color)) return null;
  const clean = color.trim();
  try {
    window.localStorage.setItem(VEXISO_LAST_STORE_COLOR_KEY, clean);
  } catch {
    // ignore storage quota / privacy mode errors
  }
  return clean;
}

export function resolveLoadingAccentColor(
  cachedStoreColor?: string | null,
  platformBrandColor?: string | null
): string {
  if (isValidCssColor(cachedStoreColor)) return cachedStoreColor.trim();
  const storedColor = getCachedLastStoreColor();
  if (storedColor) return storedColor;
  if (isValidCssColor(platformBrandColor)) return platformBrandColor.trim();
  const cachedPlatform = getCachedPlatformBranding();
  if (cachedPlatform?.platform_brand_color && isValidCssColor(cachedPlatform.platform_brand_color)) {
    return cachedPlatform.platform_brand_color;
  }
  return DEFAULT_VEXISO_BRAND_COLOR;
}

export function applyDynamicFavicon(logoUrl?: string | null): void {
  if (typeof document === 'undefined') return;
  const clean = typeof logoUrl === 'string' ? logoUrl.trim() : '';
  if (!clean) return;

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  if (link.href !== clean) {
    link.href = clean;
  }

  const appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (appleLink && appleLink.href !== clean) {
    appleLink.href = clean;
  }
}
