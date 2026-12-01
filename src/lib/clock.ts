import { useEffect, useState } from 'react';
import { rpc } from './supabase';

let offset = 0; // serverTime - localTime, ms

export async function syncClock() {
  try {
    const t0 = Date.now();
    const s = await rpc<string>('server_now');
    const t1 = Date.now();
    offset = Date.parse(s) - (t0 + t1) / 2;
  } catch { /* keep the previous offset */ }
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
