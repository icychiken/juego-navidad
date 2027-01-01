import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PairTag } from '../../components/common';
import { SHOW_EN } from '../../config/edition';
import { FINAL_RULES } from '../../config/rounds';
import { host } from '../../lib/api';
import { serverNow } from '../../lib/clock';
import type { RoundData } from '../../lib/hostData';
import { broadcastGame, type Live } from '../../lib/live';
import { sfx } from '../../lib/sound';
import { finalRows, pointsWithout, r4Guesses } from '../../logic/derive';
import { activeIds, expectOf, isPaused, isPreparing, pendingIds, readyKey, revealGoesOn, screenKey, secondsWhenAllIn, skipPatch } from '../../logic/players';
import type { Game, Patch } from '../../logic/types';
import { playAgain } from '../../lib/rematch';
import { useAutoScore } from '../panel/autoscore';
import { useShow } from '../panel/useShow';

/** Answers are accepted 1.5 s after the bell (slow networks): the reveal waits for them. */
const GRACE_MS = 1600;
const COUNTDOWN_MS = 3000;
const REVEAL_STEP_MS = 1900;
const WATCH_MS = 5000;

/** The last order already carried out, remembered across a reload of the TV. */
const DONE_KEY = 'familion-orden';
const lastDone = () => { try { return sessionStorage.getItem(DONE_KEY) ?? ''; } catch { return ''; } };
const markDone = (id: string) => { try { sessionStorage.setItem(DONE_KEY, id); } catch { /* private mode */ } };

/**
 * Familion without a presenter: the TV runs the show, because it is the only screen with the room's key.
 * It starts a round when everyone is ready, closes a question when everyone has answered or the time is
 * up, and carries out the orders of the player with the remote. After a result it always waits for them.
 */
