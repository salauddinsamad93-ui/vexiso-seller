import {
  DEFAULT_NOTIFICATION_PREFS,
  NotificationCategory,
  NotificationPreferences,
} from '../types/vexiso';

export type BrowserNotificationState = 'unsupported' | 'default' | 'granted' | 'denied';

export function getBrowserNotificationState(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as BrowserNotificationState;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result as BrowserNotificationState;
  } catch {
    return getBrowserNotificationState();
  }
}

export function loadNotificationPrefs(storeId?: string): NotificationPreferences {
  const key = storeId ? `vexiso_notif_prefs_${storeId}` : 'vexiso_notif_prefs';
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      sound_enabled: parsed.sound_enabled ?? true,
      categories: {
        ...DEFAULT_NOTIFICATION_PREFS.categories,
        ...(parsed.categories ?? {}),
      },
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPreferences, storeId?: string): void {
  const key = storeId ? `vexiso_notif_prefs_${storeId}` : 'vexiso_notif_prefs';
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Plays a loud, crystal-clear two-tone merchant bell chime via Web Audio API.
 * Uses a DynamicsCompressorNode and triangle+sine harmonics so it cuts cleanly
 * through mobile speakers at high volume without clipping.
 */
export function playOrderAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const startChime = () => {
      const now = ctx.currentTime + 0.01;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, now);
      compressor.knee.setValueAtTime(12, now);
      compressor.ratio.setValueAtTime(4, now);
      compressor.attack.setValueAtTime(0.003, now);
      compressor.release.setValueAtTime(0.15, now);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.95, now);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      const notes = [880, 1174.66]; // Crisp A5 -> D6 two-tone bell chime
      notes.forEach((freq, idx) => {
        const onset = now + idx * 0.14;

        // Primary body tone (triangle cuts clearly through small phone speakers)
        const oscMain = ctx.createOscillator();
        const gainMain = ctx.createGain();
        oscMain.type = 'triangle';
        oscMain.frequency.setValueAtTime(freq, onset);

        gainMain.gain.setValueAtTime(0.001, onset);
        gainMain.gain.exponentialRampToValueAtTime(0.92, onset + 0.015);
        gainMain.gain.exponentialRampToValueAtTime(0.001, onset + 0.44);

        oscMain.connect(gainMain);
        gainMain.connect(compressor);
        oscMain.start(onset);
        oscMain.stop(onset + 0.46);

        // Bright octave bell shimmer for unmistakable clarity
        const oscHarmonic = ctx.createOscillator();
        const gainHarmonic = ctx.createGain();
        oscHarmonic.type = 'sine';
        oscHarmonic.frequency.setValueAtTime(freq * 2, onset);

        gainHarmonic.gain.setValueAtTime(0.001, onset);
        gainHarmonic.gain.exponentialRampToValueAtTime(0.32, onset + 0.01);
        gainHarmonic.gain.exponentialRampToValueAtTime(0.001, onset + 0.28);

        oscHarmonic.connect(gainHarmonic);
        gainHarmonic.connect(compressor);
        oscHarmonic.start(onset);
        oscHarmonic.stop(onset + 0.3);
      });

      window.setTimeout(() => {
        ctx.close().catch(() => {});
      }, 1200);
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(startChime).catch(startChime);
    } else {
      startChime();
    }
  } catch {
    // Gracefully ignore autoplay restrictions
  }
}

export function triggerOrderPushNotification(title: string, body: string, playSound = true): void {
  if (playSound) {
    playOrderAlertChime();
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, {
        body,
        tag: `vexiso-alert-${Date.now()}`,
      });
    } catch {
      // Embedded iframes may block Notification constructor; chime & in-app toast already work
    }
  }
}

export function isCategoryEnabled(
  prefs: NotificationPreferences,
  category: NotificationCategory
): boolean {
  return Boolean(prefs.categories[category]);
}
