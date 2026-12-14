import { describe, expect, it } from 'vitest';
import { matches, normalize } from './text';
import {
  applyTurron, autoMatchR3, matchOneR3, ranking, scoreR1, scoreR2, scoreR3, scoreR4, scoreR5, scoreR6, scoreR7, scoreYear, totals,
} from './scoring';
import { materialsOf, nextLabel, nextPatch, nextRound, skipChallenge, type FlowCtx } from './flow';
import type { Answer, Game, Item } from './types';
import { r3Matched } from './derive';
import { stem } from './survey';
import { voteBoard } from './survey';

const T0 = '2026-12-24T20:00:00.000Z';
const at = (s: number) => new Date(Date.parse(T0) + s * 1000).toISOString();

describe('text', () => {
  it('normalizes accents, case and punctuation', () => {
    expect(normalize('  Caga Tió! ')).toBe('cagatio');
    expect(normalize('Pessebre·')).toBe('pessebre');
  });
  it('matches strict and loose', () => {
    expect(matches('caga tio', ['Caga tió'])).toBe(true);
    expect(matches('se quita los zapatos', ['zapatos'])).toBe(false);
    expect(matches('se quita los zapatos', ['zapatos'], true)).toBe(true);
    expect(matches('', ['x'])).toBe(false);
  });
});

