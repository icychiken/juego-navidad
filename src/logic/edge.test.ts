// Edge cases of the scoring that a real Christmas game can hit.
import { describe, expect, it } from 'vitest';
import { applyTurron, ranking, scoreR1, scoreR4, scoreR5, scoreRace, totals } from './scoring';
import { finalRows, raceEntries } from './derive';
import type { Answer, Item } from './types';

const FAM = { minBet: 100, maxBet: Infinity, rescueBelow: 100, rescuePoints: 200, yearBands: true };
const ans = (pair_id: string, round: number, idx: number, payload: Record<string, unknown>, id = 1): Answer =>
  ({ id, pair_id, round, idx, payload, created_at: '2026-12-24T20:00:00Z' }) as unknown as Answer;

describe('scoring edge cases', () => {
  it('R1: an answer stamped before the start (clock skew) gets at most the full bonus', () => {
    const e = scoreR1(0, [{ pair_id: 'a', payload: { choice: 0 }, created_at: '2026-12-24T19:59:59Z' }], '2026-12-24T20:00:00Z', 20, 0);
    expect(e[0].points).toBe(150);
  });
  it('R1: a late answer still scores 100 without bonus', () => {
    const e = scoreR1(0, [{ pair_id: 'a', payload: { choice: 0 }, created_at: '2026-12-24T20:00:30Z' }], '2026-12-24T20:00:00Z', 20, 0);
    expect(e[0].points).toBe(100);
  });
  it('R4: nobody guessed → no points, not even for the drawer', () => {
    expect(scoreR4('d', [{ pair_id: 'a', at: 'x', correct: false, catalan: false }], 0)).toEqual([]);
  });
  it('R5: voting for yourself gives nothing; a tie gives the bonus to all tied', () => {
    const e = scoreR5([{ id: 1, pair_id: 'a' }, { id: 2, pair_id: 'b' }],
      [{ voter: 'a', answer_id: 1 }, { voter: 'c', answer_id: 1 }, { voter: 'd', answer_id: 2 }], 0);
    expect(Object.fromEntries(e.map((x) => [x.pair_id, x.points]))).toEqual({ a: 130, b: 130 });
  });
  it('race: the turrón doubles a win but not a loss', () => {
    const evs = scoreRace([0, 1, 2, 3, 4, 5], [{ pair_id: 'a', horse: 0, bet: 200 }, { pair_id: 'b', horse: 5, bet: 200 }]);
    const t = applyTurron(evs.map((e) => ({ ...e })), [{ id: 'a', turron_round: 6 }, { id: 'b', turron_round: 6 }]);
    expect(t.map((e) => e.points)).toEqual([1200, -200]);
  });
  it('race: no bet placed with 0 points bets nothing (never goes negative)', () => {
    const e = raceEntries([ans('a', 6, 0, { horse: 3 })], [], 200);
    expect(e[0].bet).toBe(0);
    expect(scoreRace([0, 1, 2, 3, 4, 5], e)).toEqual([]);
  });
  it('final (Familion): under the minimum you do not bet and a right answer gives the rescue points', () => {
    const item = { round: 7, idx: 0, kind: 'final_text', solution: { accept: ['belén'] } } as unknown as Item;
    const rows = finalRows(item, [ans('a', 7, 0, { bet: 50, text: 'Belén' })], ['a'], { a: 60 }, FAM);
    expect(rows[0]).toMatchObject({ rescue: true, bet: 0, correct: true, points: 200 });
  });
  it('final (Familion): a player who never bets risks the minimum', () => {
    const item = { round: 7, idx: 0, kind: 'final_text', solution: { accept: ['belén'] } } as unknown as Item;
    const rows = finalRows(item, [], ['a'], { a: 500 }, FAM);
    expect(rows[0]).toMatchObject({ bet: 100, correct: false, points: -100 });
  });
  it('final (Familion): year 3 off with bands = half the bet, rounded', () => {
    const item = { round: 7, idx: 1, kind: 'final_year', solution: { year: 1880 } } as unknown as Item;
    const rows = finalRows(item, [ans('a', 7, 1, { bet: 333, text: '1883' })], ['a'], { a: 500 }, FAM);
    expect(rows[0].points).toBe(167);
  });
  it('ranking: equal totals share a place, the next place skips', () => {
    const p = [{ id: 'a', slot: 1 }, { id: 'b', slot: 2 }, { id: 'c', slot: 3 }];
    const r = ranking(p, totals([{ pair_id: 'a', points: 100 }, { pair_id: 'b', points: 100 }, { pair_id: 'c', points: 50 }], ['a', 'b', 'c']));
    expect(r.map((x) => x.place)).toEqual([1, 1, 3]);
  });
});

describe('race: two riders per horse (Familion)', () => {
  it('a horse with one rider still has room; with two it is full', async () => {
    const { freeHorses } = await import('./derive');
    expect(freeHorses([0, 0, 1], [0, 1, 2], 2)).toEqual([2, 1]);
    expect(freeHorses([0, 1], [0, 1, 2], 1)).toEqual([2]);
  });
  it('fills the empty horses before doubling up', async () => {
    const { freeHorses } = await import('./derive');
    const taken: number[] = [];
    for (let i = 0; i < 12; i++) taken.push(freeHorses(taken, [0, 1, 2, 3, 4, 5], 2)[0]);
    expect(taken.slice(0, 6).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(freeHorses(taken, [0, 1, 2, 3, 4, 5], 2)).toEqual([]);
  });
  it('two riders on the winner each win their own bet', () => {
    const e = scoreRace([2, 0, 1, 3, 4, 5], [{ pair_id: 'a', horse: 2, bet: 100 }, { pair_id: 'b', horse: 2, bet: 300 }]);
    expect(e.map((x) => [x.pair_id, x.points])).toEqual([['a', 300], ['b', 900]]);
  });
});
