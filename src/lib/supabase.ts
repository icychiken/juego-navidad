import { createClient } from '@supabase/supabase-js';

// Publishable key: safe to ship in the browser. All writes go through RPCs that check a pair token or the host PIN.
export const SUPABASE_URL = 'https://qfphzqqlmtiupdvxuwpy.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Mx3hci-bhfJP1uIQU7pTuQ_EfifGXyv';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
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
