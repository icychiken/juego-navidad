import { roundCfg } from '../config/rounds';
import { isPreparing } from './players';
import type { Game, Patch } from './types';

export interface FlowCtx {
  /** Items to play in a round (already capped by config / number of pairs). */
  itemsCount: (round: number) => number;
  /** R3: number of board slots of an item (reveal steps). */
  boardSize: (idx: number) => number;
  /** Pairs taking part (R4 drawer rotation and R7 reveal steps), ordered by slot. */
  pairIds: string[];
  /** R1: questions for the youngest of each pair get a big notice first (step 1, no timer). */
  isLittle?: (idx: number) => boolean;
  /** R3 voted on the spot: step 0 everyone votes an option, step 1 the teams guess the most voted. */
  isVote?: (idx: number) => boolean;
  /** R3 question already voted before the game (in the welcome): skip the live vote, go straight to guessing. */
  preVoted?: (idx: number) => boolean;
  /** R2 humming song (Familion): one player hums, the rest guess. */
  isHum?: (idx: number) => boolean;
  /** Familion without presenter: whoever hums or draws starts their own clock (see logic/players). */
  waitPerformer?: boolean;
}

/** R2 humming: seconds per song. */
export const HUM_SECONDS = 60;

/** R3 voted on the spot: seconds to vote, then seconds for the teams to guess. */
export const VOTE_SECONDS = 25;
export const GUESS_SECONDS = 20;

/** R1 step that shows the "pregunta del peque" notice before the question. */
export const LITTLE_STEP = 1;

const LAST = 7;
/** Steps of the final ceremony after the first screen: 3rd, 2nd, winner, prizes, goodbye. */
export const CEREMONY_STEPS = 5;

export function nextRound(after: number, skipped: number[]): number {
  for (let r = after + 1; r <= LAST; r++) if (!skipped.includes(r) ) return r;
  return 8;
}

export function startItem(round: number, idx: number, ctx: FlowCtx): Patch {
  const cfg = roundCfg(round)!;
  if (round === 1 && ctx.isLittle?.(idx)) return { phase: 'play', item: idx, step: LITTLE_STEP, timer_stop: true };
  const p: Patch = { phase: 'play', item: idx, step: 0 };
  if (round === 3 && ctx.isVote?.(idx) && ctx.preVoted?.(idx)) { p.step = 1; p.timer_seconds = GUESS_SECONDS; }
  else if (round === 3 && ctx.isVote?.(idx)) p.timer_seconds = VOTE_SECONDS;
  else if (round === 2 && ctx.isHum?.(idx)) p.timer_seconds = HUM_SECONDS;
  else if (round === 2) p.timer_stop = true; // an old 1-minute challenge: the host starts it by hand
  else if (cfg.seconds) p.timer_seconds = cfg.seconds;
  else p.timer_stop = true;
  const performs = round === 4 || (round === 2 && !!ctx.isHum?.(idx));
  if (performs && ctx.waitPerformer) { delete p.timer_seconds; p.timer_stop = true; }
  if (performs) p.drawer_pair = ctx.pairIds[idx % Math.max(1, ctx.pairIds.length)] ?? '';
  return p;
}

function enterRound(round: number): Patch {
  if (round === 8) return { round: 8, phase: 'intro', item: 0, step: 0, timer_stop: true, scoreboard_hidden: false, drawer_pair: '' };
  return {
    round, phase: 'intro', item: 0, step: 0, timer_stop: true, drawer_pair: '',
    ...(round >= 6 ? { scoreboard_hidden: true } : {}),
    ...(round === 6 ? { race_clear: true } : {}),
  };
}

