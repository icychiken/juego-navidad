import { useEffect, useRef, useState } from 'react';
import { ROOM } from './room';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

import type { Stroke } from './ink';
export { paint, type Stroke } from './ink';

/**
 * Live drawing over a Realtime broadcast channel (nothing is stored).
 * The drawer re-sends the full drawing every few seconds so a TV that reloads catches up.
 */
export function useDrawChannel(key: string, role: 'drawer' | 'viewer') {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const chRef = useRef<RealtimeChannel | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  strokesRef.current = strokes;

  useEffect(() => {
    setStrokes([]);
    const ch = supabase.channel('draw-' + (ROOM ? ROOM + '-' : '') + key, { config: { broadcast: { self: false } } });
    if (role === 'viewer') {
      ch.on('broadcast', { event: 'stroke' }, ({ payload }) => {
        const s = payload as Stroke;
        setStrokes((prev) => {
          const i = prev.findIndex((x) => x.id === s.id);
          if (i < 0) return [...prev, s];
          const next = prev.slice(); next[i] = s; return next;
        });
      });
      ch.on('broadcast', { event: 'full' }, ({ payload }) => setStrokes((payload as { strokes: Stroke[] }).strokes));
      ch.on('broadcast', { event: 'clear' }, () => setStrokes([]));
    }
    ch.subscribe();
    chRef.current = ch;
    let full: ReturnType<typeof setInterval> | undefined;
    if (role === 'drawer') {
      full = setInterval(() => {
        ch.send({ type: 'broadcast', event: 'full', payload: { strokes: strokesRef.current } });
      }, 3000);
    }
    return () => { if (full) clearInterval(full); supabase.removeChannel(ch); chRef.current = null; };
  }, [key, role]);

  const send = (s: Stroke) => {
    setStrokes((prev) => {
      const i = prev.findIndex((x) => x.id === s.id);
      if (i < 0) return [...prev, s];
      const next = prev.slice(); next[i] = s; return next;
    });
    chRef.current?.send({ type: 'broadcast', event: 'stroke', payload: s });
  };
  const clear = () => {
    setStrokes([]);
    chRef.current?.send({ type: 'broadcast', event: 'clear', payload: {} });
  };
  return { strokes, send, clear };
}
