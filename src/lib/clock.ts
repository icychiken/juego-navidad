import { useEffect, useState } from 'react';
import { rpc } from './supabase';

let offset = 0; // serverTime - localTime, ms

/**
 * Several round trips; the fastest one is the most accurate (its error is at most half its RTT).
 * Re-synced on reconnect, when the page becomes visible and every few minutes (see useLive).
 */
export async function syncClock(samples = 5) {
  let best = Infinity, bestOffset = offset;
  for (let i = 0; i < samples; i++) {
    try {
      const t0 = Date.now();
      const s = await rpc<string>('server_now');
      const t1 = Date.now();
      if (t1 - t0 < best) { best = t1 - t0; bestOffset = Date.parse(s) - (t0 + t1) / 2; }
    } catch { /* try the next sample */ }
  }
  if (best < Infinity) offset = bestOffset;
}

export const serverNow = () => Date.now() + offset;

/** Seconds left until `endsAt` (server time), ticking 4× per second. Null when there is no timer. */
export function useCountdown(endsAt: string | null): number | null {
  const calc = () => (endsAt ? Math.max(0, (Date.parse(endsAt) - serverNow()) / 1000) : null);
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    if (!endsAt) return;
    const id = setInterval(() => setLeft(calc()), 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);
  return left;
}