export function Director({ g, live, data, pin }: { g: Game; live: Live; data: RoundData; pin: string }) {
  useAutoScore(pin, g, live, data);
  const show = useShow(g, live, data, pin, true);
  const [away, setAway] = useState<string[]>([]);
  const [startAt, setStartAt] = useState<number | null>(null);

  const joinedIds = show.joined.map((p) => p.id);
  useEffect(() => {
    let on = true;
    const watch = () => host.watchPlayers(pin).then((r) => {
      if (!on || !r) return;
      setAway((cur) => (cur.join() === r.away.join() ? cur : r.away));
      if (r.game.controller !== gRef.current.controller) broadcastGame(r.game, true);
    }).catch(() => {});
    watch();
    const id = setInterval(watch, WATCH_MS);
    return () => { on = false; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, joinedIds.length]);

  const active = activeIds(joinedIds, away);
  const ready = (id: string) => live.pairs.find((p) => p.id === id)?.ready_key === readyKey(g);
  const allReady = g.phase === 'intro' && g.round >= 1 && g.round <= 7 && active.length > 0 && active.every(ready);
  const pending = useMemo(() => {
    const item = data.items.find((i) => i.idx === g.item);
    return pendingIds(g, active, {
      item, answers: data.answers, votes: data.votes,
      guessed: g.round === 4 ? r4Guesses(item, data.answers).filter((x) => x.correct).map((x) => x.pair_id) : [],
      rescued: g.round === 7 ? finalRows(item, data.answers, active, pointsWithout(live.scores, active, `r7:${g.item}`), FINAL_RULES).filter((r) => r.rescue).map((r) => r.pair_id) : [],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, data, live.scores, active.join()]);

  // What the clock below looks at: always the latest render.
  const now = { g, show, allReady, pending, performerReady: !!g.drawer_pair && ready(g.drawer_pair) };
  const ref = useRef(now);
  ref.current = now;
  const gRef = useRef(g);
  gRef.current = g;
  const pinRef = useRef(pin);
  pinRef.current = pin;

  useEffect(() => {
    let busy = false, screen = '', since = 0, shortened = '', countdown: number | null = null, sent: { at: string; until: number } | null = null;
    const apply = async (patch: Patch | null) => {
      if (!patch) return false;
      busy = true;
      try {
        const row = await ref.current.show.set(patch);
        // Wait until this screen shows the change before deciding anything else.
        if (row) sent = { at: row.updated_at, until: Date.now() + 3000 };
        return !!row;
      } finally { busy = false; }
    };
    const count = (v: number | null) => { countdown = v; setStartAt(v); };
    const tick = async () => {
      if (busy) return;
      const { g, show, allReady, pending, performerReady } = ref.current;
      if (sent && Date.parse(g.updated_at) < Date.parse(sent.at) && Date.now() < sent.until) return;
      sent = null;
      if (screenKey(g) !== screen) { screen = screenKey(g); since = Date.now(); if (countdown) count(null); }
      if (show.needsItems) return;
      const expect = expectOf(g);

      const order = g.command;
      if (order && order.id !== lastDone() && screenKey(order.expect) === screen) {
        if (order.action === 'again') {
          busy = true;
          try { if (await playAgain(pinRef.current)) markDone(order.id); } finally { busy = false; }
          return;
        }
        if (await apply(order.action === 'skip' ? skipPatch(g, show.ctx) : show.next)) markDone(order.id);
        return;
      }
      if (isPaused(g)) return;

      if (allReady) {
        if (!countdown) { count(Date.now() + COUNTDOWN_MS); return; }
        if (Date.now() >= countdown) await apply(show.next);
        return;
      }
      if (countdown) count(null);

      if (isPreparing(g)) {
        if (performerReady) await apply(show.next); // starts their clock
        return;
      }
      if (g.phase === 'play' && g.timer_ends_at) {
        const left = (Date.parse(g.timer_ends_at) - serverNow()) / 1000;
        if (left * 1000 < -GRACE_MS) { await apply(show.next); return; }
        // Once per question, so «+15 s» after that really gives more time.
        const short = secondsWhenAllIn(g);
        if (pending?.length === 0 && shortened !== screen && left > short + 1) {
          shortened = screen;
          await apply({ expect, timer_add: -Math.floor(left - short) });
        }
        return;
      }
      if (revealGoesOn(g, show.ctx) && Date.now() - since > REVEAL_STEP_MS) await apply(show.next);
    };
    const id = setInterval(() => { void tick(); }, 200);
    return () => clearInterval(id);
  }, []);

  const paused = isPaused(g);
  return (
    <AnimatePresence>
      {paused && (
        <motion.div key="pausa" className="tv-over" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div style={{ fontSize: '5em', lineHeight: 1 }} aria-hidden>⏸️</div>
          <h1 className="tv-title">En pausa</h1>
          <p style={{ margin: 0 }}>Quedan {Math.ceil(g.paused!.left)} segundos en el reloj.{SHOW_EN && <span className="sub" style={{ display: 'block', fontSize: '0.8em' }}>Paused. {Math.ceil(g.paused!.left)} seconds left.</span>}</p>
        </motion.div>
      )}
      {startAt && !paused && <CountIn key="cuenta" at={startAt} />}
    </AnimatePresence>
  );
}

/** 3, 2, 1 before a round starts. */
function CountIn({ at }: { at: number }) {
  const calc = () => Math.max(1, Math.ceil((at - Date.now()) / 1000));
  const [n, setN] = useState(calc);
  useEffect(() => { const id = setInterval(() => setN(calc()), 100); return () => clearInterval(id); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sfx.pop(); }, [n]);
  return (
    <motion.div className="tv-over" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <p style={{ margin: 0, fontSize: '1.3em' }}>¡Todos listos!</p>
      <motion.div key={n} className="display gold" style={{ fontSize: '9em', lineHeight: 1 }} initial={{ scale: 1.25, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}>{n}</motion.div>
    </motion.div>
  );
}

/** Round presentation: who has said «Listo» and who is missing. */
export function ReadyRow({ g, live }: { g: Game; live: Live }) {
  const joined = live.pairs.filter((p) => p.joined);
  const missing = joined.filter((p) => p.ready_key !== readyKey(g));
  return (
    <div className="ready-row" role="status">
      <b className="gold">{missing.length ? `Pulsa «Listo» en tu móvil · ${joined.length - missing.length} de ${joined.length}` : '¡Todos listos!'}</b>
      {missing.length > 0 && <><span className="muted">Faltan:</span>{missing.length <= 5 ? missing.map((p) => <PairTag key={p.id} pair={p} />) : <span>{missing.map((p) => p.team_name ?? p.members).join(', ')}</span>}</>}
    </div>
  );
}
