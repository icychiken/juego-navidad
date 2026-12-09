import { IS_FAMILION } from '../config/edition';
import { ROOM } from './room';
import { rpc } from './supabase';

/**
 * Fluency measurements (Familion only): how long each screen takes to hear about a change, how
 * long the race takes to load. Buffered and sent every few seconds in one call.
 */
type Row = { screen: string; kind: string; ms: number; round?: number; phase?: string; meta?: Record<string, unknown> };

const buf: Row[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

/** Which screen this is, from the route: tv, panel, jugar (phone), votar… */
export const screenName = () => (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'inicio').slice(0, 10);

export function metric(kind: string, ms: number, ctx: { round?: number; phase?: string; meta?: Record<string, unknown> } = {}) {
  if (!IS_FAMILION || !ROOM || !Number.isFinite(ms)) return;
  buf.push({ screen: screenName(), kind, ms: Math.round(ms), ...ctx });
  if (buf.length >= 50) flush();
  else if (!timer) timer = setTimeout(flush, 5000);
}

function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!buf.length) return;
  const rows = buf.splice(0, 50);
  rpc('log_metrics', { p_rows: rows }).catch(() => {});
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}
