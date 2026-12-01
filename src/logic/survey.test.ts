import { describe, expect, it } from 'vitest';
import { buildGroups, mergeGroups, toBoard, type SurveyResp } from './survey';

const r = (respondent: string, answer: string, idx = 0): SurveyResp => ({ respondent, idx, name: respondent, answer });

describe('survey', () => {
  const rs = [
    r('a', 'La siesta'), r('b', 'siesta'), r('c', 'Siesta!'), r('d', 'dormir'),
    r('e', 'Jugar a cartas'), r('f', 'cartas'), r('g', 'café'), r('a', 'otra pregunta', 1),
  ];

  it('groups by normalized text and ticks the most repeated', () => {
    const gs = buildGroups(rs, 0, [], 2);
    expect(gs[0]).toMatchObject({ key: 'n:siesta', label: 'siesta', onBoard: true });
    expect(gs[0].respondents).toEqual(['b', 'c']);
    expect(gs.filter((g) => g.onBoard)).toHaveLength(2);
    expect(gs.flatMap((g) => g.respondents)).not.toContain('a1');
  });

  it('merges groups and counts people once', () => {
    let gs = buildGroups(rs, 0);
    gs = mergeGroups(gs, ['n:siesta', 'n:lasiesta', 'n:dormir']);
    const top = gs[0];
    expect(top.respondents.sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(top.texts).toEqual(expect.arrayContaining(['La siesta', 'dormir']));
  });

  it('builds the board with counts and aliases, and reloads it into the same groups', () => {
    let gs = mergeGroups(buildGroups(rs, 0), ['n:siesta', 'n:lasiesta', 'n:dormir']);
    gs = mergeGroups(gs, ['n:jugaracartas', 'n:cartas']);
    gs = gs.map((g) => ({ ...g, onBoard: g.respondents.length >= 2, ...(g.key === 'n:siesta' ? { label: 'Dormir la siesta', en: 'Nap' } : {}) }));
    const board = toBoard(gs);
    expect(board.map((b) => [b.text.es, b.count])).toEqual([['Dormir la siesta', 4], ['cartas', 2]]);
    expect(board[0].text.en).toBe('Nap');
    const again = buildGroups(rs, 0, board);
    expect(again.filter((g) => g.onBoard).map((g) => [g.label, g.respondents.length])).toEqual([['Dormir la siesta', 4], ['cartas', 2]]);
  });

  it('drops example slots nobody answered once real answers exist', () => {
    const gs = buildGroups(rs, 0, [{ text: { es: 'Ver la tele' }, count: 9 }]);
    expect(gs.find((g) => g.label === 'Ver la tele')).toBeUndefined();
    expect(buildGroups([], 0, [{ text: { es: 'Ver la tele' }, count: 9 }])).toHaveLength(1);
  });
});