describe('scoring', () => {
  it('R1: 100 + speed bonus up to 50, wrong = nothing', () => {
    const evs = scoreR1(2, [
      { pair_id: 'a', payload: { choice: 2 }, created_at: at(0) },
      { pair_id: 'b', payload: { choice: 2 }, created_at: at(10) },
      { pair_id: 'c', payload: { choice: 1 }, created_at: at(1) },
      { pair_id: 'd', payload: { choice: 2 }, created_at: at(25) },
    ], T0, 20, 0);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 150], ['b', 125], ['d', 100]]);
  });

  it('R2: 300/200/150 then 100 for completed', () => {
    const evs = scoreR2(['a', 'b', 'c', 'd'], ['e', 'a'], 0);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 300], ['b', 200], ['c', 150], ['d', 100], ['e', 100]]);
  });

  it('R3: auto-match and 20 per relative, slot counted once', () => {
    const board = [
      { text: { es: 'Quitarse los zapatos' }, count: 5, aliases: ['zapatillas'] },
      { text: { es: 'Pedir café' }, count: 3 },
      { text: { es: 'Saludar al perro' }, count: 1 },
    ];
    expect(autoMatchR3(board, ['se quita las zapatillas', 'zapatos fuera', 'café'])).toEqual([0, 1]);
    expect(autoMatchR3(board, ['pide cafe', 'quitarse los zapatos'])).toEqual([0]);
    const evs = scoreR3(board, { a: [0, 1, 1], b: [], c: [2] }, 0);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 320], ['c', 40]]);
  });

  it('R4: first 150, others 75, catalan +25, drawer 25 each', () => {
    const evs = scoreR4('d', [
      { pair_id: 'b', at: at(9), correct: true, catalan: false },
      { pair_id: 'a', at: at(5), correct: true, catalan: true },
      { pair_id: 'a', at: at(20), correct: true, catalan: false },
      { pair_id: 'c', at: at(3), correct: false, catalan: false },
      { pair_id: 'd', at: at(1), correct: true, catalan: false },
    ], 0);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 175], ['b', 75], ['d', 50]]);
    expect(scoreR4('d', [], 0)).toEqual([]);
  });

  it('R5: 30 per vote, +100 to top (ties), self votes ignored', () => {
    const answers = [{ id: 1, pair_id: 'a' }, { id: 2, pair_id: 'b' }, { id: 3, pair_id: 'c' }];
    const votes = [
      { voter: 'b', answer_id: 1 }, { voter: 'c', answer_id: 1 },
      { voter: 'a', answer_id: 2 }, { voter: 'd', answer_id: 2 },
      { voter: 'c', answer_id: 3 },
    ];
    const evs = scoreR5(answers, votes, 0);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 160], ['b', 160]]);
  });

  it('R6: 50 per QR + finish bonus by time', () => {
    const evs = scoreR6([
      { pair_id: 'a', solved: 5, finishedAt: at(300) },
      { pair_id: 'b', solved: 5, finishedAt: at(200) },
      { pair_id: 'c', solved: 3, finishedAt: null },
      { pair_id: 'd', solved: 0, finishedAt: null },
    ], 5);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 550], ['b', 650], ['c', 150]]);
  });

  it('R7: win or lose the bet', () => {
    const evs = scoreR7([{ pair_id: 'a', bet: 300, correct: true }, { pair_id: 'b', bet: 200, correct: false }, { pair_id: 'c', bet: 0, correct: true }]);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 300], ['b', -200]]);
  });

  it('R7 year: exact ×2, else closest ×1, second 0, rest −bet, blank loses', () => {
    const e = (pair_id: string, text: string) => ({ pair_id, bet: 100, text });
    expect(scoreYear(1882, [e('a', '1882'), e('b', 'hacia 1880'), e('c', '1890'), e('d', '')]).map((x) => [x.pair_id, x.points]))
      .toEqual([['a', 200], ['c', -100], ['d', -100]]);
    expect(scoreYear(1899, [e('a', '1900'), e('b', '1898'), e('c', '1905'), e('d', '1950')]).map((x) => [x.pair_id, x.points]))
      .toEqual([['a', 100], ['b', 100], ['d', -100]]);
  });

  it('turrón doubles only its round (1–6) and positive points', () => {
    const pairs = [{ id: 'a', turron_round: 2 }, { id: 'b', turron_round: null }];
    const evs = applyTurron([
      { pair_id: 'a', round: 2, points: 300, reason: 'x' },
      { pair_id: 'a', round: 3, points: 40, reason: 'x' },
      { pair_id: 'b', round: 2, points: 200, reason: 'x' },
    ], pairs);
    expect(evs.map((e) => e.points)).toEqual([600, 40, 200]);
  });

  it('totals and ranking with ties', () => {
    const pairs = [{ id: 'a', slot: 0 }, { id: 'b', slot: 1 }, { id: 'c', slot: 2 }];
    const t = totals([{ pair_id: 'a', points: 100 }, { pair_id: 'c', points: 300 }, { pair_id: 'b', points: 300 }, { pair_id: 'x', points: 9 }], ['a', 'b', 'c']);
    expect(t).toEqual({ a: 100, b: 300, c: 300 });
    expect(ranking(pairs, t).map((r) => [r.pair.id, r.place])).toEqual([['b', 1], ['c', 1], ['a', 3]]);
  });
});

const g = (over: Partial<Game>): Game => ({
  id: 1, round: 0, phase: 'intro', item: 0, step: 0, item_started_at: null, timer_ends_at: null,
  scoreboard_hidden: false, drawer_pair: null, skipped: [], lobby_stage: 'ready', survey_open: true, race: null, updated_at: T0, ...over,
});
const ctx: FlowCtx = { itemsCount: (r) => (r === 4 ? 3 : r === 7 ? 1 : 2), boardSize: () => 2, pairIds: ['p1', 'p2', 'p3'] };

describe('R3 one answer', () => {
  const board = [{ text: { es: 'Turrón' }, count: 5 }, { text: { es: 'Turrón de chocolate' }, aliases: ['turron'], count: 2 }, { text: { es: 'Pavo' }, count: 1 }];
  it('matches a single slot, the most voted if the answer fits several', () => {
    expect(matchOneR3(board, 'turron')).toEqual([0]);
    expect(matchOneR3(board, 'pavo')).toEqual([2]);
    expect(matchOneR3(board, '')).toEqual([]);
  });
  it('only the first answer of an older three-answer payload counts', () => {
    const item = { idx: 0, solution: { board } } as unknown as Item;
    const answers = [{ pair_id: 'p', idx: 0, payload: { answers: ['pavo', 'turrón'] } }] as unknown as Answer[];
    expect(r3Matched(item, answers)).toEqual({ p: [2] });
  });
});

