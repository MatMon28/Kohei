/**
 * Screen Wake Lock helper for Focus Mode timers.
 * Acquires `navigator.wakeLock.request('screen')` while any timer is running,
 * re-acquires on `visibilitychange` when returning to foreground, and releases when stopped.
 */

export interface WakeLockController {
  setActive: (needed: boolean) => void;
  dispose: () => void;
  isLocked: () => boolean;
}

export function createWakeLockController(onStateChange?: (locked: boolean) => void): WakeLockController {
  let needed = false;
  let sentinel: WakeLockSentinel | null = null;
  let disposed = false;

  const notify = () => onStateChange?.(Boolean(sentinel && !sentinel.released));

  const acquire = async () => {
    if (disposed || !needed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) return;
    if (sentinel && !sentinel.released) return;
    try {
      const next = await navigator.wakeLock.request('screen');
      if (disposed || !needed) {
        void next.release().catch(() => {});
        return;
      }
      sentinel = next;
      sentinel.addEventListener('release', () => {
        if (sentinel === next) sentinel = null;
        notify();
      });
      notify();
    } catch {
      notify();
    }
  };

  const release = async () => {
    const current = sentinel;
    sentinel = null;
    if (current && !current.released) {
      try { await current.release(); } catch { /* already released */ }
    }
    notify();
  };

  const onVisibility = () => {
    if (document.visibilityState === 'visible' && needed) {
      void acquire();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }

  return {
    setActive(nextNeeded: boolean) {
      if (disposed) return;
      needed = nextNeeded;
      if (needed) void acquire();
      else void release();
    },
    dispose() {
      disposed = true;
      needed = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      void release();
    },
    isLocked() {
      return Boolean(sentinel && !sentinel.released);
    },
  };
}
