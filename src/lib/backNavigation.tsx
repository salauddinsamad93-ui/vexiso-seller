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
  pushLayer: (onBack: () => void) => string;
  removeLayer: (token: string) => void;
  stepBack: () => boolean;
}

const BackNavContext = createContext<BackNavContextValue | null>(null);

export function BackNavProvider({ children }: { children: React.ReactNode }) {
  const stackRef = useRef<BackLayerEntry[]>([]);
  const seqRef = useRef(0);
  const alreadyPoppedRef = useRef<Set<string>>(new Set());
  const ignorePopCountRef = useRef(0);
  const pendingFallbackTimerRef = useRef<number | null>(null);
  const [stackLength, setStackLength] = useState(0);

  const syncLen = useCallback(() => {
    setStackLength(stackRef.current.length);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (pendingFallbackTimerRef.current !== null) {
        window.clearTimeout(pendingFallbackTimerRef.current);
        pendingFallbackTimerRef.current = null;
      }

      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }

      const top = stackRef.current.pop();
      if (!top) return;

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
    };
  }, [syncLen]);

  const pushLayer = useCallback(
    (onBack: () => void): string => {
      seqRef.current += 1;
      const token = `vx-back-${seqRef.current}`;
      stackRef.current.push({ token, onBack });
      syncLen();

      try {
        window.history.pushState({ vexisoToken: token }, '');
      } catch {
        // Ignore restricted history API contexts
      }
      return token;
    },
    [syncLen]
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

      const isTop = idx === stackRef.current.length - 1;
      stackRef.current.splice(idx, 1);
      syncLen();

      if (isTop) {
        try {
          ignorePopCountRef.current += 1;
          window.history.back();
          // Reset ignore count safeguard if sandbox swallows history.back()
          window.setTimeout(() => {
            if (ignorePopCountRef.current > 0) {
              ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
            }
          }, 150);
        } catch {
          ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
        }
      }
    },
    [syncLen]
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

  const value = useMemo<BackNavContextValue>(
    () => ({
      canGoBack: stackLength > 0,
      pushLayer,
      removeLayer,
      stepBack,
    }),
    [stackLength, pushLayer, removeLayer, stepBack]
  );

  return <BackNavContext.Provider value={value}>{children}</BackNavContext.Provider>;
}

export function useBackNav(): BackNavContextValue {
  const ctx = useContext(BackNavContext);
  if (!ctx) {
    return {
      canGoBack: false,
      pushLayer: () => '',
      removeLayer: () => {},
      stepBack: () => false,
    };
  }
  return ctx;
}

/**
 * Registers an open modal, drawer, or expanded detail panel with browser history
 * so hardware Back button and the top-left Back arrow step back cleanly one level.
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
