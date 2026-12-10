import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

interface BackLayerEntry {
  token: string;
  onBack: () => void;
}

interface BackNavContextValue {
  canGoBack: boolean;
  navDepth: number;
  pushLayer: (onBack: () => void) => string;
  replaceLayer: (token: string, onBack: () => void) => string;
  removeLayer: (token: string) => void;
  stepBack: () => boolean;
  resetToRoot: () => number;
}

const BackNavContext = createContext<BackNavContextValue | null>(null);

export function BackNavProvider({ children }: { children: React.ReactNode }) {
  const stackRef = useRef<BackLayerEntry[]>([]);
  const seqRef = useRef(0);
  const alreadyPoppedRef = useRef<Set<string>>(new Set());
  const ignorePopCountRef = useRef(0);
  const ignoreResetTimerRef = useRef<number | null>(null);
  const pendingFallbackTimerRef = useRef<number | null>(null);
  const [stackLength, setStackLength] = useState(0);

  const syncLen = useCallback(() => {
    setStackLength(stackRef.current.length);
  }, []);

  const scheduleHistoryGo = useCallback((delta: number) => {
    if (delta >= 0) return;
    ignorePopCountRef.current += 1;
    if (ignoreResetTimerRef.current !== null) {
      window.clearTimeout(ignoreResetTimerRef.current);
    }
    ignoreResetTimerRef.current = window.setTimeout(() => {
      ignoreResetTimerRef.current = null;
      ignorePopCountRef.current = 0;
    }, 220);

    try {
      window.history.go(delta);
    } catch {
      ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (pendingFallbackTimerRef.current !== null) {
        window.clearTimeout(pendingFallbackTimerRef.current);
        pendingFallbackTimerRef.current = null;
      }

      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        if (ignorePopCountRef.current === 0 && ignoreResetTimerRef.current !== null) {
          window.clearTimeout(ignoreResetTimerRef.current);
          ignoreResetTimerRef.current = null;
        }
        return;
      }

      const top = stackRef.current.pop();
      if (!top) {
        syncLen();
        return;
      }

      alreadyPoppedRef.current.add(top.token);
      syncLen();
      top.onBack();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pendingFallbackTimerRef.current !== null) {
        window.clearTimeout(pendingFallbackTimerRef.current);
      }
      if (ignoreResetTimerRef.current !== null) {
        window.clearTimeout(ignoreResetTimerRef.current);
      }
    };
  }, [syncLen]);

  const pushLayer = useCallback(
    (onBack: () => void): string => {
      seqRef.current += 1;
      const token = `vx-back-${seqRef.current}`;
      stackRef.current.push({ token, onBack });
      const newDepth = stackRef.current.length;
      syncLen();

      try {
        window.history.pushState({ vexisoNav: true, vexisoToken: token, vexisoDepth: newDepth }, '');
      } catch {
        // Ignore restricted history API contexts
      }
      return token;
    },
    [syncLen]
  );

  const replaceLayer = useCallback(
    (token: string, onBack: () => void): string => {
      const idx = token ? stackRef.current.findIndex((entry) => entry.token === token) : -1;
      if (idx !== -1) {
        stackRef.current[idx] = { token, onBack };
        return token;
      }
      return pushLayer(onBack);
    },
    [pushLayer]
  );

  const removeLayer = useCallback(
    (token: string) => {
      if (!token) return;
      if (alreadyPoppedRef.current.has(token)) {
        alreadyPoppedRef.current.delete(token);
        return;
      }

      const idx = stackRef.current.findIndex((entry) => entry.token === token);
      if (idx === -1) return;

      const poppedEntries = stackRef.current.splice(idx);
      for (const entry of poppedEntries) {
        if (entry.token !== token) {
          alreadyPoppedRef.current.add(entry.token);
        }
      }
      syncLen();

      if (poppedEntries.length > 0) {
        scheduleHistoryGo(-poppedEntries.length);
      }
    },
    [syncLen, scheduleHistoryGo]
  );

  const stepBack = useCallback((): boolean => {
    const top = stackRef.current[stackRef.current.length - 1];
    if (!top) return false;

    const targetToken = top.token;
    try {
      if (pendingFallbackTimerRef.current !== null) {
        window.clearTimeout(pendingFallbackTimerRef.current);
      }
      pendingFallbackTimerRef.current = window.setTimeout(() => {
        pendingFallbackTimerRef.current = null;
        const stillTop = stackRef.current[stackRef.current.length - 1];
        if (stillTop && stillTop.token === targetToken) {
          stackRef.current.pop();
          alreadyPoppedRef.current.add(targetToken);
          syncLen();
          stillTop.onBack();
        }
      }, 120);

      window.history.back();
    } catch {
      const popped = stackRef.current.pop();
      if (popped) {
        alreadyPoppedRef.current.add(popped.token);
        syncLen();
        popped.onBack();
      }
    }
    return true;
  }, [syncLen]);

  const resetToRoot = useCallback((): number => {
    const depth = stackRef.current.length;
    if (depth === 0) return 0;

    for (const entry of stackRef.current) {
      alreadyPoppedRef.current.add(entry.token);
    }
    stackRef.current = [];
    syncLen();
    scheduleHistoryGo(-depth);
    return depth;
  }, [syncLen, scheduleHistoryGo]);

  const value = useMemo<BackNavContextValue>(
    () => ({
      canGoBack: stackLength > 0,
      navDepth: stackLength,
      pushLayer,
      replaceLayer,
      removeLayer,
      stepBack,
      resetToRoot,
    }),
    [stackLength, pushLayer, replaceLayer, removeLayer, stepBack, resetToRoot]
  );

  return <BackNavContext.Provider value={value}>{children}</BackNavContext.Provider>;
}

export function useBackNav(): BackNavContextValue {
  const ctx = useContext(BackNavContext);
  if (!ctx) {
    return {
      canGoBack: false,
      navDepth: 0,
      pushLayer: () => '',
      replaceLayer: () => '',
      removeLayer: () => {},
      stepBack: () => false,
      resetToRoot: () => 0,
    };
  }
  return ctx;
}

/**
 * Registers an open modal, drawer, or expanded detail panel with browser history
 * so hardware Back button and the top-left Back arrow step back cleanly one level,
 * and closing via × pops the exact history entry cleanly.
 */
export function useBackLayer(active: boolean, onBack: () => void): void {
  const { pushLayer, removeLayer } = useBackNav();
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return;
    const token = pushLayer(() => {
      onBackRef.current();
    });
    return () => {
      removeLayer(token);
    };
  }, [active, pushLayer, removeLayer]);
}
