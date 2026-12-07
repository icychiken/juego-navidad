import { useEffect, useRef, useState } from 'react';
import { ROOM } from './room';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

/** A stroke in normalized coordinates (0..1 on a 4:3 canvas). */
export interface Stroke { id: string; color: string; w: number; pts: [number, number][] }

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

export function paint(cv: HTMLCanvasElement, strokes: Stroke[]) {
  const c = cv.getContext('2d');
  if (!c) return;
  const { width: W, height: H } = cv;
  c.clearRect(0, 0, W, H);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const s of strokes) {
    if (!s.pts.length) continue;
    c.strokeStyle = s.color;
    c.lineWidth = s.w * W;
    c.beginPath();
    c.moveTo(s.pts[0][0] * W, s.pts[0][1] * H);
    for (const [x, y] of s.pts.slice(1)) c.lineTo(x * W, y * H);
    if (s.pts.length === 1) c.lineTo(s.pts[0][0] * W + 0.1, s.pts[0][1] * H);
    c.stroke();
  }
}
