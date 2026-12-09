import { describe, expect, it } from 'vitest';
import { defaultRaceBet, humHits, scoreHum, yearFactor, FAMILY_FINAL, type FinalRules } from './scoring';
import { finalRows } from './derive';
import { nextLabel, nextPatch, type FlowCtx } from './flow';
import type { Answer, Game, Item } from './types';

const NEW: FinalRules = { minBet: 100, maxBet: Infinity, rescueBelow: 100, rescuePoints: 200, yearBands: true };

describe('year bands', () => {
  it('exact = 1, within 5 = 0.5, further or blank = 0', () => {
    expect(yearFactor('2017', 2017)).toBe(1);
    expect(yearFactor('2012', 2017)).toBe(0.5);
    expect(yearFactor('hacia 2022', 2017)).toBe(0.5);
    expect(yearFactor('2011', 2017)).toBe(0);
    expect(yearFactor('', 2017)).toBe(0);
    expect(yearFactor(undefined, 2017)).toBe(0);
  });
});

describe('humming round', () => {
  const sol = { song: { title: 'Despacito', artist: 'Luis Fonsi y Daddy Yankee', year: 2017 }, accept_title: ['despacito'], accept_artist: ['luis fonsi', 'fonsi', 'daddy yankee'] };
  it('matches title and artist loosely, year by bands, host override wins', () => {
    expect(humHits(sol, { title: 'Despasito', artist: 'fonsi', year: '2016' })).toEqual({ title: false, artist: true, year: 0.5 });
    expect(humHits(sol, { title: 'despacito', artist: 'Bisbal', year: '2017', host: { artist: true } })).toEqual({ title: true, artist: true, year: 1 });
    expect(humHits(sol, { title: 'despacito', host: { title: false } }).title).toBe(false);
  });
  it('title 100, artist 50, year 50/25, hummer 25 per title', () => {
    const evs = scoreHum(sol, [
      { pair_id: 'a', payload: { title: 'Despacito', artist: 'Luis Fonsi', year: '2017' } },
      { pair_id: 'b', payload: { title: 'despacito', year: '2013' } },
      { pair_id: 'c', payload: { artist: 'daddy yankee', year: '2000' } },
      { pair_id: 'h', payload: { title: 'despacito' } },
    ], 'h', 0);
    expect(evs.map((e) => [e.pair_id, e.points])).toEqual([['a', 200], ['b', 125], ['c', 50], ['h', 50]]);
  });
});

describe('race minimum', () => {
  it('uses the given minimum', () => {
    expect(defaultRaceBet(1000, 100)).toBe(100);
    expect(defaultRaceBet(60, 100)).toBe(60);
    expect(defaultRaceBet(1000)).toBe(200);
  });
});

describe('final with the new rules', () => {
  const ans = (pair_id: string, payload: any): Answer => ({ id: pair_id.charCodeAt(0), pair_id, round: 7, idx: 0, payload, created_at: '', updated_at: '' });
  const text: Item = { round: 7, idx: 0, kind: 'final', prompt: {}, options: null, solution: { accept: ['rusia'] }, meta: {} };
  const year: Item = { round: 7, idx: 0, kind: 'final_year', prompt: {}, options: null, solution: { year: 1989 }, meta: {} };
  const before = { a: 900, b: 900, c: 40, d: 0, e: 500 };

  it('text: win or lose the bet; under 100 no bet and +200 if right; missing bet = minimum', () => {
    const rows = finalRows(text, [ans('a', { bet: 700, text: 'Rusia' }), ans('b', { bet: 900, text: 'China' }), ans('c', { bet: 0, text: 'rusia' }), ans('d', { text: 'canada' }), ans('e', { text: 'rusia' })],
      ['a', 'b', 'c', 'd', 'e'], before, NEW);
    expect(rows.map((r) => [r.pair_id, r.points, r.rescue])).toEqual([['a', 700, false], ['b', -900, false], ['c', 200, true], ['d', 0, true], ['e', 100, false]]);
  });
  it('year: exact +bet, within 5 +half, further −bet; rescue 200/100/0', () => {
    const rows = finalRows(year, [ans('a', { bet: 400, text: '1989' }), ans('b', { bet: 300, text: '1986' }), ans('c', { text: '1993' }), ans('d', { text: '1960' }), ans('e', { bet: 200, text: '1970' })],
      ['a', 'b', 'c', 'd', 'e'], before, NEW);
    expect(rows.map((r) => [r.pair_id, r.points])).toEqual([['a', 400], ['b', 150], ['c', 100], ['d', 0], ['e', -200]]);
    expect(rows.find((r) => r.pair_id === 'b')?.distance).toBe(3);
  });
  it('family rules stay as before', () => {
    const rows = finalRows(text, [ans('a', { bet: 300, text: 'Rusia' }), ans('c', { text: 'rusia' })], ['a', 'c'], before, FAMILY_FINAL);
    expect(rows.map((r) => [r.pair_id, r.points])).toEqual([['a', 300], ['c', 0]]);
  });
});

describe('humming flow', () => {
  const g = (p: Partial<Game>): Game => ({
    id: 1, round: 2, phase: 'intro', item: 0, step: 0, item_started_at: null, timer_ends_at: null,
    scoreboard_hidden: false, drawer_pair: null, skipped: [], lobby_stage: 'ready', survey_open: false, race: null, updated_at: '', ...p,
  });
  const ctx: FlowCtx = { itemsCount: () => 3, boardSize: () => 0, pairIds: ['p0', 'p1', 'p2'], isHum: () => true };
  it('each song gets a 60 s timer and the next hummer in turn', () => {
    expect(nextPatch(g({}), ctx)).toMatchObject({ phase: 'play', item: 0, timer_seconds: 60, drawer_pair: 'p0' });
    expect(nextPatch(g({ phase: 'reveal', item: 0 }), ctx)).toMatchObject({ phase: 'play', item: 1, drawer_pair: 'p1' });
    expect(nextPatch(g({ phase: 'play', item: 1 }), ctx)).toMatchObject({ phase: 'reveal' });
    expect(nextLabel(g({ phase: 'play', item: 1 }), ctx)).toBe('Revelar');
    expect(nextLabel(g({ phase: 'reveal', item: 2 }), ctx)).toBe('Ver marcador');
  });
});
