import { useCallback, useEffect, useState } from 'react';

export type SellerThemeMode = 'light' | 'dark' | 'system';

export const SELLER_THEME_STORAGE_KEY = 'vexiso_seller_theme';

export function getStoredSellerTheme(): SellerThemeMode {
  try {
    const raw = window.localStorage.getItem(SELLER_THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

export function resolveSellerThemeIsDark(mode: SellerThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function applySellerTheme(mode: SellerThemeMode): boolean {
  const isDark = resolveSellerThemeIsDark(mode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
  }
  return isDark;
}

export function setStoredSellerTheme(mode: SellerThemeMode): boolean {
  try {
    window.localStorage.setItem(SELLER_THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
  return applySellerTheme(mode);
}

export function useSellerTheme(): {
  themeMode: SellerThemeMode;
  isDark: boolean;
  setThemeMode: (mode: SellerThemeMode) => void;
} {
  const [themeMode, setThemeModeState] = useState<SellerThemeMode>(() =>
    typeof window === 'undefined' ? 'system' : getStoredSellerTheme()
  );
  const [isDark, setIsDark] = useState<boolean>(() =>
    resolveSellerThemeIsDark(themeMode)
  );

  useEffect(() => {
    setIsDark(applySellerTheme(themeMode));

    if (
      themeMode !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      setIsDark(applySellerTheme('system'));
    };

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, [themeMode]);

  const setThemeMode = useCallback((next: SellerThemeMode) => {
    setThemeModeState(next);
    setIsDark(setStoredSellerTheme(next));
  }, []);

  return { themeMode, isDark, setThemeMode };
}
