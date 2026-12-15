import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScoreQueue } from './scoreQueue';

const ev = (pair_id: string, points: number) => ({ pair_id, round: 1, points, reason: 'x' });

describe('ScoreQueue (automatic points from the panel)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('still saves the points when the host moves on before the debounce', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const q = new ScoreQueue(send);
    q.offer('r1:0', [ev('a', 100)]);
    // «Siguiente» 100 ms later: the panel now looks at the next question and offers nothing for r1:0.
    await vi.advanceTimersByTimeAsync(100);
    q.offer('r1:1', null);
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledWith('r1:0', [ev('a', 100)]);
  });

  it('sends only the latest points for a tag', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const q = new ScoreQueue(send);
    q.offer('r1:0', [ev('a', 100)]);
    q.offer('r1:0', [ev('a', 100), ev('b', 120)]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('r1:0', [ev('a', 100), ev('b', 120)]);
  });

  it('retries when saving fails (bad wifi on the panel)', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const q = new ScoreQueue(send);
    q.offer('r1:0', [ev('a', 100)]);
    await vi.advanceTimersByTimeAsync(500);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(q.size).toBe(0);
  });

  it('drops a tag that is already saved', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const q = new ScoreQueue(send);
    q.offer('r1:0', [ev('a', 100)]);
    q.done('r1:0');
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).not.toHaveBeenCalled();
  });
});
