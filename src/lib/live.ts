import { useEffect, useMemo, useRef, useState } from 'react';
import { ROOM } from './room';
import { supabase } from './supabase';
import { syncClock } from './clock';
import type { Game, Pair, ScoreEvent } from '../logic/types';
import { totals } from '../logic/scoring';

export interface Count { round: number; idx: number; kind: string; n: number }

export interface Live {
  game: Game | null;
  pairs: Pair[];
  scores: ScoreEvent[];
  counts: Count[];
  online: boolean;
  totals: Record<string, number>;
  /** Answers received for the current round/item. */
  answered: number;
  votes: number;
  /** Bumps whenever any answer changes (insert or edit) — use as a refetch key. */
  answersVersion: number;
}

/**
 * Screen changes travel twice: the host broadcasts the new game row the moment its update returns
 * (Realtime Broadcast, tens of ms) and the database change follows (postgres_changes, a few hundred
 * ms). Whichever arrives first wins; an older row never replaces a newer one.
 */
let fast: ReturnType<typeof supabase.channel> | null = null;
// Familion: only this room's rows (reads and live changes).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inRoom = <Q,>(q: Q): Q => (ROOM ? (q as any).eq('room', ROOM) : q);
const roomFilter = ROOM ? { filter: `room=eq.${ROOM}` } : {};
export function broadcastGame(g: Game) {
  void fast?.send({ type: 'broadcast', event: 'game', payload: g });
}
const newer = (a: Game | null, b: Game) => !a || !a.updated_at || !b.updated_at || Date.parse(b.updated_at) >= Date.parse(a.updated_at);

/** Public game state, kept live over Supabase Realtime with a periodic safety refetch. */
export function useLive(): Live {
  const [game, setGame] = useState<Game | null>(null);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [scores, setScores] = useState<ScoreEvent[]>([]);
  const [counts, setCounts] = useState<Count[]>([]);
  const [online, setOnline] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const take = (g: Game) => setGame((cur) => (newer(cur, g) && JSON.stringify(cur) !== JSON.stringify(g) ? g : cur));
    const fetchGame = async () => {
      const { data } = await inRoom(supabase.from('game').select('*').eq('id', 1)).single();
      if (alive.current && data) take(data as Game);
    };
    // Refetches that bring back the same data keep the old array, so nothing re-renders.
    const same = <T,>(next: T) => (cur: T) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next);
    const fetchPairs = async () => {
      const { data } = await inRoom(supabase.from('pairs').select('*')).order('slot');
      if (alive.current && data) setPairs(same(data as Pair[]));
    };
    const fetchScores = async () => {
      const { data } = await inRoom(supabase.from('score_events').select('*')).order('id');
      if (alive.current && data) setScores(same(data as ScoreEvent[]));
    };
    const fetchCounts = async () => {
      const { data } = await inRoom(supabase.from('answer_counts').select('*'));
      if (alive.current && data) setCounts(same(data as Count[]));
    };
    const all = () => Promise.all([fetchGame(), fetchPairs(), fetchScores(), fetchCounts()]);

    syncClock();
    all();
    const ch = supabase
      .channel('live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game', ...roomFilter }, (p) => {
        if (p.new && (p.new as Game).id) take(p.new as Game);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pairs', ...roomFilter }, fetchPairs)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'score_events', ...roomFilter }, fetchScores)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answer_counts', ...roomFilter }, fetchCounts)
      .subscribe((status) => {
        setOnline(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') all();
      });
    const fastCh = supabase.channel('juego-directo' + (ROOM ? '-' + ROOM : ''), { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'game' }, ({ payload }) => { if (payload?.id) take(payload as Game); })
      .subscribe();
    fast = fastCh;
    const safety = setInterval(() => { fetchGame(); fetchCounts(); }, 8000);
    const resync = setInterval(() => syncClock(3), 4 * 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') { syncClock(); all(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      clearInterval(safety); clearInterval(resync);
      if (fast === fastCh) fast = null;
      supabase.removeChannel(fastCh);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(ch);
    };
  }, []);

  return useMemo(() => {
    const cur = (kind: string) =>
      game ? counts.find((c) => c.round === game.round && c.idx === game.item && c.kind === kind)?.n ?? 0 : 0;
    return {
      game, pairs, scores, counts, online,
      totals: totals(scores, pairs.map((p) => p.id)),
      answered: cur('a'),
      votes: cur('v'),
      answersVersion: counts.reduce((s, c) => s + c.n, 0),
    };
  }, [game, pairs, scores, counts, online]);
}
