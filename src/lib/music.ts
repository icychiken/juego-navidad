import { audioCtx } from './sound';

/**
 * "Thinking" music for the timed questions, synthesized: a pizzicato bass ostinato, a clock tick
 * and a little bell motif in a minor key. It speeds up and climbs a semitone when time is running
 * out. An original pattern: no existing tune is quoted.
 */
const BASS = [0, 7, 3, 7, 0, 7, 5, 7, -2, 5, 2, 5, -2, 5, 3, 5]; // semitones from D3, per eighth
const BELL = [12, null, 15, null, 19, null, 17, 15, 14, null, 17, null, 22, null, 19, null] as (number | null)[];

export interface ThinkingMusic { update(left: number | null): void; stop(): void }

export function thinkingMusic(): ThinkingMusic {
  const ctx = audioCtx();
  if (!ctx) return { update() {}, stop() {} };
  const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(ctx.destination);
  out.gain.setTargetAtTime(0.55, ctx.currentTime, 0.4);
  let next = ctx.currentTime + 0.1, i = 0, stopped = false;
  const note = (freq: number, at: number, len: number, type: OscillatorType, vol: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.02);
  };
  return {
    update(left) {
      if (stopped) return;
      const urgent = left !== null && left <= 10;
      const bpm = urgent ? 150 : 116, eighth = 60 / bpm / 2, up = urgent ? 1 : 0;
      while (next < ctx.currentTime + 0.15) {
        const step = i % 16;
        note(146.83 * Math.pow(2, (BASS[step] + up) / 12), next, eighth * 0.9, 'triangle', 0.16);
        if (step % 2 === 0) note(step % 4 === 0 ? 2400 : 1800, next, 0.03, 'square', 0.025); // tick-tock
        const b = BELL[step];
        if (b !== null && (i >> 4) % 2 === 1) note(146.83 * Math.pow(2, (b + up) / 12), next, 0.6, 'sine', 0.05);
        next += eighth; i++;
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      setTimeout(() => out.disconnect(), 800);
    },
  };
}
