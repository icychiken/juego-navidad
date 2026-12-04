/**
 * 1000 individual hairs for the mane (370 + 30 of forelock) and the tail (600). Each hair is a chain
 * of segments whose angles follow the stride with a delay that grows towards the tip, so a wave runs
 * down the hair (secondary motion). All motion is periodic in the stride `s`, so the cycle loops.
 */
export const TAIL_HAIRS = 600;
export const MANE_HAIRS = 370;
export const FORELOCK_HAIRS = 30;

type P = { x: number; y: number };
const RAD = Math.PI / 180;
const f = (n: number) => n.toFixed(1);

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface Hair { root: P; len: number; base: number; spread: number; delay: number; ph: number; flutter: number; width: number; shade: number }

function shadeHex(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

const bez = (p0: P, p1: P, p2: P, p3: P, t: number): P => {
  const u = 1 - t;
  return { x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y };
};

function makeTail(n: number, seed: number, widthK: number): Hair[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => {
    const t = r();
    const mid = 1 - Math.abs(r() - 0.5) * 1.4;
    return {
      root: { x: 91 - t * 15 + (r() - 0.5) * 3, y: 84 + t * 15 + (r() - 0.5) * 3 },
      len: 42 + 38 * mid * (0.75 + r() * 0.25) - t * 6,
      base: -64, spread: (r() - 0.55) * 26, delay: r() * 0.05, ph: r(), flutter: 2 + r() * 4,
      width: (0.45 + r() * 0.6) * widthK, shade: -0.38 + r() * 0.58,
    };
  });
}

// Crest of the neck in neck-group coordinates, withers → poll.
const CREST: P[] = [{ x: 214, y: 82 }, { x: 222, y: 62 }, { x: 238, y: 46 }, { x: 258, y: 34 }];
function makeMane(n: number, seed: number, widthK: number): Hair[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => {
    const t = r();
    const root = bez(CREST[0], CREST[1], CREST[2], CREST[3], t);
    return {
      root: { x: root.x + (r() - 0.5) * 2, y: root.y + (r() - 0.2) * 3 },
      len: (11 + 13 * Math.sin(Math.PI * (0.15 + t * 0.8))) * (0.8 + r() * 0.35),
      base: -58 + t * 8, spread: (r() - 0.5) * 22, delay: t * 0.08 + r() * 0.03, ph: r(), flutter: 4 + r() * 6,
      width: (0.45 + r() * 0.5) * widthK, shade: -0.35 + r() * 0.55,
    };
  });
}
function makeForelock(n: number, seed: number, widthK: number): Hair[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({
    root: { x: 260 + r() * 5, y: 30 + r() * 4 }, len: 8 + r() * 7,
    base: 58, spread: (r() - 0.5) * 30, delay: r() * 0.04, ph: r(), flutter: 3 + r() * 4,
    width: (0.45 + r() * 0.4) * widthK, shade: -0.3 + r() * 0.5,
  }));
}

/** Hair is 40% finer than at first. The vector version (cards, phones) keeps 1000 hairs. */
const THIN = 0.6;
const TAIL = makeTail(TAIL_HAIRS, 11, THIN);
const MANE = makeMane(MANE_HAIRS, 23, THIN);
const FORELOCK = makeForelock(FORELOCK_HAIRS, 29, THIN);

/** The race uses 100× more hairs (100 000), baked once into images: see drawHairLayer. */
export const DENSE = 100;
let dense: { tail: Hair[]; mane: Hair[]; forelock: Hair[] } | null = null;
const denseSets = () => (dense ??= {
  tail: makeTail(TAIL_HAIRS * DENSE, 11, THIN),
  mane: makeMane(MANE_HAIRS * DENSE, 23, THIN),
  forelock: makeForelock(FORELOCK_HAIRS * DENSE, 29, THIN),
});

