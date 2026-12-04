// Synthesized sound effects (Web Audio): no files, no copyright.
let ctx: AudioContext | null = null;
const KEY = 'jn-muted';
export const isMuted = () => localStorage.getItem(KEY) === '1';
export const setMuted = (m: boolean) => localStorage.setItem(KEY, m ? '1' : '0');

export function audioCtx(): AudioContext | null {
  return ac();
}

function ac(): AudioContext | null {
  if (isMuted()) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18) {
  const a = ac(); if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = a.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  tick: () => tone(1200, 0, 0.05, 'square', 0.05),
  urgent: () => tone(880, 0, 0.12, 'square', 0.08),
  correct: () => { tone(784, 0, 0.15, 'triangle'); tone(1175, 0.12, 0.3, 'triangle'); },
  wrong: () => { tone(220, 0, 0.25, 'sawtooth', 0.08); tone(165, 0.18, 0.35, 'sawtooth', 0.08); },
  bell: () => { [1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.07, 0.9, 'sine', 0.08)); },
  whoosh: () => { for (let i = 0; i < 8; i++) tone(300 + i * 120, i * 0.025, 0.12, 'triangle', 0.04); },
  pop: () => tone(660, 0, 0.08, 'triangle', 0.12),
  fanfare: () => {
    const n = [523, 659, 784, 1047, 784, 1047];
    n.forEach((f, i) => tone(f, i * 0.13, i === n.length - 1 ? 0.9 : 0.16, 'triangle', 0.16));
  },
  hoof: (fast = false) => { tone(fast ? 150 : 120, 0, 0.06, 'triangle', 0.09); tone(fast ? 170 : 135, 0.09, 0.06, 'triangle', 0.07); },
  /** Reveal of a board slot: higher and brighter the better the answer (rank 0 = top). */
  ding: (rank = 0) => { const f = 1568 / Math.pow(1.12, rank); tone(f, 0, 0.5, 'sine', 0.12); tone(f * 2, 0.02, 0.35, 'sine', 0.05); },
  /** Short rising sting for a reveal. */
  sting: () => { [392, 523, 659, 1047].forEach((f, i) => tone(f, i * 0.06, 0.25 + i * 0.05, 'triangle', 0.1)); },
  /** Crowd applause: a cloud of short noisy clicks. */
  applause: (secs = 2.5) => {
    const a = ac(); if (!a) return;
    const len = Math.floor(a.sampleRate * secs);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let n = 0; n < 2600 * secs; n++) {
      const at = Math.floor(Math.random() * len), w = 120 + Math.floor(Math.random() * 300);
      for (let k = 0; k < w && at + k < len; k++) d[at + k] += (Math.random() * 2 - 1) * Math.exp(-k / 60) * 0.5;
    }
    for (let i = 0; i < len; i++) d[i] *= Math.min(1, i / (a.sampleRate * 0.2), (len - i) / (a.sampleRate * 0.8));
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.5;
    const g = a.createGain(); g.gain.value = 0.35;
    src.connect(f).connect(g).connect(a.destination); src.start();
  },
  drumroll: (secs = 1.6) => { for (let t = 0; t < secs; t += 0.05) tone(90 + Math.random() * 30, t, 0.05, 'triangle', 0.06 + t * 0.03); },
};
