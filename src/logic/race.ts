import { RACE_SECONDS } from '../config/horses';

/** Small deterministic PRNG so every screen draws exactly the same race from the same seed. */
export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seconds at which each place crosses the line: close finishes keep it open until the end. */
export const FINISH_TIMES = [55.5, 56.3, 57.0, 57.8, 58.6, 59.4];
const DT = 0.05;

export interface RaceTrack {
  /** Progress 0..1 (1 = finish line, slightly above after crossing) at time t seconds. */
  progress: (horse: number, t: number) => number;
  /** Relative speed (around 1) at time t, for the gallop animation. */
  speed: (horse: number, t: number) => number;
  /** Horse indices ordered by progress at time t (leader first). */
  standings: (t: number) => number[];
}

/**
 * Builds the race from the drawn finishing order and seed. Each horse's speed is 1 plus three
 * sine waves (slow surges, medium and quick wobbles) that never make it go backwards; the distance
 * is then scaled so the horse crosses the line exactly at the time of its place.
 */
export function buildRace(order: number[], seed: number): RaceTrack {
  const n = order.length;
  const steps = Math.ceil(RACE_SECONDS / DT) + 40;
  const waves: { a: number; f: number; p: number }[][] = [];
  const dist: Float64Array[] = [];
  const scale: number[] = [];
  for (let h = 0; h < n; h++) {
    const r = mulberry32(seed ^ Math.imul(h + 1, 2654435761));
    const w = [
      { a: 0.25 + r() * 0.2, f: 0.5 + r() * 0.7, p: r() * Math.PI * 2 },
      { a: 0.1 + r() * 0.1, f: 2 + r() * 2, p: r() * Math.PI * 2 },
      { a: 0.05 + r() * 0.05, f: 5 + r() * 3, p: r() * Math.PI * 2 },
    ];
    waves.push(w);
    const d = new Float64Array(steps + 1);
    for (let i = 1; i <= steps; i++) d[i] = d[i - 1] + rawSpeed(w, (i - 0.5) * DT) * DT;
    dist.push(d);
    const place = order.indexOf(h);
    const T = FINISH_TIMES[Math.max(0, place)] ?? RACE_SECONDS;
    scale.push(1 / interp(d, T));
  }
  const finishAt = (h: number) => FINISH_TIMES[order.indexOf(h)] ?? RACE_SECONDS;
  // After the line the horse eases to a stop just past it, so the finish keeps its order on screen.
  const progress = (h: number, t: number) => {
    const T = finishAt(h);
    if (t <= T) return interp(dist[h], Math.max(0, t)) * scale[h];
    return 1 + 0.035 * (1 - Math.exp(-(t - T) * 1.5));
  };
  const speed = (h: number, t: number) => (t > finishAt(h) ? Math.max(0, 1 - (t - finishAt(h))) : rawSpeed(waves[h], Math.max(0, t)));
  // Ties (everyone on the line before the gun) go by horse number: breaking them by the drawn order
  // showed the result in the standings during the countdown.
  const standings = (t: number) => {
    const key = (h: number) => (t >= finishAt(h) ? 10 - order.indexOf(h) : progress(h, t));
    return order.slice().sort((a, b) => key(b) - key(a) || a - b);
  };
  return { progress, speed, standings };
}

function rawSpeed(w: { a: number; f: number; p: number }[], t: number) {
  return 1 + w.reduce((s, x) => s + x.a * Math.sin((2 * Math.PI * x.f * t) / RACE_SECONDS + x.p), 0);
}

function interp(d: Float64Array, t: number) {
  const x = t / DT;
  const i = Math.min(d.length - 2, Math.floor(x));
  const k = x - i;
  return d[i] + (d[i + 1] - d[i]) * k;
}