const SEG = 5;
function hairPts(h: Hair, s: number, swingAmp: number, swingPhase: number, droop: number): P[] {
  const pts: P[] = [h.root];
  const step = h.len / SEG;
  for (let k = 0; k < SEG; k++) {
    const along = k / (SEG - 1);
    const a = h.base + h.spread * (0.55 + 0.45 * along)
      + swingAmp * Math.sin(2 * Math.PI * (s - swingPhase - h.delay - 0.06 * k))
      + h.flutter * along * Math.sin(2 * Math.PI * (2 * s + h.ph))
      + droop * along * along;
    const prev = pts[k];
    pts.push({ x: prev.x + Math.sin(a * RAD) * step, y: prev.y + Math.cos(a * RAD) * step });
  }
  return pts;
}
function hairPath(h: Hair, s: number, swingAmp: number, swingPhase: number, droop: number): string {
  const pts = hairPts(h, s, swingAmp, swingPhase, droop);
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const m = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
    d += `Q${f(pts[i].x)} ${f(pts[i].y)} ${f(m.x)} ${f(m.y)}`;
  }
  d += `L${f(pts[pts.length - 1].x)} ${f(pts[pts.length - 1].y)}`;
  return d;
}

const TAIL_MOTION: [number, number, number] = [12, 0.05, 22];
const MANE_MOTION: [number, number, number] = [14, 0.45, 10];
const FORELOCK_MOTION: [number, number, number] = [8, 0.4, 6];

/**
 * Draw the dense hair of one layer on a canvas whose transform already maps tail (or neck)
 * coordinates to pixels. White and greys, semi-transparent strands, so the race can tint it.
 */
export function drawHairLayer(ctx: CanvasRenderingContext2D, layer: 'tail' | 'mane', s: number, headRel?: number[]) {
  const sets = denseSets();
  ctx.lineCap = 'round';
  const draw = (hairs: Hair[], [amp, ph, droop]: [number, number, number]) => {
    for (let i = 0; i < hairs.length; i += 24) {
      // Strokes in small batches so overlapping strands build up density like real hair.
      const h0 = hairs[i];
      const v = Math.round(255 * (h0.shade >= 0 ? 1 : 1 + h0.shade));
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = h0.width;
      ctx.beginPath();
      for (let j = i; j < Math.min(hairs.length, i + 24); j++) {
        const p = hairPts(hairs[j], s, amp, ph, droop);
        ctx.moveTo(p[0].x, p[0].y);
        for (let k = 1; k < p.length - 1; k++) ctx.quadraticCurveTo(p[k].x, p[k].y, (p[k].x + p[k + 1].x) / 2, (p[k].y + p[k + 1].y) / 2);
        ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
      }
      ctx.stroke();
    }
  };
  if (layer === 'tail') { draw(sets.tail, TAIL_MOTION); return; }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#d9d9d9';
  ctx.fill(new Path2D('M214 82 C222 62 238 46 258 34 L262 39 C246 50 236 62 229 80 C225 86 219 86 214 82Z'));
  draw(sets.mane, MANE_MOTION);
  if (headRel) { ctx.save(); ctx.transform(headRel[0], headRel[1], headRel[2], headRel[3], headRel[4], headRel[5]); draw(sets.forelock, FORELOCK_MOTION); ctx.restore(); }
}

/** Group hairs by colour and width so a frame is a handful of long paths instead of 1000 elements. */
function strokes(hairs: Hair[], s: number, color: string, swingAmp: number, swingPhase: number, droop: number) {
  const buckets = new Map<string, string[]>();
  for (const h of hairs) {
    const key = `${shadeHex(color, Math.round(h.shade * 6) / 6)}|${(Math.round(h.width * 4) / 4).toFixed(2)}`;
    const list = buckets.get(key) ?? [];
    list.push(hairPath(h, s, swingAmp, swingPhase, droop));
    buckets.set(key, list);
  }
  return [...buckets.entries()].map(([k, ds]) => {
    const [c, w] = k.split('|');
    return `<path d="${ds.join('')}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  }).join('');
}

/** Tail hairs in body coordinates (lifts and streams back, swinging with the stride). */
export function tailMarkup(s: number, color: string) {
  return strokes(TAIL, s, color, ...TAIL_MOTION);
}

/** Mane and forelock in neck-group coordinates (streams back in the wind, flutters with each stride). */
export function maneMarkup(s: number, color: string, headTransform = '') {
  const base = `<path d="M214 82 C222 62 238 46 258 34 L262 39 C246 50 236 62 229 80 C225 86 219 86 214 82Z" fill="${shadeHex(color, -0.15)}"/>`;
  return base + strokes(MANE, s, color, ...MANE_MOTION) + `<g transform="${headTransform}">${strokes(FORELOCK, s, color, ...FORELOCK_MOTION)}</g>`;
}
