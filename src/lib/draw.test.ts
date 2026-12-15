import { describe, expect, it } from 'vitest';
import { applyPts, type PtsMsg } from './ink';

const m = (at: number, pts: [number, number][], id = 'a'): PtsMsg => ({ id, color: '#000', w: 0.01, at, pts });

describe('applyPts (drawing deltas)', () => {
  it('builds a stroke from its pieces', () => {
    let s = applyPts([], m(0, [[0, 0]])).strokes;
    s = applyPts(s, m(1, [[1, 1], [2, 2]])).strokes;
    expect(s).toHaveLength(1);
    expect(s[0].pts).toEqual([[0, 0], [1, 1], [2, 2]]);
  });
  it('a repeated piece does not duplicate points', () => {
    let s = applyPts([], m(0, [[0, 0], [1, 1]])).strokes;
    s = applyPts(s, m(1, [[1, 1], [2, 2]])).strokes;
    expect(s[0].pts).toEqual([[0, 0], [1, 1], [2, 2]]);
  });
  it('reports a gap when a piece was lost or we joined mid-stroke', () => {
    const s = applyPts([], m(0, [[0, 0]])).strokes;
    expect(applyPts(s, m(3, [[3, 3]])).gap).toBe(true);
    expect(applyPts([], m(2, [[2, 2]], 'b')).gap).toBe(true);
    expect(applyPts(s, m(3, [[3, 3]])).strokes).toBe(s);
  });
  it('keeps other strokes untouched', () => {
    let s = applyPts([], m(0, [[0, 0]], 'a')).strokes;
    s = applyPts(s, m(0, [[5, 5]], 'b')).strokes;
    s = applyPts(s, m(1, [[1, 1]], 'a')).strokes;
    expect(s.map((x) => x.pts.length)).toEqual([2, 1]);
  });
});