/** The single "next" step of the show. Null when the game is over. */
export function nextPatch(g: Game, ctx: FlowCtx): Patch | null {
  const expect = { round: g.round, phase: g.phase, item: g.item, step: g.step };
  const with_ = (p: Patch): Patch => ({ expect, ...p });
  const R = g.round;

  // Podium ceremony: the presenters reveal it step by step (see Ceremony).
  if (R === 8) return g.step < CEREMONY_STEPS ? with_({ step: g.step + 1 }) : null;
  if (R === 0) return with_(enterRound(nextRound(0, g.skipped)));

  switch (g.phase) {
    case 'intro':
      if (ctx.itemsCount(R) === 0) return with_({ phase: 'scores', step: 0, timer_stop: true });
      return with_(startItem(R, 0, ctx));
    case 'play': {
      const cfg = roundCfg(R)!;
      if (ctx.waitPerformer && isPreparing(g)) return with_({ timer_seconds: R === 2 ? HUM_SECONDS : cfg.seconds ?? 60 });
      if (R === 1 && g.step === LITTLE_STEP) return with_({ step: 0, timer_seconds: cfg.seconds ?? 20 });
      if (R === 3 && g.step === 0 && ctx.isVote?.(g.item)) return with_({ step: 1, timer_seconds: GUESS_SECONDS });
      if ((R === 5 || R === 7 || R === 6) && g.step === 0) return with_({ step: 1, timer_seconds: cfg.seconds2 });
      if (R === 6 && g.step === 1) return with_({ step: 2, timer_stop: true, race_start: true });
      return with_({ phase: 'reveal', step: 0, timer_stop: true });
    }
    case 'reveal': {
      if (R === 3 && g.step < ctx.boardSize(g.item)) return with_({ step: g.step + 1 });
      // Final: solo la última pregunta se destapa equipo a equipo.
      if (R === 7 && g.item === ctx.itemsCount(7) - 1 && g.step < ctx.pairIds.length) return with_({ step: g.step + 1 });
      if (g.item + 1 < ctx.itemsCount(R)) return with_(startItem(R, g.item + 1, ctx));
      if (R === 7) return with_(enterRound(8));
      return with_({ phase: 'scores', step: 0, timer_stop: true });
    }
    case 'scores':
      return with_(enterRound(nextRound(R, g.skipped)));
  }
}

/** R2: skip the current challenge before its 60 s start (missing material). Goes to the next one, or to the scores. */
export function skipChallenge(g: Game, ctx: FlowCtx): Patch | null {
  if (g.round !== 2 || g.phase !== 'play') return null;
  const expect = { round: g.round, phase: g.phase, item: g.item, step: g.step };
  if (g.item + 1 < ctx.itemsCount(2)) return { expect, ...startItem(2, g.item + 1, ctx) };
  return { expect, phase: 'scores', step: 0, timer_stop: true };
}

/** Distinct materials of the round 2 challenges, in play order, for the "prepare this" list. */
export function materialsOf(items: { idx: number; prompt?: { es?: string } | null; meta?: { materials?: string } | null }[]): { reto: string; materials: string }[] {
  return [...items].sort((a, b) => a.idx - b.idx)
    .filter((it) => it.meta?.materials)
    .map((it) => ({ reto: (it.prompt?.es ?? '').split(':')[0].trim(), materials: it.meta!.materials! }));
}

/** Human label of what "next" will do, for the host button. */
export function nextLabel(g: Game, ctx: FlowCtx): string {
  const p = nextPatch(g, ctx);
  if (!p) return 'Fin del juego';
  if (g.round === 8) return ['Desvelar 3.er puesto', 'Desvelar 2.º puesto', '¡Desvelar ganador!', 'Premios especiales', 'Despedida'][g.step] ?? 'Siguiente';
  if (g.round === 1 && g.phase === 'play' && g.step === LITTLE_STEP) return 'Mostrar la pregunta';
  if (g.round === 3 && g.phase === 'play' && g.step === 0 && ctx.isVote?.(g.item)) return 'Cerrar votación';
  if (p.round !== undefined && p.round !== g.round) return p.round === 8 ? 'Ir al podio' : `Empezar ronda ${p.round}`;
  if (p.phase === 'play' && g.phase === 'intro') return 'Empezar';
  if (p.phase === 'play') return `Siguiente (${(p.item ?? 0) + 1}/${ctx.itemsCount(g.round)})`;
  if (g.round === 6 && g.phase === 'play') return ['Cerrar caballos y apostar', '¡Salida!', 'Ver resultados'][g.step] ?? 'Siguiente';
  if (p.step !== undefined && p.phase === undefined && g.phase === 'play') return g.round === 5 ? 'Abrir votación' : 'Abrir respuestas';
  if (p.phase === 'reveal') return 'Revelar';
  if (p.phase === 'scores') return 'Ver marcador';
  if (p.step !== undefined && g.phase === 'reveal') return 'Destapar siguiente';
  return 'Siguiente';
}
