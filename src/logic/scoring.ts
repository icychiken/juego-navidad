import { matches } from './text';
import { RACE_PAYOUT } from '../config/horses';
import type { Pair, ScoreEvent } from './types';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** R1: 100 if correct + up to 50 for speed (linear over the question time). */
export function scoreR1(
  correctIndex: number,
  answers: { pair_id: string; payload: { choice: number }; created_at: string }[],
  startedAt: string,
  seconds: number,
  idx: number,
): ScoreEvent[] {
  const t0 = Date.parse(startedAt);
  return answers
    .filter((a) => a.payload?.choice === correctIndex)
    .map((a) => {
      const elapsed = (Date.parse(a.created_at) - t0) / 1000;
      const bonus = Math.round(50 * clamp01(1 - elapsed / seconds));
      return { pair_id: a.pair_id, round: 1, points: 100 + bonus, reason: `Pregunta ${idx + 1}` };
    });
}

/** R2: places 300/200/150, any other pair that completed 100. */
export function scoreR2(order: string[], completed: string[], idx: number): ScoreEvent[] {
  const table = [300, 200, 150];
  const evs: ScoreEvent[] = order.map((pair_id, i) => ({
    pair_id, round: 2, points: table[i] ?? 100, reason: `Reto ${idx + 1}: ${i + 1}.º`,
  }));
  for (const pair_id of completed) {
    if (!order.includes(pair_id)) evs.push({ pair_id, round: 2, points: 100, reason: `Reto ${idx + 1}: completado` });
  }
  return evs;
}

export interface BoardSlot { text: { es: string; en?: string }; count: number; aliases?: string[] }

/** R3: which board slots a pair's answers hit (each slot once). */
export function autoMatchR3(board: BoardSlot[], answers: string[]): number[] {
  const hit = new Set<number>();
  for (const ans of answers) {
    board.forEach((s, i) => {
      if (matches(ans, [s.text.es, ...(s.text.en ? [s.text.en] : []), ...(s.aliases ?? [])], true)) hit.add(i);
    });
  }
  return [...hit].sort((a, b) => a - b);
}

/** R3 with one answer per team: the single board slot it matches (the most voted if several). */
export function matchOneR3(board: BoardSlot[], answer: string | undefined): number[] {
  if (!answer?.trim()) return [];
  const hits = autoMatchR3(board, [answer]);
  if (hits.length <= 1) return hits;
  return [hits.reduce((best, i) => ((board[i]?.count ?? 0) > (board[best]?.count ?? 0) ? i : best), hits[0])];
}

/** R3: 40 points per relative who gave the matched answer (one answer per pair). */
export function scoreR3(board: BoardSlot[], matched: Record<string, number[]>, idx: number): ScoreEvent[] {
  return Object.entries(matched)
    .map(([pair_id, slots]) => ({
      pair_id, round: 3,
      points: [...new Set(slots)].reduce((s, i) => s + 40 * (board[i]?.count ?? 0), 0),
      reason: `Encuesta ${idx + 1}`,
    }))
    .filter((e) => e.points > 0);
}

export interface R4Guess { pair_id: string; at: string; correct: boolean; catalan: boolean }

/** R4: first correct 150, others 75, +25 if in Catalan; drawers 25 per correct pair. */
export function scoreR4(drawer: string, guesses: R4Guess[], idx: number): ScoreEvent[] {
  const right = guesses
    .filter((g) => g.correct && g.pair_id !== drawer)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const seen = new Set<string>();
  const evs: ScoreEvent[] = [];
  for (const g of right) {
    if (seen.has(g.pair_id)) continue;
    seen.add(g.pair_id);
    const base = evs.length === 0 ? 150 : 75;
    evs.push({ pair_id: g.pair_id, round: 4, points: base + (g.catalan ? 25 : 0), reason: `Dibujo ${idx + 1}` });
  }
  if (evs.length) evs.push({ pair_id: drawer, round: 4, points: 25 * evs.length, reason: `Dibujo ${idx + 1} (dibujantes)` });
  return evs;
}

