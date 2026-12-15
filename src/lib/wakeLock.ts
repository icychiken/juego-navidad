import { useEffect } from 'react';

/**
 * Keeps the screen on while `active` (TV all the time, phones while a question is open), where the
 * browser supports it. The browser drops the lock when the tab is hidden, so it is asked again on return.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!active || !wl) return;
    let lock: { release: () => Promise<void> } | null = null;
    let on = true;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      wl.request('screen').then((l) => { if (on) lock = l; else void l.release(); }).catch(() => { /* battery saver, or not allowed: nothing to do */ });
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { on = false; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
  }, [active]);
}
