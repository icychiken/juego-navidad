import { roundCfg } from '../config/rounds';
import { nextRound, startItem, type FlowCtx } from './flow';
import type { Answer, Game, Item, Patch, Vote } from './types';

/**
 * Familion without a presenter (game.presenter === false): the TV runs the show and one player
 * carries the remote. Pure rules; the TV applies them in screens/tv/director.tsx.
 */
export const noPresenter = (g: Game | null | undefined) => g?.presenter === false;

export type Expect = { round: number; phase: Game['phase']; item: number; step: number };
export const expectOf = (g: Game): Expect => ({ round: g.round, phase: g.phase, item: g.item, step: g.step });
export const screenKey = (g: Expect) => `${g.round}:${g.phase}:${g.item}:${g.step}`;

/** The clock was stopped on this very screen (a pause left behind by an earlier question does not count). */
export const isPaused = (g: Game) => noPresenter(g) && !!g.paused && g.paused.key === screenKey(g);

/** Rounds where one player performs: the clock waits until they say they are ready. */
export const isPreparing = (g: Game) =>
  noPresenter(g) && g.phase === 'play' && (g.round === 2 || g.round === 4) && !!g.drawer_pair && !g.timer_ends_at && !isPaused(g);

/** What a player's «Listo» refers to right now (set by the database in pairs.ready_key). */
export const readyKey = (g: Game) => (g.phase === 'intro' ? `${g.round}` : `${g.round}:${g.item}`);

/** Players the game waits for: those whose phone gives signs of life (everyone, if none does). */
export function activeIds(joined: string[], away: string[]): string[] {
  const on = joined.filter((id) => !away.includes(id));
  return on.length ? on : joined;
}

interface Data { item?: Item; answers: Answer[]; votes: Vote[]; /** R4: who already guessed it. */ guessed: string[]; /** R7: who does not bet. */ rescued: string[] }

/** Who still has something to do on this screen. Null when nobody is expected to answer. */
export function pendingIds(g: Game, active: string[], d: Data): string[] | null {
  if (g.phase !== 'play') return null;
  const mine = (id: string) => d.answers.find((a) => a.pair_id === id && a.idx === g.item)?.payload;
  const others = active.filter((id) => id !== g.drawer_pair);
  switch (g.round) {
    case 1: return active.filter((id) => !mine(id));
    case 2: return others.filter((id) => !mine(id));
    // Voting on the spot is anonymous: that part runs on the clock.
    case 3: return d.item?.meta?.vote && g.step === 0 ? null : active.filter((id) => !mine(id));
    case 4: return others.filter((id) => !d.guessed.includes(id));
    case 5:
      if (g.step === 0) return active.filter((id) => !mine(id));
      return active.filter((id) => !d.votes.some((v) => v.idx === g.item && v.voter === id)
        && d.answers.some((a) => a.idx === g.item && a.pair_id !== id && a.payload?.text));
    case 6:
      if (g.step === 0) return active.filter((id) => typeof mine(id)?.horse !== 'number');
      return g.step === 1 ? active.filter((id) => typeof mine(id)?.horse === 'number' && typeof mine(id)?.bet !== 'number') : null;
    case 7:
      if (g.step === 0) return active.filter((id) => !d.rescued.includes(id) && typeof mine(id)?.bet !== 'number');
      return active.filter((id) => !mine(id)?.text);
  }
  return null;
}

/** Seconds left on the clock once everyone has answered. Humming leaves time to complete a half-filled answer. */
export const secondsWhenAllIn = (g: Game) => (g.round === 2 ? 10 : 3);

/** Drop the question on screen without points: on to the next one, or to the scores. The race cannot be skipped once open. */
export function skipPatch(g: Game, ctx: FlowCtx): Patch | null {
  if (g.phase !== 'play' || g.round < 1 || g.round > 7 || g.round === 6 || !roundCfg(g.round)) return null;
  const expect = expectOf(g);
  if (g.item + 1 < ctx.itemsCount(g.round)) return { expect, ...startItem(g.round, g.item + 1, ctx) };
  if (g.round === 7) return { expect, round: 8, phase: 'intro', item: 0, step: 0, timer_stop: true, scoreboard_hidden: false, drawer_pair: '' };
  return { expect, phase: 'scores', step: 0, timer_stop: true };
}

/** Reveals that uncover several things go on by themselves; after the last one, the game waits for the remote. */
export function revealGoesOn(g: Game, ctx: FlowCtx): boolean {
  if (g.phase !== 'reveal') return false;
  if (g.round === 3) return g.step < ctx.boardSize(g.item);
  return g.round === 7 && g.item === ctx.itemsCount(7) - 1 && g.step < ctx.pairIds.length;
}

/** The remote's main button. Null while a question is open: there the clock is in charge. */
export function remoteLabel(g: Game, players: number): string | null {
  if (g.round === 0) return players < 2 ? null : 'Empezar la partida';
  if (g.round === 8) return ['Desvelar 3.er puesto', 'Desvelar 2.º puesto', '¡Desvelar ganador!', 'Premios especiales', 'Despedida'][g.step] ?? null;
  switch (g.phase) {
    case 'intro': return 'Empezar ya';
    case 'play': return g.round === 6 && g.step === 2 ? 'Ver resultados' : null;
    case 'reveal': return 'Siguiente';
    case 'scores': return nextRound(g.round, g.skipped) === 8 ? 'Ir al podio' : 'Siguiente ronda';
  }
}
