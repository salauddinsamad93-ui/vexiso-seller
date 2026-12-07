/**
 * Color luminance, tinting, and accessible contrast utilities for dynamic merchant themes.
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

function getRelativeLuminance(rgb: { r: number; g: number; b: number }): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/**
 * Returns true if the given hex color is light enough that white text/icons on top
 * would have poor contrast (e.g., white, yellow, bright cyan, lime, light pastels).
 */
export function isLightHexColor(hex?: string | null): boolean {
  const rgb = parseHexColor(hex);
  if (!rgb) return false;
  return getRelativeLuminance(rgb) > 0.35;
}

/**
 * Returns a high-contrast foreground hex color ('#0F172A' for light backgrounds
 * like cyan/yellow/white, '#FFFFFF' for dark/saturated backgrounds).
 */
export function getContrastTextColor(hex?: string | null): string {
  return isLightHexColor(hex) ? '#0F172A' : '#FFFFFF';
}

/**
 * Converts a hex color into an rgba() string with the requested alpha opacity.
 */
export function hexToRgba(hex?: string | null, alpha = 1): string {
  const rgb = parseHexColor(hex) ?? { r: 15, g: 118, b: 110 };
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Returns a readable accent foreground color suitable for text & icons on light/white surfaces.
 * Darkens bright/light brand colors (like cyan, yellow, or white) while preserving hue.
 */
export function getReadableAccentText(hex?: string | null): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return '#0F766E';
  const lum = getRelativeLuminance(rgb);
  if (lum <= 0.35) {
    return `#${[rgb.r, rgb.g, rgb.b]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')}`;
  }
  // Very pale/near-white colors fall back to crisp slate
  const saturationSpread = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
  if (lum > 0.85 && saturationSpread < 30) {
    return '#0F172A';
  }
  const factor = lum > 0.6 ? 0.42 : 0.55;
  const r = Math.max(0, Math.round(rgb.r * factor));
  const g = Math.max(0, Math.round(rgb.g * factor));
  const b = Math.max(0, Math.round(rgb.b * factor));
  return `rgb(${r}, ${g}, ${b})`;
}
