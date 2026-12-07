/**
 * Color luminance and accessible contrast utilities for dynamic merchant themes.
 */

function parseHexColor(hex?: string | null): { r: number; g: number; b: number } | null {
  if (!hex || typeof hex !== 'string') return null;
  let cleaned = hex.trim().replace(/^#/, '');

  if (cleaned.length === 3) {
    cleaned = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
  } else if (cleaned.length === 8) {
    // Strip alpha channel if 8-digit hex (#RRGGBBAA)
    cleaned = cleaned.slice(0, 6);
  }

  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return null;
  }

  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return { r, g, b };
}

/**
 * Returns true if the given hex color is light enough that white text on top
 * would have poor contrast (e.g., white, yellow, light pastels).
 */
export function isLightHexColor(hex?: string | null): boolean {
  const rgb = parseHexColor(hex);
  if (!rgb) return false;
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.62;
}

/**
 * Returns a high-contrast foreground hex color ('#0F172A' for light backgrounds,
 * '#FFFFFF' for dark/saturated backgrounds).
 */
export function getContrastTextColor(hex?: string | null): string {
  return isLightHexColor(hex) ? '#0F172A' : '#FFFFFF';
}
