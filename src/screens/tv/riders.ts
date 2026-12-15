import type { Live } from '../../lib/live';
import type { Pair } from '../../logic/types';

/** Players riding horse `h` (two at most in Familion), in the order they picked it. */
export const ridersOf = (live: Live, entries: { horse: number; pair_id: string }[], h: number): Pair[] =>
  entries.filter((e) => e.horse === h).map((e) => live.pairs.find((p) => p.id === e.pair_id)).filter((p): p is Pair => !!p);

/** One line for a horse's riders: «🎅 Ana · ⛄ Bea». */
export const ridersText = (ps: Pair[]) => ps.map((p) => `${p.emoji ?? ''} ${p.team_name ?? p.members}`.trim()).join(' · ');