/** R5: 30 per vote received, +100 to the most voted (all tied, if any votes). */
export function scoreR5(
  answers: { id: number; pair_id: string }[],
  votes: { voter: string; answer_id: number }[],
  idx: number,
): ScoreEvent[] {
  const count = new Map<number, number>();
  for (const v of votes) {
    const a = answers.find((x) => x.id === v.answer_id);
    if (!a || a.pair_id === v.voter) continue;
    count.set(a.id, (count.get(a.id) ?? 0) + 1);
  }
  const max = Math.max(0, ...count.values());
  return answers
    .map((a) => {
      const n = count.get(a.id) ?? 0;
      return { pair_id: a.pair_id, round: 5, points: 30 * n + (max > 0 && n === max ? 100 : 0), reason: `Frase ${idx + 1}` };
    })
    .filter((e) => e.points > 0);
}

/** R6: 50 per solved QR + finish bonus 400/300/200/100/50 for pairs that solved all. */
export function scoreR6(progress: { pair_id: string; solved: number; finishedAt: string | null }[], total: number): ScoreEvent[] {
  const bonus = [400, 300, 200, 100, 50];
  const finishers = progress
    .filter((p) => p.solved >= total && p.finishedAt)
    .sort((a, b) => Date.parse(a.finishedAt!) - Date.parse(b.finishedAt!));
  return progress
    .map((p) => {
      const place = finishers.findIndex((f) => f.pair_id === p.pair_id);
      return { pair_id: p.pair_id, round: 6, points: 50 * p.solved + (place >= 0 ? bonus[place] ?? 0 : 0), reason: 'Búsqueda' };
    })
    .filter((e) => e.points > 0);
}

/** R6 race: the bet if a pair placed none — the minimum, or everything they have if that is less. */
export const defaultRaceBet = (totalBefore: number, min = 200) => Math.min(min, Math.max(0, totalBefore));

/** R6 race: bet × payout of the horse's place (3, 1, 0, −1, −1, −1). */
export function scoreRace(order: number[], entries: { pair_id: string; horse: number; bet: number }[]): ScoreEvent[] {
  return entries
    .map((e) => {
      const place = order.indexOf(e.horse);
      const mult = RACE_PAYOUT[place] ?? 0;
      return { pair_id: e.pair_id, round: 6, points: e.bet * mult, reason: `Carrera: ${place + 1}.º (${mult >= 0 ? '×' : ''}${mult})` };
    })
    .filter((e) => e.points !== 0);
}

/** R7 text question: win or lose the bet. */
export function scoreR7(entries: { pair_id: string; bet: number; correct: boolean }[], idx = 0): ScoreEvent[] {
  return entries
    .filter((e) => e.bet > 0)
    .map((e) => ({ pair_id: e.pair_id, round: 7, points: e.correct ? e.bet : -e.bet, reason: `Final ${idx + 1}` }));
}

/** First 3–4 digit number in a free-text answer ("hacia 1880" → 1880). */
export function parseYear(s: string | undefined | null): number | null {
  const m = (s ?? '').match(/\d{3,4}/);
  return m ? Number(m[0]) : null;
}

/** R7 year question: exact ×2; otherwise the closest ×1, the second closest 0, the rest lose the bet. Ties share. */
export function yearMultipliers(year: number, entries: { pair_id: string; text?: string }[]): Record<string, { distance: number; mult: number }> {
  const ds = entries.map((e) => { const y = parseYear(e.text); return { id: e.pair_id, d: y === null ? Infinity : Math.abs(y - year) }; });
  const distinct = [...new Set(ds.map((x) => x.d).filter(Number.isFinite))].sort((a, b) => a - b);
  const [d1, d2] = distinct;
  return Object.fromEntries(ds.map((x) => {
    const mult = !Number.isFinite(x.d) ? -1 : x.d === d1 ? (d1 === 0 ? 2 : 1) : x.d === d2 ? 0 : -1;
    return [x.id, { distance: x.d, mult }];
  }));
}

export function scoreYear(year: number, entries: { pair_id: string; bet: number; text?: string }[], idx = 0): ScoreEvent[] {
  const m = yearMultipliers(year, entries);
  return entries
    .map((e) => ({ pair_id: e.pair_id, round: 7, points: e.bet * (m[e.pair_id]?.mult ?? -1), reason: `Final ${idx + 1}` }))
    .filter((e) => e.points !== 0);
}

