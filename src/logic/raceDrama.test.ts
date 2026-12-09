import { describe, expect, it } from 'vitest';
import { analyzeRace, pickSeed, raceEvents } from './raceDrama';
import { raceClock, COUNTDOWN, REPLAY_SPEED } from './raceTimeline';
import { FINISH_TIMES, mulberry32 } from './race';

const shuffle = (r: () => number) => [0, 1, 2, 3, 4, 5].map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

describe('pickSeed', () => {
  it('is deterministic', () => {
    expect(pickSeed([3, 1, 0, 5, 2, 4], 12345)).toBe(pickSeed([3, 1, 0, 5, 2, 4], 12345));
  });
  it('finds a suspenseful race almost always', () => {
    const r = mulberry32(99);
    let ok = 0;
    for (let i = 0; i < 200; i++) {
      const order = shuffle(r);
      const a = analyzeRace(order, pickSeed(order, Math.floor(r() * 2 ** 31)));
      if (a.leadChanges >= 3 && a.contenders10 >= 2) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(190);
  });
  it('stops after the given tries', () => {
    expect(pickSeed([0, 1, 2, 3, 4, 5], 7, 1)).toBe(7);
  });
});

describe('raceEvents', () => {
  it('is sorted and ends with the winner crossing', () => {
    const order = [4, 2, 0, 1, 5, 3];
    const ev = raceEvents(order, pickSeed(order, 42));
    for (let i = 1; i < ev.length; i++) expect(ev[i].t).toBeGreaterThanOrEqual(ev[i - 1].t);
    expect(ev.at(-1)).toMatchObject({ kind: 'finish', horse: 4, t: FINISH_TIMES[0] });
    expect(ev.some((e) => e.kind === 'final')).toBe(true);
    const leads = ev.filter((e) => e.kind === 'lead');
    for (let i = 1; i < leads.length; i++) expect(leads[i].t - leads[i - 1].t).toBeGreaterThanOrEqual(2.5);
  });
});

describe('raceClock', () => {
  const F = FINISH_TIMES[0];
  it('counts down first', () => {
    expect(raceClock(0)).toMatchObject({ stage: 'countdown', t: 0, countdown: COUNTDOWN });
    expect(raceClock(COUNTDOWN - 0.5)).toMatchObject({ stage: 'countdown', countdown: 1 });
  });
  it('runs live after the countdown', () => {
    expect(raceClock(COUNTDOWN + 10)).toMatchObject({ stage: 'live', t: 10 });
  });
  it('freezes on the photo finish then replays slowly', () => {
    expect(raceClock(COUNTDOWN + F + 1)).toMatchObject({ stage: 'photo', t: F });
    const r = raceClock(COUNTDOWN + F + 0.6 + 1.2 + 4);
    expect(r.stage).toBe('replay');
    expect(r.t).toBeCloseTo(F - 2.5 + 4 * REPLAY_SPEED);
  });
  it('ends on the winner', () => {
    expect(raceClock(1000).stage).toBe('done');
    expect(raceClock(-5).stage).toBe('countdown');
  });
});
