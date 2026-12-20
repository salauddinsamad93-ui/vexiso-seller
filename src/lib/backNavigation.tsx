import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export interface NavSnapshot {
  activeTab?: string;
  moreSubSection?: string | null;
  settingsSubSection?: string | null;
  orderChannel?: string | null;
  returnViewOpen?: boolean;
  selectedOrderId?: string | null;
  productEditorOpen?: boolean;
  productPickerOpen?: boolean;
  landingPageEditorOpen?: boolean;
  chatThreadPhone?: string | null;
  bellOpen?: boolean;
  subscriptionStep?: string | null;
  modalKey?: string | null;
  [key: string]: unknown;
}

interface BackLayerEntry {
  token: string;
  onBack: () => void;
  snapshot?: NavSnapshot;
}

interface BackNavContextValue {
  canGoBack: boolean;
  navDepth: number;
  isPopping: () => boolean;
  pushLayer: (onBack: () => void, snapshot?: NavSnapshot) => string;
  replaceLayer: (token: string, onBack: () => void, snapshot?: NavSnapshot) => string;
  removeLayer: (token: string) => void;
  stepBack: () => boolean;
  goBack: () => boolean;
  resetToRoot: () => number;
}

const BackNavContext = createContext<BackNavContextValue | null>(null);

export function BackNavProvider({ children }: { children: React.ReactNode }) {
  const stackRef = useRef<BackLayerEntry[]>([]);
  const seqRef = useRef(0);
  const alreadyPoppedRef = useRef<Set<string>>(new Set());
  const isPoppingRef = useRef(false);
  const ignorePopCountRef = useRef(0);
  const ignoreResetTimerRef = useRef<number | null>(null);
  const pendingFallbackTimerRef = useRef<number | null>(null);
  const [stackLength, setStackLength] = useState(0);

  const syncLen = useCallback(() => {
    setStackLength(stackRef.current.length);
  }, []);

  const buildCombinedSnapshot = useCallback((): NavSnapshot => {
    const merged: NavSnapshot = {};
    for (const entry of stackRef.current) {
      if (entry.snapshot) {
        Object.assign(merged, entry.snapshot);
      }
    }
    return merged;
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
    }, 240);

    try {
      window.history.go(delta);
    } catch {
      ignorePopCountRef.current = Math.max(0, ignorePopCountRef.current - 1);
    }
  }, []);

  const runPopCallback = useCallback((entry: BackLayerEntry) => {
    alreadyPoppedRef.current.add(entry.token);
    isPoppingRef.current = true;
    try {
      entry.onBack();
    } finally {
      window.setTimeout(() => {
        isPoppingRef.current = false;
      }, 0);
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

      syncLen();
      runPopCallback(top);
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
  }, [syncLen, runPopCallback]);

  const isPopping = useCallback(() => isPoppingRef.current, []);

  const pushLayer = useCallback(
    (onBack: () => void, snapshot?: NavSnapshot): string => {
      if (isPoppingRef.current) {
        return '';
      }
      seqRef.current += 1;
      const token = `vx-back-${seqRef.current}`;
      stackRef.current.push({ token, onBack, snapshot });
      const newDepth = stackRef.current.length;
      syncLen();

      try {
        window.history.pushState(
          {
            vexisoNav: true,
            vexisoToken: token,
            vexisoSellerDepth: newDepth,
            ...buildCombinedSnapshot(),
          },
          ''
        );
      } catch {
        // Ignore restricted history API contexts
      }
      return token;
    },
    [syncLen, buildCombinedSnapshot]
  );

  const replaceLayer = useCallback(
    (token: string, onBack: () => void, snapshot?: NavSnapshot): string => {
      const idx = token ? stackRef.current.findIndex((entry) => entry.token === token) : -1;
      if (idx !== -1) {
        stackRef.current[idx] = { token, onBack, snapshot };
        try {
          window.history.replaceState(
            {
              vexisoNav: true,
              vexisoToken: token,
              vexisoSellerDepth: stackRef.current.length,
              ...buildCombinedSnapshot(),
            },
            ''
          );
        } catch {
          // Ignore restricted history API contexts
        }
        return token;
      }
      return pushLayer(onBack, snapshot);
    },
    [pushLayer, buildCombinedSnapshot]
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
          syncLen();
          runPopCallback(stillTop);
        }
      }, 120);

      window.history.back();
    } catch {
      const popped = stackRef.current.pop();
      if (popped) {
        syncLen();
        runPopCallback(popped);
      }
    }
    return true;
  }, [syncLen, runPopCallback]);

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
      isPopping,
      pushLayer,
      replaceLayer,
      removeLayer,
      stepBack,
      goBack: stepBack,
      resetToRoot,
    }),
    [stackLength, isPopping, pushLayer, replaceLayer, removeLayer, stepBack, resetToRoot]
  );

  return <BackNavContext.Provider value={value}>{children}</BackNavContext.Provider>;
}

export function useBackNav(): BackNavContextValue {
  const ctx = useContext(BackNavContext);
  if (!ctx) {
    return {
      canGoBack: false,
      navDepth: 0,
      isPopping: () => false,
      pushLayer: () => '',
      replaceLayer: () => '',
      removeLayer: () => {},
      stepBack: () => false,
      goBack: () => false,
      resetToRoot: () => 0,
    };
  }
  return ctx;
}

/**
 * Registers an open modal, drawer, sub-setting, or expanded detail panel with browser history
 * so hardware Back button and every Back arrow step back cleanly one level at a time,
 * and closing via × pops the exact history entry cleanly.
 */
export function useBackLayer(
  active: boolean,
  onBack: () => void,
  snapshot?: NavSnapshot
): void {
  const { pushLayer, replaceLayer, removeLayer } = useBackNav();
  const onBackRef = useRef(onBack);
  const snapshotRef = useRef<NavSnapshot | undefined>(snapshot);
  const tokenRef = useRef<string>('');

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  const snapshotJson = snapshot ? JSON.stringify(snapshot) : '';
  const prevSnapshotJsonRef = useRef<string>(snapshotJson);

  useEffect(() => {
    snapshotRef.current = snapshot;
    if (tokenRef.current && snapshotJson !== prevSnapshotJsonRef.current) {
      prevSnapshotJsonRef.current = snapshotJson;
      replaceLayer(tokenRef.current, () => onBackRef.current(), snapshot);
    } else {
      prevSnapshotJsonRef.current = snapshotJson;
    }
  }, [snapshot, snapshotJson, replaceLayer]);

  useEffect(() => {
    if (!active) return;
    const token = pushLayer(() => {
      tokenRef.current = '';
      onBackRef.current();
    }, snapshotRef.current);
    tokenRef.current = token;
    return () => {
      tokenRef.current = '';
      removeLayer(token);
    };
  }, [active, pushLayer, removeLayer]);
}