/** Year guess: exact = 1, within 5 years = 0.5, further (or no year) = 0. */
export function yearFactor(guess: string | number | undefined | null, year: number): 0 | 0.5 | 1 {
  const y = parseYear(guess == null ? '' : String(guess));
  if (y === null || !Number.isFinite(year)) return 0;
  const d = Math.abs(y - year);
  return d === 0 ? 1 : d <= 5 ? 0.5 : 0;
}

/** Humming round: a song and the names it also goes by. */
export interface HumSolution { song: { title: string; artist: string; year: number }; accept_title?: string[]; accept_artist?: string[] }
export interface HumPayload { title?: string; artist?: string; year?: string; host?: { title?: boolean; artist?: boolean } }
export const HUM_POINTS = { title: 100, artist: 50, year: 50, hummer: 25 };

/** What a guess got right; the presenter's tick or cross wins over the automatic match. */
export function humHits(sol: HumSolution, a: HumPayload): { title: boolean; artist: boolean; year: 0 | 0.5 | 1 } {
  const titles = [sol.song.title, ...(sol.accept_title ?? [])];
  const artists = [sol.song.artist, ...(sol.accept_artist ?? [])];
  return {
    title: a.host?.title ?? matches(a.title ?? '', titles, true),
    artist: a.host?.artist ?? matches(a.artist ?? '', artists, true),
    year: yearFactor(a.year, Number(sol.song.year)),
  };
}

/** Humming round: title 100, artist 50, year 50 (25 within 5 years); the hummer 25 per guessed title. */
export function scoreHum(sol: HumSolution, answers: { pair_id: string; payload: HumPayload }[], hummer: string, idx: number): ScoreEvent[] {
  const evs: ScoreEvent[] = [];
  let titles = 0;
  for (const a of answers) {
    if (a.pair_id === hummer) continue;
    const h = humHits(sol, a.payload ?? {});
    if (h.title) titles++;
    const points = (h.title ? HUM_POINTS.title : 0) + (h.artist ? HUM_POINTS.artist : 0) + HUM_POINTS.year * h.year;
    if (points > 0) evs.push({ pair_id: a.pair_id, round: 2, points, reason: `Canción ${idx + 1}` });
  }
  if (titles) evs.push({ pair_id: hummer, round: 2, points: HUM_POINTS.hummer * titles, reason: `Canción ${idx + 1} (tararea)` });
  return evs;
}

/** How the final is bet. */
export interface FinalRules {
  minBet: number; maxBet: number;
  /** Players under this many points do not bet: each right answer gives them rescuePoints. */
  rescueBelow: number; rescuePoints: number;
  /** Year questions: exact wins the bet, within 5 years half, further loses it (instead of "closest wins"). */
  yearBands: boolean;
}
export const FAMILY_FINAL: FinalRules = { minBet: 0, maxBet: 300, rescueBelow: 0, rescuePoints: 0, yearBands: false };

/** Turrón dorado: doubles a pair's points in the round it was played (rounds 1–6). */
export function applyTurron(evs: ScoreEvent[], pairs: Pick<Pair, 'id' | 'turron_round'>[]): ScoreEvent[] {
  return evs.map((e) => {
    const p = pairs.find((x) => x.id === e.pair_id);
    return p && e.round <= 6 && p.turron_round === e.round && e.points > 0
      ? { ...e, points: e.points * 2, reason: `${e.reason} ×2 turrón` }
      : e;
  });
}

export function totals(events: { pair_id: string; points: number }[], pairIds: string[]): Record<string, number> {
  const t: Record<string, number> = Object.fromEntries(pairIds.map((id) => [id, 0]));
  for (const e of events) if (e.pair_id in t) t[e.pair_id] += e.points;
  return t;
}

export interface Ranked<P> { pair: P; total: number; place: number }

/** Sorted by points (desc), ties share the same place; stable by slot. */
export function ranking<P extends { id: string; slot: number }>(pairs: P[], t: Record<string, number>): Ranked<P>[] {
  const sorted = [...pairs].sort((a, b) => (t[b.id] ?? 0) - (t[a.id] ?? 0) || a.slot - b.slot);
  let place = 0;
  let prev: number | null = null;
  return sorted.map((pair, i) => {
    const total = t[pair.id] ?? 0;
    if (total !== prev) { place = i + 1; prev = total; }
    return { pair, total, place };
  });
}
