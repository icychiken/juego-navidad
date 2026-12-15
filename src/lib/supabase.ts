import { createClient } from '@supabase/supabase-js';
import { IS_FAMILION } from '../config/edition';
import { ROOM } from './room';

// Publishable key: safe to ship in the browser. All writes go through RPCs that check a pair token or the host PIN.
// Familion has its own project, with rooms; every request carries the room (x-room header).
// VITE_SUPABASE_URL / VITE_SUPABASE_KEY point a local build at another project (e.g. `supabase start`)
// for tests; the published builds never set them.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
  || (IS_FAMILION ? 'https://drmmfwijuhmyqfqsnwxh.supabase.co' : 'https://qfphzqqlmtiupdvxuwpy.supabase.co');
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY
  || (IS_FAMILION ? 'sb_publishable_YCZ4DbK5ueUyjfTIfZKRKA_BwBK2o3B' : 'sb_publishable_Mx3hci-bhfJP1uIQU7pTuQ_EfifGXyv');

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: ROOM ? { 'x-room': ROOM } : {} },
  // Heartbeat in a worker so a phone with the screen locked keeps (or quickly regains) its connection.
  realtime: {
    params: { eventsPerSecond: 60 },
    worker: true,
    heartbeatCallback: (status) => { if (status === 'disconnected' || status === 'timeout') supabase.realtime.connect(); },
  },
});

export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
