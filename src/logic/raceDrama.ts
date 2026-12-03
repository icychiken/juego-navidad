import { buildRace, FINISH_TIMES } from './race';

/**
 * Suspense on top of the deterministic race. The finishing order never changes (it comes from the
 * database); we only choose, among seeds derived from the drawn one, a race whose shape is exciting:
 * several changes of leader and more than one horse still in it ten seconds from the end.
 */
const SAMPLE = 0.1;
const CLOSE = 0.03; // progress gap that still counts as "in contention"

export function analyzeRace(order: number[], seed: number) {
  const track = buildRace(order, seed);
  let leader = -1, leadChanges = 0;
  for (let t = 3; t < FINISH_TIMES[0]; t += SAMPLE) {
    const l = track.standings(t)[0];
    if (leader !== -1 && l !== leader) leadChanges++;
    leader = l;
  }
  const t10 = FINISH_TIMES[0] - 10;
  const st = track.standings(t10);
  const top = track.progress(st[0], t10);
  const contenders10 = st.filter((h) => top - track.progress(h, t10) <= CLOSE).length;
  const score = Math.min(leadChanges, 6) + contenders10 * 2;
  return { leadChanges, contenders10, score };
}

export function pickSeed(order: number[], seed: number, tries = 40): number {
  let best = seed >>> 0, bestScore = -1;
  for (let k = 0; k < tries; k++) {
    const s = (seed + k) >>> 0;
    const a = analyzeRace(order, s);
    if (a.leadChanges >= 3 && a.contenders10 >= 2) return s;
    if (a.score > bestScore) { best = s; bestScore = a.score; }
  }
  return best;
}

export type RaceEvent = { t: number; kind: 'lead' | 'final' | 'finish'; horse: number };

/** Moments worth a caption, a crowd "oooh" or a camera move. */
export function raceEvents(order: number[], seed: number): RaceEvent[] {
  const track = buildRace(order, seed);
  const ev: RaceEvent[] = [];
  const finalAt = FINISH_TIMES[0] - 8;
  let leader = track.standings(3)[0], lastLead = -Infinity;
  for (let t = 3; t < FINISH_TIMES[0] - 0.3; t += SAMPLE) {
    const l = track.standings(t)[0];
    if (l !== leader && t - lastLead >= 2.5) {
      ev.push({ t: Math.round(t * 10) / 10, kind: 'lead', horse: l });
      lastLead = t;
    }
    leader = l;
  }
  ev.push({ t: finalAt, kind: 'final', horse: track.standings(finalAt)[0] });
  ev.push({ t: FINISH_TIMES[0], kind: 'finish', horse: order[0] });
  return ev.sort((a, b) => a.t - b.t);
}
