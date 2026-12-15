import { useEffect, useRef, useState } from 'react';
import { ROOM } from './room';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

import { applyPts, upsert, type PtsMsg, type Stroke } from './ink';
export { paint, applyPts, type PtsMsg, type Stroke } from './ink';

// The last drawing survives a remount (the TV switches from play to reveal) and a reload of the
// tab (sessionStorage), so neither the TV nor the drawer's phone loses it.
const STORE = 'juego-dibujo';
function load(id: string): Stroke[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORE) ?? 'null');
    return v && v.id === id && Array.isArray(v.strokes) ? v.strokes : [];
  } catch { return []; }
}
function save(id: string, strokes: Stroke[]) {
  try { sessionStorage.setItem(STORE, JSON.stringify({ id, strokes })); } catch { /* full or blocked: the drawing just won't survive a reload */ }
}

/** Unique per drawing: the same item of a later game in the same room gets a new start time. */
export function drawId(g: { round: number; item: number; item_started_at: string | null }) {
  return `${ROOM ?? ''}-${g.round}-${g.item}-${g.item_started_at ?? ''}`;
}

/** How often the drawer sends the new points of the stroke being drawn. */
export const SEND_MS = 90;
/** The drawer re-sends the whole drawing this often, only if it changed (a safety net: viewers ask for it when they miss something). */
const FULL_MS = 10_000;

/**
 * Live drawing over a Realtime broadcast channel (nothing is stored in the database).
 * `key` names the channel; `id` must be unique per drawing (it keys the copy kept in the browser).
 * The drawer sends only the new points of each stroke; a viewer that joins late or misses a message
 * sends `need` and the drawer answers with the full drawing.
 */
export function useDrawChannel(key: string, role: 'drawer' | 'viewer', id = key) {
  const [strokes, setStrokesState] = useState<Stroke[]>(() => load(id));
  const chRef = useRef<RealtimeChannel | null>(null);
  const strokesRef = useRef<Stroke[]>(strokes);
  const setStrokes = (next: Stroke[]) => { strokesRef.current = next; setStrokesState(next); save(id, next); };

  useEffect(() => {
    setStrokes(load(id));
    const ch = supabase.channel('draw-' + (ROOM ? ROOM + '-' : '') + key, { config: { broadcast: { self: false } } });
    let lastNeed = 0;
    const need = () => {
      const now = Date.now();
      if (now - lastNeed < 1500) return;
      lastNeed = now;
      ch.send({ type: 'broadcast', event: 'need', payload: {} });
    };
    const sendFull = () => ch.send({ type: 'broadcast', event: 'full', payload: { strokes: strokesRef.current } });
    if (role === 'viewer') {
      ch.on('broadcast', { event: 'pts' }, ({ payload }) => {
        const r = applyPts(strokesRef.current, payload as PtsMsg);
        if (r.gap) need(); else setStrokes(r.strokes);
      });
      ch.on('broadcast', { event: 'stroke' }, ({ payload }) => setStrokes(upsert(strokesRef.current, payload as Stroke)));
      ch.on('broadcast', { event: 'full' }, ({ payload }) => setStrokes((payload as { strokes: Stroke[] }).strokes));
      ch.on('broadcast', { event: 'clear' }, () => setStrokes([]));
    } else {
      ch.on('broadcast', { event: 'need' }, () => sendFull());
    }
    ch.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      // Every (re)join: a viewer asks for what it missed; a drawer (maybe just reloaded) pushes what it has.
      if (role === 'viewer') need(); else if (strokesRef.current.length) sendFull();
    });
    chRef.current = ch;
    let full: ReturnType<typeof setInterval> | undefined;
    if (role === 'drawer') {
      let sent: Stroke[] | null = null;
      full = setInterval(() => {
        if (strokesRef.current === sent) return;
        sent = strokesRef.current;
        sendFull();
      }, FULL_MS);
    }
    return () => { if (full) clearInterval(full); supabase.removeChannel(ch); chRef.current = null; };
  }, [key, role, id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Drawer: the stroke `s` now has these points; `at` is how many of them the viewers already have. */
  const send = (s: Stroke, at: number) => {
    setStrokes(upsert(strokesRef.current, s));
    const msg: PtsMsg = { id: s.id, color: s.color, w: s.w, at, pts: s.pts.slice(at) };
    chRef.current?.send({ type: 'broadcast', event: 'pts', payload: msg });
  };
  const clear = () => {
    setStrokes([]);
    chRef.current?.send({ type: 'broadcast', event: 'clear', payload: {} });
  };
  return { strokes, send, clear };
}
