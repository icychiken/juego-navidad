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
  drumroll: (secs = 1.6) => { for (let t = 0; t < secs; t += 0.05) tone(90 + Math.random() * 30, t, 0.05, 'triangle', 0.06 + t * 0.03); },
};