describe('vote board', () => {
  it('counts the votes of every option, zero included', () => {
    expect(voteBoard([{ es: 'A' }, { es: 'B', en: 'b' }, { es: 'C' }], [{ answer: 'A' }, { answer: 'B' }, { answer: 'A' }]))
      .toEqual([{ text: { es: 'A' }, count: 2 }, { text: { es: 'B', en: 'b' }, count: 1 }, { text: { es: 'C' }, count: 0 }]);
  });
});

describe('survey grouping', () => {
  it('joins singular and plural answers', () => {
    expect(stem('turrón')).toBe(stem('Turrones'));
    expect(stem('calcetines')).toBe(stem('calcetín'));
    expect(stem('pavo')).toBe('pavo');
    expect(stem('gambas')).toBe('gamba');
  });
});

describe('flow', () => {
  it('a question voted before the game goes straight to guessing', () => {
    const c: FlowCtx = { ...ctx, isVote: () => true, preVoted: () => true };
    expect(nextPatch(g({ round: 3 }), c)).toMatchObject({ phase: 'play', item: 0, step: 1, timer_seconds: 20 });
  });
  it('a voted survey question: vote, then guess, then reveal', () => {
    const c: FlowCtx = { ...ctx, isVote: () => true };
    expect(nextPatch(g({ round: 3 }), c)).toMatchObject({ phase: 'play', item: 0, step: 0, timer_seconds: 25 });
    expect(nextLabel(g({ round: 3, phase: 'play', step: 0 }), c)).toBe('Cerrar votación');
    expect(nextPatch(g({ round: 3, phase: 'play', step: 0 }), c)).toMatchObject({ step: 1, timer_seconds: 20 });
    expect(nextPatch(g({ round: 3, phase: 'play', step: 1 }), c)).toMatchObject({ phase: 'reveal', step: 0 });
  });
  it('skipping a challenge goes to the next one, and after the last to the scores', () => {
    const c: FlowCtx = { ...ctx, itemsCount: () => 2 };
    expect(skipChallenge(g({ round: 2, phase: 'play', item: 0 }), c)).toMatchObject({ phase: 'play', item: 1, step: 0 });
    expect(skipChallenge(g({ round: 2, phase: 'play', item: 1 }), c)).toMatchObject({ phase: 'scores', timer_stop: true });
    expect(skipChallenge(g({ round: 1, phase: 'play', item: 0 }), c)).toBeNull();
  });
  it('lists the materials of each challenge by its short name', () => {
    expect(materialsOf([
      { idx: 1, prompt: { es: 'Galleta en la frente: con una galleta…' }, meta: { materials: '1 galleta por jugador' } },
      { idx: 0, prompt: { es: 'Canasta de calcetines: haced 5 bolas…' }, meta: { materials: '5 pares de calcetines' } },
      { idx: 2, prompt: { es: 'Sin nada' }, meta: {} },
    ])).toEqual([{ reto: 'Canasta de calcetines', materials: '5 pares de calcetines' }, { reto: 'Galleta en la frente', materials: '1 galleta por jugador' }]);
  });
  it('a little-one question opens with the notice, then the timed question', () => {
    const c: FlowCtx = { ...ctx, isLittle: (i) => i === 1 };
    expect(nextPatch(g({ round: 1 }), c)).toMatchObject({ phase: 'play', item: 0, step: 0, timer_seconds: 20 });
    const notice = nextPatch(g({ round: 1, phase: 'reveal', item: 0 }), c)!;
    expect(notice).toMatchObject({ phase: 'play', item: 1, step: 1, timer_stop: true });
    expect(notice.timer_seconds).toBeUndefined();
    expect(nextLabel(g({ round: 1, phase: 'play', item: 1, step: 1 }), c)).toBe('Mostrar la pregunta');
    expect(nextPatch(g({ round: 1, phase: 'play', item: 1, step: 1 }), c)).toMatchObject({ step: 0, timer_seconds: 20 });
    expect(nextPatch(g({ round: 1, phase: 'play', item: 1, step: 0 }), c)).toMatchObject({ phase: 'reveal' });
  });
  it('lobby → first round intro, skipping skipped rounds', () => {
    expect(nextPatch(g({}), ctx)).toMatchObject({ round: 1, phase: 'intro' });
    expect(nextPatch(g({ skipped: [1, 2] }), ctx)).toMatchObject({ round: 3 });
    expect(nextRound(5, [6])).toBe(7);
    expect(nextRound(7, [])).toBe(8);
  });
  it('intro → play with timer; R2 has no auto timer', () => {
    expect(nextPatch(g({ round: 1 }), ctx)).toMatchObject({ phase: 'play', item: 0, timer_seconds: 20 });
    expect(nextPatch(g({ round: 2 }), ctx)).toMatchObject({ phase: 'play', timer_stop: true });
  });
  it('carries expect for double-click protection', () => {
    expect(nextPatch(g({ round: 1, phase: 'play', item: 1 }), ctx)!.expect).toEqual({ round: 1, phase: 'play', item: 1, step: 0 });
  });
  it('play → reveal → next item → scores → next round', () => {
    expect(nextPatch(g({ round: 1, phase: 'play' }), ctx)).toMatchObject({ phase: 'reveal' });
    expect(nextPatch(g({ round: 1, phase: 'reveal' }), ctx)).toMatchObject({ phase: 'play', item: 1 });
    expect(nextPatch(g({ round: 1, phase: 'reveal', item: 1 }), ctx)).toMatchObject({ phase: 'scores' });
    expect(nextPatch(g({ round: 1, phase: 'scores' }), ctx)).toMatchObject({ round: 2, phase: 'intro' });
  });
  it('R3 reveals slot by slot', () => {
    expect(nextPatch(g({ round: 3, phase: 'reveal', step: 0 }), ctx)).toMatchObject({ step: 1 });
    expect(nextPatch(g({ round: 3, phase: 'reveal', step: 2 }), ctx)).toMatchObject({ phase: 'play', item: 1 });
  });
  it('R4 rotates the drawer by item', () => {
    expect(nextPatch(g({ round: 4 }), ctx)).toMatchObject({ drawer_pair: 'p1' });
    expect(nextPatch(g({ round: 4, phase: 'reveal', item: 1 }), ctx)).toMatchObject({ item: 2, drawer_pair: 'p3' });
  });
  it('R5 write → vote; R7 bet → answer → reveal per pair → podium', () => {
    expect(nextPatch(g({ round: 5, phase: 'play' }), ctx)).toMatchObject({ step: 1, timer_seconds: 30 });
    expect(nextPatch(g({ round: 5, phase: 'play', step: 1 }), ctx)).toMatchObject({ phase: 'reveal' });
    expect(nextPatch(g({ round: 7, phase: 'play' }), ctx)).toMatchObject({ step: 1, timer_seconds: 45 });
    expect(nextPatch(g({ round: 7, phase: 'reveal', step: 2 }), ctx)).toMatchObject({ step: 3 });
    expect(nextPatch(g({ round: 7, phase: 'reveal', step: 3 }), ctx)).toMatchObject({ round: 8 });
    const six: FlowCtx = { ...ctx, itemsCount: (r) => (r === 7 ? 6 : 2) };
    expect(nextPatch(g({ round: 7, phase: 'reveal', item: 0 }), six)).toMatchObject({ phase: 'play', item: 1, step: 0, timer_seconds: 30 });
    expect(nextPatch(g({ round: 7, phase: 'reveal', item: 5, step: 1 }), six)).toMatchObject({ step: 2 });
    expect(nextPatch(g({ round: 7, phase: 'reveal', item: 5, step: 3 }), six)).toMatchObject({ round: 8 });
    // Ceremony: 3rd, 2nd, winner, prizes, goodbye — then the game is over.
    expect(nextPatch(g({ round: 8, step: 0 }), ctx)).toMatchObject({ step: 1 });
    expect(nextLabel(g({ round: 8, step: 2 }), ctx)).toBe('¡Desvelar ganador!');
    expect(nextPatch(g({ round: 8, step: 5 }), ctx)).toBeNull();
  });
  it('rounds 6+ hide the scoreboard, podium shows it', () => {
    expect(nextPatch(g({ round: 5, phase: 'scores' }), ctx)).toMatchObject({ round: 6, scoreboard_hidden: true, race_clear: true });
  });
  it('R6 race: pick horse → bet → start → results', () => {
    expect(nextPatch(g({ round: 6 }), ctx)).toMatchObject({ phase: 'play', step: 0, timer_seconds: 45 });
    expect(nextPatch(g({ round: 6, phase: 'play' }), ctx)).toMatchObject({ step: 1, timer_seconds: 30 });
    expect(nextPatch(g({ round: 6, phase: 'play', step: 1 }), ctx)).toMatchObject({ step: 2, race_start: true });
    expect(nextPatch(g({ round: 6, phase: 'play', step: 2 }), ctx)).toMatchObject({ phase: 'reveal' });
  });
});

