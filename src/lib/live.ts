import { useEffect, useMemo, useRef, useState } from 'react';
import { ROOM } from './room';
import { supabase } from './supabase';
import { serverNow, syncClock } from './clock';
import { applyMode } from './mode';
import { metric } from './metrics';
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
/** `echo`: also update this very screen now (the channel does not send our own messages back). */
export function broadcastGame(g: Game, echo = false) {
  void fast?.send({ type: 'broadcast', event: 'game', payload: g });
  if (echo) dispatchEvent(new CustomEvent(LOCAL_GAME, { detail: g }));
}
/**
 * Tell every screen that a table just changed, so they fetch it now instead of waiting for the
 * database change to come round (which can take a while, or get lost and wait for the safety refetch).
 */
export function ping(t: 'counts' | 'scores' | 'pairs') {
  void fast?.send({ type: 'broadcast', event: 'ping', payload: { t } });
  // The channel does not echo our own messages (self: false), so the screen that wrote the change
  // (usually the panel) refreshes itself right away instead of waiting for the safety refetch.
  dispatchEvent(new CustomEvent(LOCAL_PING, { detail: t }));
}
const LOCAL_PING = 'jn-local-ping';
const LOCAL_GAME = 'jn-local-game';
type Via = 'load' | 'broadcast' | 'change' | 'ping' | 'safety';
const newer = (a: Game | null, b: Game) => !a || !a.updated_at || !b.updated_at || Date.parse(b.updated_at) >= Date.parse(a.updated_at);

export interface LiveOptions {
  /** Fetch the answer counters only when this says so (phones only need them for the race). Default: always. */
  countsWhen?: (g: Game | null) => boolean;
}

/** Safety refetch while the live channel is up (it only covers lost messages) and while it is down (it keeps the game moving). */
export const SAFETY_MS = { online: 8000, offline: 3000 };

