import { matchOneR3, defaultRaceBet, scoreR7, scoreYear, yearMultipliers, type BoardSlot, type R4Guess } from './scoring';
import { matches } from './text';
import type { Answer, Item } from './types';

/** R3: matched board slots per pair — the host's choice wins over the automatic match. */
export function r3Matched(item: Item | undefined, answers: Answer[]): Record<string, number[]> {
  const board: BoardSlot[] = item?.solution?.board ?? [];
  const out: Record<string, number[]> = {};
  for (const a of answers) {
    if (item && a.idx !== item.idx) continue;
    // One answer per team: only the first counts (older payloads may hold up to three).
    out[a.pair_id] = a.payload?.host?.slots ?? matchOneR3(board, a.payload?.answers?.[0]);
  }
  return out;
}

/** R4: one entry per guessing pair — first matching guess time, Catalan if it matched the Catalan word. */
export function r4Guesses(item: Item | undefined, answers: Answer[]): (R4Guess & { answerId: number; texts: string[] })[] {
  const accept: string[] = item?.solution?.accept ?? [];
  const ca: string[] = [item?.solution?.word?.ca, ...(item?.solution?.accept_ca ?? [])].filter(Boolean);
  return answers
    .filter((a) => !item || a.idx === item.idx)
    .map((a) => {
      const gs: { text: string; at: string }[] = a.payload?.guesses ?? [];
      const hit = gs.find((x) => matches(x.text, accept, true));
      const h = a.payload?.host ?? {};
      const correct = h.correct ?? !!hit;
      const at = hit?.at ?? gs[gs.length - 1]?.at ?? a.created_at;
      const catalan = h.catalan ?? (!!hit && matches(hit.text, ca, true));
      return { pair_id: a.pair_id, at, correct, catalan, answerId: a.id, texts: gs.map((x) => x.text) };
    });
}

/** R7: correct if the host marked it, otherwise automatic match. */
export function r7Correct(item: Item | undefined, a: Answer | undefined): boolean {
  if (!a) return false;
  if (typeof a.payload?.host?.correct === 'boolean') return a.payload.host.correct;
  return matches(a.payload?.text ?? '', item?.solution?.accept ?? [], true);
}

/** R6: solved QRs per pair and the time the last one was solved (when all are done). */
export function r6Progress(pairIds: string[], answers: Answer[], total: number) {
  return pairIds.map((pair_id) => {
    const mine = answers.filter((a) => a.pair_id === pair_id && a.round === 6);
    const last = mine.map((a) => a.created_at).sort().at(-1) ?? null;
    return { pair_id, solved: mine.length, finishedAt: mine.length >= total && total > 0 ? last : null };
  });
}

/** R6 race: each pair's horse and bet (a missing bet counts as the minimum). */
export function raceEntries(
  answers: Answer[],
  scores: { pair_id: string; round: number; points: number }[],
): { pair_id: string; horse: number; bet: number; betPlaced: boolean }[] {
  return answers
    .filter((a) => a.round === 6 && a.idx === 0 && typeof a.payload?.horse === 'number')
    .map((a) => {
      const before = scores.filter((s) => s.pair_id === a.pair_id && s.round !== 6).reduce((x, s) => x + s.points, 0);
      const placed = typeof a.payload?.bet === 'number';
      return { pair_id: a.pair_id, horse: a.payload.horse as number, bet: placed ? a.payload.bet : defaultRaceBet(before), betPlaced: placed };
    });
}

export interface FinalRow { pair_id: string; bet: number; text: string; correct: boolean; distance: number | null; points: number }

/** R7: one row per joined pair for the current question, with its result and points. */
export function finalRows(item: Item | undefined, answers: Answer[], pairIds: string[]): FinalRow[] {
  if (!item) return [];
  const mine = (id: string) => answers.find((a) => a.pair_id === id && a.idx === item.idx);
  const base = pairIds.map((id) => ({ pair_id: id, bet: mine(id)?.payload?.bet ?? 0, text: mine(id)?.payload?.text ?? '' }));
  if (item.kind === 'final_year') {
    const year = Number(item.solution?.year);
    const m = yearMultipliers(year, base);
    const pts = scoreYear(year, base, item.idx);
    return base.map((b) => ({
      ...b, correct: m[b.pair_id]?.mult > 0,
      distance: Number.isFinite(m[b.pair_id]?.distance) ? m[b.pair_id].distance : null,
      points: pts.find((p) => p.pair_id === b.pair_id)?.points ?? 0,
    }));
  }
  return base.map((b) => {
    const correct = r7Correct(item, mine(b.pair_id));
    return { ...b, correct, distance: null, points: scoreR7([{ pair_id: b.pair_id, bet: b.bet, correct }], item.idx)[0]?.points ?? 0 };
  });
}
