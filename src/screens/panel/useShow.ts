import { useEffect, useMemo, useState } from 'react';
import { IS_FAMILION } from '../../config/edition';
import { HORSES, RACE_MIN_BET, RIDERS_PER_HORSE } from '../../config/horses';
import { roundCfg } from '../../config/rounds';
import { host, phone } from '../../lib/api';
import { useCountdown } from '../../lib/clock';
import type { RoundData } from '../../lib/hostData';
import { broadcastGame, type Live } from '../../lib/live';
import { freeHorses, raceEntries } from '../../logic/derive';
import { LITTLE_STEP, nextPatch, type FlowCtx } from '../../logic/flow';
import { voteBoard } from '../../logic/survey';
import type { Game } from '../../logic/types';
import { autoBoards } from './survey';

function useFlowCtx(g: Game, live: Live, data: RoundData, pin: string, players: boolean): FlowCtx {
  // R3: questions everybody already voted in the welcome skip the live vote.
  const [voted, setVoted] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (g.round !== 3 || !pin) return;
    host.survey(pin).then((r) => setVoted(new Set((r ?? []).map((x) => x.idx)))).catch(() => {});
  }, [g.round, g.phase, g.item, pin]);
  return useMemo(() => {
    const joined = live.pairs.filter((p) => p.joined).sort((a, b) => a.slot - b.slot);
    return {
      waitPerformer: players,
      pairIds: joined.map((p) => p.id),
      isLittle: (idx) => !!data.items.find((i) => i.idx === idx)?.meta?.little,
      isVote: (idx) => !!data.items.find((i) => i.idx === idx)?.meta?.vote,
      preVoted: (idx) => voted.has(idx),
      isHum: (idx) => data.items.find((i) => i.idx === idx)?.kind === 'hum',
      boardSize: (idx) => data.items.find((i) => i.idx === idx)?.solution?.board?.length ?? 0,
      itemsCount: (r) => {
        if (r !== g.round) return 1;
        const n = data.items.length;
        if (r === 4) return Math.min(n, Math.max(1, joined.length));
        // Humming: everybody hums once (if there are songs enough).
        if (r === 2 && data.items.some((i) => i.kind === 'hum')) return Math.min(n, Math.max(1, joined.length));
        if (r === 6) return 1;
        return Math.min(n, roundCfg(r)?.maxItems ?? n);
      },
    };
  }, [g.round, live.pairs, data.items, voted, players]);
}

/**
 * Whoever runs the show uses this: the presenter's panel or, in Familion without a presenter, the TV
 * (`players`). It knows the next step, applies it, and does the chores that go with each screen.
 */
export function useShow(g: Game, live: Live, data: RoundData, pin: string, players = false) {
  const ctx = useFlowCtx(g, live, data, pin, players);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const left = useCountdown(g.timer_ends_at);
  const set = async (patch: Parameters<typeof host.setGame>[1]) => {
    setBusy(true); setErr('');
    try {
      // Carrera: al cerrar la elección, los equipos sin caballo reciben uno libre al azar.
      if (g.round === 6 && g.phase === 'play' && g.step === 0 && patch.step === 1) await assignFreeHorses();
      const row = await host.setGame(pin, patch);
      if (row && !row.stale) broadcastGame(row, players);
      return row;
    } catch (e) { setErr((e as Error).message); return null; } finally { setBusy(false); }
  };
  const assignFreeHorses = async () => {
    const entries = raceEntries(data.answers, live.scores, RACE_MIN_BET);
    const taken = entries.map((e) => e.horse);
    const withHorse = new Set(entries.map((e) => e.pair_id));
    const shuffled = HORSES.map((h) => h.n).sort(() => Math.random() - 0.5);
    for (const p of live.pairs.filter((x) => x.joined && !withHorse.has(x.id))) {
      // Emptiest horse first (random among equals); in Familion up to two players share a horse.
      const h = freeHorses(taken, shuffled, RIDERS_PER_HORSE)[0];
      if (h === undefined) break;
      taken.push(h);
      await host.setAnswer(pin, p.id, 6, 0, { horse: h });
    }
  };
  const next = nextPatch(g, ctx);
  // Pregunta del peque: el aviso se queda 6 s en la tele y luego sale la pregunta sola.
  const littleNotice = g.round === 1 && g.phase === 'play' && g.step === LITTLE_STEP;
  useEffect(() => {
    if (!littleNotice || !next) return;
    const id = setTimeout(() => set(next), 6000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [littleNotice, g.item]);
  const needsItems = g.round >= 1 && g.round <= 7 && g.round !== 6 && !data.loaded;
  const joined = live.pairs.filter((p) => p.joined);
  // Todos han contestado (o votado): el reloj se acorta a 3 s para no esperar en balde.
  // Los puntos por rapidez no cambian (no se toca la hora de inicio) y "+15 s" lo vuelve a alargar.
  const waitingOn = g.phase !== 'play' ? null
    : (g.round === 1 && g.step === 0) || g.round === 3 || (g.round === 5 && g.step === 0) ? live.answered
    : g.round === 5 && g.step === 1 ? live.votes : null;
  const allIn = !players && waitingOn !== null && joined.length > 0 && waitingOn >= joined.length && left !== null && left > 4;
  useEffect(() => {
    if (!allIn || left === null) return;
    void set({ timer_add: -Math.floor(left - 3) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allIn, g.item, g.step]);
  // Voted on the spot: when the vote closes (step 1), the votes become the board the teams are scored against.
  useEffect(() => {
    if (g.round !== 3 || g.phase !== 'play' || g.step !== 1 || !ctx.isVote?.(g.item)) return;
    const people = data.items.find((i) => i.idx === g.item)?.meta?.vote === 'people';
    Promise.all([phone.item(), host.survey(pin)]).then(([cur, r]) => {
      const opts = (cur?.options ?? []) as { es: string; en?: string }[];
      if (!opts.length) return;
      return host.setBoard(pin, g.item, voteBoard(opts, (r ?? []).filter((x) => x.idx === g.item), people));
    }).then(() => data.reload?.()).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.round, g.phase, g.step, g.item]);
  // Familion: nobody prepares the survey boards by hand; they are made from the answers when round 3 starts.
  useEffect(() => {
    if (!IS_FAMILION || g.round !== 3 || g.phase !== 'intro' || data.items.some((i) => i.meta?.vote)) return;
    autoBoards(pin).then((n) => { if (n) data.reload?.(); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.round, g.phase]);
  return { ctx, set, next, busy, err, left, needsItems, joined };
}
