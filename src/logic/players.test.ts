import { describe, expect, it } from 'vitest';
import { nextPatch, type FlowCtx } from './flow';
import { activeIds, isPaused, isPreparing, pendingIds, remoteLabel, revealGoesOn, skipPatch } from './players';
import type { Answer, Game, Item } from './types';

const g = (p: Partial<Game>): Game => ({
  id: 1, round: 1, phase: 'play', item: 0, step: 0, item_started_at: null, timer_ends_at: null,
  scoreboard_hidden: false, drawer_pair: null, skipped: [], lobby_stage: 'qr', survey_open: true, race: null, updated_at: '',
  presenter: false, controller: 'a', command: null, paused: null, ...p,
});
const ctx: FlowCtx = { itemsCount: () => 3, boardSize: () => 4, pairIds: ['a', 'b', 'c'], isHum: () => true, waitPerformer: true };
const ans = (pair_id: string, payload: any, idx = 0): Answer => ({ id: pair_id.charCodeAt(0), pair_id, round: 1, idx, payload, created_at: '', updated_at: '' });
const none = { answers: [], votes: [], guessed: [], rescued: [] };
const all = ['a', 'b', 'c'];

describe('without presenter: humming and drawing wait for the performer', () => {
  it('opens the turn with the clock stopped, and «next» starts it', () => {
    const p = nextPatch(g({ round: 2, phase: 'intro' }), ctx)!;
    expect(p).toMatchObject({ phase: 'play', item: 0, timer_stop: true, drawer_pair: 'a' });
    expect(p.timer_seconds).toBeUndefined();
    const turn = g({ round: 2, drawer_pair: 'a' });
    expect(isPreparing(turn)).toBe(true);
    expect(nextPatch(turn, ctx)).toMatchObject({ timer_seconds: 60 });
    expect(nextPatch(turn, ctx)!.phase).toBeUndefined();
  });
  it('a paused turn is not a turn being prepared: «next» closes it', () => {
    const paused = g({ round: 4, drawer_pair: 'a', paused: { left: 20, at: '', key: '4:play:0:0' } });
    expect(isPaused(paused)).toBe(true);
    expect(isPreparing(paused)).toBe(false);
    expect(nextPatch(paused, ctx)).toMatchObject({ phase: 'reveal' });
  });
  it('with a presenter nothing changes', () => {
    expect(nextPatch(g({ round: 2, phase: 'intro', presenter: true }), { ...ctx, waitPerformer: false })).toMatchObject({ timer_seconds: 60 });
    expect(isPreparing(g({ round: 4, drawer_pair: 'a', presenter: true }))).toBe(false);
    expect(isPreparing(g({ round: 4, drawer_pair: 'a', presenter: undefined }))).toBe(false);
  });
  it('a pause left over from another question does not count', () => {
    expect(isPaused(g({ item: 1, paused: { left: 5, at: '', key: '1:play:0:0' } }))).toBe(false);
  });
});

describe('who the game waits for', () => {
  it('skips quiet phones, unless they all are', () => {
    expect(activeIds(all, ['b'])).toEqual(['a', 'c']);
    expect(activeIds(all, all)).toEqual(all);
  });
  it('performer never counts; drawing waits for right guesses', () => {
    expect(pendingIds(g({ round: 2, drawer_pair: 'a' }), all, { ...none, answers: [ans('b', { title: 'x' })] })).toEqual(['c']);
    expect(pendingIds(g({ round: 4, drawer_pair: 'a' }), all, { ...none, answers: [ans('b', { guesses: [] })], guessed: ['c'] })).toEqual(['b']);
  });
  it('answers to another question do not count', () => {
    expect(pendingIds(g({ item: 1 }), all, { ...none, answers: [ans('a', { choice: 1 }, 0), ans('b', { choice: 1 }, 1)] })).toEqual(['a', 'c']);
  });
  it('race: a horse, then a bet; the running race waits for nobody', () => {
    const answers = [ans('a', { horse: 0 }), ans('b', { horse: 1, bet: 100 })];
    expect(pendingIds(g({ round: 6 }), all, { ...none, answers })).toEqual(['c']);
    expect(pendingIds(g({ round: 6, step: 1 }), all, { ...none, answers })).toEqual(['a']);
    expect(pendingIds(g({ round: 6, step: 2 }), all, { ...none, answers })).toBeNull();
  });
  it('final: whoever cannot bet is not waited for', () => {
    expect(pendingIds(g({ round: 7 }), all, { ...none, answers: [ans('a', { bet: 100 })], rescued: ['b'] })).toEqual(['c']);
    expect(pendingIds(g({ round: 7, step: 1 }), all, { ...none, answers: [ans('a', { bet: 100 }), ans('b', { text: 'x' })] })).toEqual(['a', 'c']);
  });
  it('crazy answers: nobody votes when only their own answer exists', () => {
    expect(pendingIds(g({ round: 5, step: 1 }), all, { ...none, answers: [ans('a', { text: 'x' })] })).toEqual(['b', 'c']);
  });
  it('table vote is anonymous: only the clock closes it', () => {
    const item = { meta: { vote: 'people' } } as Item;
    expect(pendingIds(g({ round: 3 }), all, { ...none, item })).toBeNull();
    expect(pendingIds(g({ round: 3, step: 1 }), all, { ...none, item })).toEqual(all);
  });
});

describe('the remote', () => {
  it('skips to the next question, the scores or the podium, never the race', () => {
    expect(skipPatch(g({}), ctx)).toMatchObject({ phase: 'play', item: 1, timer_seconds: 20 });
    expect(skipPatch(g({ item: 2 }), ctx)).toMatchObject({ phase: 'scores' });
    expect(skipPatch(g({ round: 7, item: 2 }), ctx)).toMatchObject({ round: 8, phase: 'intro' });
    expect(skipPatch(g({ round: 6 }), ctx)).toBeNull();
    expect(skipPatch(g({ phase: 'reveal' }), ctx)).toBeNull();
  });
  it('step-by-step reveals go on alone and then wait', () => {
    expect(revealGoesOn(g({ round: 3, phase: 'reveal', step: 3 }), ctx)).toBe(true);
    expect(revealGoesOn(g({ round: 3, phase: 'reveal', step: 4 }), ctx)).toBe(false);
    expect(revealGoesOn(g({ round: 7, phase: 'reveal', item: 2, step: 2 }), ctx)).toBe(true);
    expect(revealGoesOn(g({ round: 7, phase: 'reveal', item: 1, step: 0 }), ctx)).toBe(false);
    expect(revealGoesOn(g({ round: 1, phase: 'reveal' }), ctx)).toBe(false);
  });
  it('has no main button while a question is open, nor before two players are in', () => {
    expect(remoteLabel(g({}), 3)).toBeNull();
    expect(remoteLabel(g({ round: 0, phase: 'intro' }), 1)).toBeNull();
    expect(remoteLabel(g({ round: 0, phase: 'intro' }), 2)).toBe('Empezar la partida');
    expect(remoteLabel(g({ round: 7, phase: 'scores' }), 3)).toBe('Ir al podio');
  });
});