import { buildRace } from './race';
import { scoreRace, defaultRaceBet } from './scoring';

describe('race', () => {
  it('ends in the drawn order, never runs backwards and has overtakes', () => {
    for (const seed of [1, 42, 99991, 2147483000]) {
      const order = [3, 0, 5, 1, 4, 2];
      const r = buildRace(order, seed);
      expect(r.standings(60)).toEqual(order);
      for (let h = 0; h < 6; h++) {
        let prev = -1;
        for (let t = 0; t <= 60; t += 0.5) { const p = r.progress(h, t); expect(p).toBeGreaterThanOrEqual(prev); prev = p; }
      }
      const leaders = new Set<number>();
      for (let t = 5; t < 55; t += 1) leaders.add(r.standings(t)[0]);
      expect(leaders.size).toBeGreaterThan(1);
    }
  });
  it('before the start the standings do not give away the result: horses wait in number order', () => {
    for (const order of [[3, 0, 5, 1, 4, 2], [5, 4, 3, 2, 1, 0], [2, 1, 0, 3, 4, 5]]) {
      const r = buildRace(order, 7);
      expect(r.standings(-3)).toEqual([0, 1, 2, 3, 4, 5]); // countdown
      expect(r.standings(0)).toEqual([0, 1, 2, 3, 4, 5]); // the gun
    }
  });
  it('winner crosses the line first, close to the end', () => {
    const r = buildRace([2, 1, 0, 3, 4, 5], 7);
    expect(r.progress(2, 55.4)).toBeLessThan(1);
    expect(r.progress(2, 55.6)).toBeGreaterThanOrEqual(1);
    expect(r.progress(1, 55.6)).toBeLessThan(1);
  });
  it('pays ×3, ×1, 0, −1 by place and defaults the bet to 200 or all', () => {
    const evs = scoreRace([4, 1, 0, 2, 3, 5], [
      { pair_id: 'a', horse: 4, bet: 300 }, { pair_id: 'b', horse: 1, bet: 200 },
      { pair_id: 'c', horse: 0, bet: 500 }, { pair_id: 'd', horse: 5, bet: 250 },
    ]);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 900], ['b', 200], ['d', -250]]);
    expect(defaultRaceBet(1000)).toBe(200);
    expect(defaultRaceBet(120)).toBe(120);
    expect(defaultRaceBet(-50)).toBe(0);
  });
});
