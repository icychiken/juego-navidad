import { audioCtx, sfx } from '../lib/sound';
import type { RaceEvent } from '../logic/raceDrama';
import { FINISH_TIMES } from '../logic/race';
import type { Stage } from '../logic/raceTimeline';

/**
 * Race soundtrack, all synthesized with Web Audio: a galop in the style of the finale of Rossini's
 * William Tell overture (1829, public domain), a crowd that swells towards the finish and hoofbeats
 * that follow the leader's stride. If audio is muted or unavailable every call is a no-op.
 */
export interface RaceAudio {
  update(s: { stage: Stage; t: number; countdown: number; leaderSpeed: number; excite: number; events: RaceEvent[] }): void;
  stop(): void;
}

// Melody as [semitones from C5, length in sixteenths]; a "ta-ta-TUM" galop figure.
const G = -5, c = 0, d = 2, e = 4, gg = 7, B = -1;
const tri = (n: number): [number, number][] => [[n, 1], [n, 1], [n, 2]];
const PHRASES: [number, number][][] = [
  [...tri(G), ...tri(G), [G, 1], [G, 1], [c, 2], [d, 2], [e, 2]],
  [...tri(G), ...tri(G), [G, 1], [G, 1], [e, 2], [c, 2], [e, 2]],
  [...tri(G), ...tri(G), [G, 1], [G, 1], [c, 2], [d, 2], [e, 2]],
  [...tri(d), ...tri(d), [d, 1], [d, 1], [B, 2], [c, 2], [gg, 2]],
];
const BASS = [0, 0, -5, 0]; // root per phrase (C, C, G-ish, C)

export function createRaceAudio(): RaceAudio {
  const ctx = audioCtx();
  if (!ctx) return { update() {}, stop() {} };
  const master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  const musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);

  // Crowd: looping noise through a band-pass filter.
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  for (let i = 0; i < data.length; i++) { b0 = 0.97 * b0 + 0.03 * (Math.random() * 2 - 1); data[i] = b0 * 6 + (Math.random() * 2 - 1) * 0.15; }
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const crowdF = ctx.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 700; crowdF.Q.value = 0.6;
  const crowdG = ctx.createGain(); crowdG.gain.value = 0.0001;
  noise.connect(crowdF).connect(crowdG).connect(master);
  noise.start();

  const hoofBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
  const hd = hoofBuf.getChannelData(0);
  for (let i = 0; i < hd.length; i++) hd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));

  const note = (freq: number, at: number, len: number, type: OscillatorType, vol: number, dest: AudioNode) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(dest); o.start(at); o.stop(at + len + 0.02);
  };
  const hoof = (at: number, vol: number) => {
    const s = ctx.createBufferSource(); s.buffer = hoofBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 300;
    const g = ctx.createGain(); g.gain.value = vol;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    s.connect(f).connect(g).connect(master); s.start(at);
  };
  const snare = (at: number, vol: number) => {
    const s = ctx.createBufferSource(); s.buffer = hoofBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f).connect(g).connect(musicBus); s.start(at);
  };
  const oooh = () => {
    const now = ctx.currentTime;
    crowdF.frequency.cancelScheduledValues(now);
    crowdF.frequency.setValueAtTime(500, now);
    crowdF.frequency.linearRampToValueAtTime(1300, now + 0.5);
    crowdF.frequency.linearRampToValueAtTime(700, now + 1.6);
    crowdG.gain.cancelScheduledValues(now);
    crowdG.gain.setValueAtTime(Math.max(0.0001, crowdG.gain.value), now);
    crowdG.gain.linearRampToValueAtTime(0.32, now + 0.4);
  };

  let nextNote = 0, phrase = 0, idx = 0, sub = 0, nextHoof = 0, hoofBeat = 0;
  let lastStage: Stage | null = null, lastCount = 0, firedUpTo = -1;

  function update({ stage, t, countdown, leaderSpeed, excite, events }: Parameters<RaceAudio['update']>[0]) {
    const now = ctx!.currentTime;
    if (stage === 'countdown' && countdown !== lastCount) sfx.urgent();
    lastCount = countdown;

    if (stage !== lastStage) {
      if (stage === 'live') { sfx.bell(); nextNote = now + 0.15; nextHoof = now + 0.1; musicBus.gain.setTargetAtTime(0.85, now, 0.3); }
      if (stage === 'photo') { musicBus.gain.setTargetAtTime(0.0001, now, 0.05); crowdG.gain.setTargetAtTime(0.06, now, 0.1); sfx.whoosh(); }
      if (stage === 'replay') crowdG.gain.setTargetAtTime(0.05, now, 0.5);
      if (stage === 'done') { crowdG.gain.cancelScheduledValues(now); crowdG.gain.setValueAtTime(0.4, now); crowdG.gain.setTargetAtTime(0.04, now + 1.5, 1.2); }
      lastStage = stage;
    }

    if (stage === 'live') {
      // Crowd follows the excitement; captioned moments get an "oooh".
      const base = 0.03 + excite * 0.2;
      if (crowdG.gain.value < base) crowdG.gain.setTargetAtTime(base, now, 0.4);
      else crowdG.gain.setTargetAtTime(base, now, 1.2);
      events.forEach((ev, i) => { if (i > firedUpTo && ev.t <= t) { firedUpTo = i; if (ev.kind !== 'finish') oooh(); } });

      // Music, faster and a semitone higher in the final stretch.
      const final = t > FINISH_TIMES[0] - 8;
      const bpm = final ? 176 : 150;
      const sixteenth = 60 / bpm / 4;
      const tr = final ? 1 : 0;
      while (nextNote < now + 0.15) {
        const ph = PHRASES[phrase % PHRASES.length];
        const [n, len] = ph[idx];
        const freq = 523.25 * Math.pow(2, (n + tr) / 12);
        note(freq, nextNote, len * sixteenth * 0.9, 'square', 0.035, musicBus);
        note(freq * 2, nextNote, len * sixteenth * 0.5, 'triangle', 0.015, musicBus);
        // Bass and snare on every eighth.
        for (let k = 0; k < len; k++) {
          const at = nextNote + k * sixteenth;
          if ((sub + k) % 2 === 0) {
            const root = 130.81 * Math.pow(2, (BASS[phrase % BASS.length] + tr + (((sub + k) / 2) % 2 ? 7 : 0)) / 12);
            note(root, at, sixteenth * 1.6, 'triangle', 0.09, musicBus);
          }
          if ((sub + k) % 4 === 2) snare(at, 0.25);
        }
        sub += len; nextNote += len * sixteenth;
        idx++;
        if (idx >= ph.length) { idx = 0; phrase++; sub = 0; }
      }

      // Four-beat gallop following the leader's stride.
      const stride = 1 / (2.3 * Math.max(0.4, leaderSpeed));
      while (nextHoof < now + 0.12) {
        hoof(nextHoof, 0.22 + excite * 0.1);
        hoofBeat = (hoofBeat + 1) % 4;
        nextHoof += hoofBeat === 0 ? stride * 0.46 : stride * 0.18;
      }
    }
  }

  return {
    update,
    stop() {
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(0.0001, now, 0.1);
      setTimeout(() => { try { noise.stop(); master.disconnect(); } catch { /* already stopped */ } }, 600);
    },
  };
}