/** Public game state, kept live over Supabase Realtime with a periodic safety refetch. */
export function useLive(opts: LiveOptions = {}): Live {
  const countsWhen = useRef(opts.countsWhen); // read once: each screen passes fixed options
  const [game, setGame] = useState<Game | null>(null);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [scores, setScores] = useState<ScoreEvent[]>([]);
  const [counts, setCounts] = useState<Count[]>([]);
  const [online, setOnline] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    // Measurements: the first time each change reaches this screen, how late it is (server clock).
    const seenGame = new Set<string>();
    let lastCount = 0, lastScoreId = 0, gameNow: Game | null = null;
    const ctx = () => ({ round: gameNow?.round, phase: gameNow?.phase });
    const take = (g: Game, via: Via) => {
      applyMode(g.mode);
      if (g.updated_at && !seenGame.has(g.updated_at)) {
        seenGame.add(g.updated_at);
        if (via !== 'load') metric('game', serverNow() - Date.parse(g.updated_at), { round: g.round, phase: g.phase, meta: { via, step: g.step } });
      }
      const prev = gameNow;
      setGame((cur) => {
        const next = newer(cur, g) && JSON.stringify(cur) !== JSON.stringify(g) ? g : cur;
        gameNow = next;
        return next;
      });
      // A new question, phase or round usually comes with new points or reset counters: catch up now.
      if (via !== 'load' && prev && (prev.round !== g.round || prev.phase !== g.phase || prev.item !== g.item)) {
        fetchScores(via); fetchCounts(via);
      }
    };
    const fetchGame = async (via: Via = 'load') => {
      const { data } = await inRoom(supabase.from('game').select('*').eq('id', 1)).single();
      if (alive.current && data) take(data as Game, via);
    };
    // Refetches that bring back the same data keep the old array, so nothing re-renders.
    const same = <T,>(next: T) => (cur: T) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next);
    const fetchPairs = async () => {
      const { data } = await inRoom(supabase.from('pairs').select('*')).order('slot');
      if (alive.current && data) setPairs(same(data as Pair[]));
    };
    const fetchScores = async (via: Via = 'load') => {
      const { data } = await inRoom(supabase.from('score_events').select('*')).order('id');
      if (!alive.current || !data) return;
      const rows = data as (ScoreEvent & { created_at?: string })[];
      const fresh = rows.filter((r) => (r.id ?? 0) > lastScoreId);
      if (fresh.length && lastScoreId && via !== 'load') {
        const newest = Math.max(...fresh.map((r) => Date.parse(r.created_at ?? '')).filter(Number.isFinite));
        if (Number.isFinite(newest)) metric('scores', serverNow() - newest, { ...ctx(), meta: { via, n: fresh.length } });
      }
      lastScoreId = Math.max(lastScoreId, ...rows.map((r) => r.id ?? 0));
      setScores(same(rows as ScoreEvent[]));
    };
    const fetchCounts = async (via: Via = 'load') => {
      if (countsWhen.current && !countsWhen.current(gameNow)) return;
      const { data } = await inRoom(supabase.from('answer_counts').select('*'));
      if (!alive.current || !data) return;
      const rows = data as (Count & { updated_at?: string })[];
      const newest = Math.max(0, ...rows.map((r) => Date.parse(r.updated_at ?? '')).filter(Number.isFinite));
      if (newest > lastCount && lastCount && via !== 'load') metric('count', serverNow() - newest, { ...ctx(), meta: { via } });
      lastCount = Math.max(lastCount, newest);
      setCounts(same(rows.map(({ updated_at: _u, ...c }) => c) as Count[]));
    };
    const all = () => Promise.all([fetchGame(), fetchPairs(), fetchScores(), fetchCounts()]);

    // Measurements: a live channel that drops (e.g. the project went over its realtime message cap) and how long it took to come back.
    const down: Record<string, number> = {};
    const watch = (ch: string, status: string) => {
      if (!alive.current) return;
      if (status === 'SUBSCRIBED') {
        if (down[ch]) { metric('reconnect', Date.now() - down[ch], { ...ctx(), meta: { ch } }); delete down[ch]; }
      } else if (!down[ch] && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')) {
        down[ch] = Date.now();
        metric('disconnect', 0, { ...ctx(), meta: { ch, status } });
      }
    };

    syncClock();
    all();
    let up = false;
    const ch = supabase
      .channel('live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game', ...roomFilter }, (p) => {
        if (p.new && (p.new as Game).id) take(p.new as Game, 'change');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pairs', ...roomFilter }, () => fetchPairs())
      // Points and answer counters arrive by the fast ping only (whoever writes them sends it), not also as
      // database changes: that halved the realtime messages, whose per-second cap is shared by every game.
      .subscribe((status) => {
        up = status === 'SUBSCRIBED';
        setOnline(up);
        watch('db', status);
        if (status === 'SUBSCRIBED') all();
      });
    const onPing = (t?: string) => {
      if (t === 'counts') fetchCounts('ping');
      else if (t === 'scores') fetchScores('ping');
      else if (t === 'pairs') fetchPairs();
    };
    const fastCh = supabase.channel('juego-directo' + (ROOM ? '-' + ROOM : ''), { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'game' }, ({ payload }) => { if (payload?.id) take(payload as Game, 'broadcast'); })
      .on('broadcast', { event: 'ping' }, ({ payload }) => onPing(payload?.t))
      .subscribe((status) => watch('fast', status));
    fast = fastCh;
    const onLocal = (e: Event) => onPing((e as CustomEvent).detail);
    addEventListener(LOCAL_PING, onLocal);
    const onLocalGame = (e: Event) => take((e as CustomEvent).detail as Game, 'broadcast');
    addEventListener(LOCAL_GAME, onLocalGame);
    // Safety net: the game and the counters every 8 s while the live channel is up (in case a message
    // gets lost), every 3 s while it is down (the game keeps moving without it); the points half as often.
    // A hidden tab (TV in the background, locked phone) skips it: it catches up when it becomes visible.
    let tick = 0, lastSafety = 0;
    const safety = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'hidden' || now - lastSafety < (up ? SAFETY_MS.online : SAFETY_MS.offline) - 100) return;
      lastSafety = now;
      // Waiting for players (after «Volver a jugar» they arrive within the first seconds, while this page is still connecting).
      if (ROOM && gameNow?.round === 0) fetchPairs();
      fetchGame('safety'); fetchCounts('safety'); if (++tick % 2 === 0) fetchScores('safety');
    }, 1000);
    const resync = setInterval(() => syncClock(3), 4 * 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') { syncClock(); all(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      clearInterval(safety); clearInterval(resync);
      if (fast === fastCh) fast = null;
      supabase.removeChannel(fastCh);
      document.removeEventListener('visibilitychange', onVisible);
      removeEventListener(LOCAL_PING, onLocal);
      removeEventListener(LOCAL_GAME, onLocalGame);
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
