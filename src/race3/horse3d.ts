import * as THREE from 'three';
import { BODY_PIVOT, GROUND, LEGS, NOSE_X, ap, bones, dir, angOf, legPose, limbPoint, rot, type Bones, type M, type P } from '../race2/horseArt';

/**
 * A 3D horse grown around the skeleton of the drawn one (race2/horseArt). The side outline gives the
 * top and bottom of every cross-section and this file adds the width. All gallop poses are computed
 * once and stored in a texture; the graphics card blends between them, so the six horses are a
 * single draw call and cost the processor nothing per frame.
 *
 * Local space: metres, nose at x = 0 looking towards +x, ground at y = 0, z towards the camera.
 */
export const S = 0.0112; // metres per art unit
export const POSES = 48;
const STAND_A = POSES, STAND_B = POSES + 1, ROWS = POSES + 2;
const TEX_W = 1024;

/** What each vertex is made of (coloured per horse in the shader). */
export const PART = { coat: 0, mane: 1, hoof: 2, sock: 3, eye: 4, tack: 5, cloth: 6, saddle: 7, muzzle: 8, white: 9, blaze: 10 } as const;

type V3 = [number, number, number];
type Ring = { t: P; b: P; w: number };
interface Ctx { s: number; bn: Bones; legs: { pts: P[]; flat: boolean }[]; flow: number }

const IDENT: M = [1, 0, 0, 1, 0, 0];

function gallopCtx(s: number): Ctx {
  return { s, bn: bones(s), flow: 1, legs: LEGS.map((l) => { const p = legPose(l, s); return { pts: p.pts, flat: p.stance && p.u < 0.78 }; }) };
}
/** Standing in the line-up; `k` 0 and 1 are the two ends of an idle movement (head and tail). */
function standCtx(k: number): Ctx {
  const neck = rot(-7 + k * 9, 232, 98);
  const head = rot(10 - k * 5, 262, 40);
  const mulM = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const bn: Bones = { root: IDENT, thorax: IDENT, pelvis: IDENT, neck, head: mulM(neck, head), tail: rot(k * 5, 88, 86) };
  const chain = (p0: P, ang: number[], len: number[]) => {
    const pts = [p0];
    ang.forEach((a, i) => { const d = dir(a); pts.push({ x: pts[i].x + d.x * len[i], y: pts[i].y + d.y * len[i] }); });
    pts[4].y = GROUND - 7;
    return pts;
  };
  const legs = LEGS.map((l) => ({
    flat: true,
    pts: l.kind === 'fore'
      ? chain({ x: 234 + (l.near ? 0 : 3), y: 108 }, [-54, l.near ? 2 : 6, l.near ? 0 : 3, 34], [32, 44, 30, 13])
      : chain({ x: 104, y: 96 }, [36, l.near ? -40 : -34, l.near ? 2 : 6, 36], [40, 46, 34, 13]),
  }));
  return { s: 0.2 + k * 0.3, bn, legs, flow: 0 };
}

/** Trunk, neck and head as one tube: [bone, top x, y] [bone, bottom x, y] half-width. */
type B = [keyof Bones, number, number, (keyof Bones)?];
const TRUNK: [B, B, number][] = [
  [['pelvis', 82, 92], ['pelvis', 80, 104], 8],
  [['pelvis', 88, 83], ['pelvis', 82, 116], 18],
  [['pelvis', 101, 76.5], ['pelvis', 90, 129], 25],
  [['pelvis', 119, 75], ['pelvis', 110, 134], 27.5],
  [['pelvis', 138, 79], ['pelvis', 128, 138, 'thorax'], 26],
  [['pelvis', 157, 85, 'thorax'], ['thorax', 145, 146], 27],
  [['thorax', 176, 86], ['thorax', 166, 149], 28.5],
  [['thorax', 196, 83.5], ['thorax', 190, 149], 27],
  [['thorax', 213, 79, 'neck'], ['thorax', 214, 147], 24.5],
  [['neck', 220, 68], ['thorax', 238, 137], 21],
  [['neck', 227, 58], ['thorax', 251, 121], 16.5],
  [['neck', 237, 48], ['neck', 255, 102, 'thorax'], 12.5],
  [['neck', 248, 39.5], ['neck', 260, 87], 10.5],
  [['neck', 258, 33, 'head'], ['neck', 268, 74, 'head'], 10],
  [['head', 268, 29], ['head', 279, 77], 12],
  [['head', 279, 31], ['head', 290, 80], 11.2],
  [['head', 288, 40], ['head', 298, 81], 9],
  [['head', 296, 49], ['head', 304, 82], 7.8],
  [['head', 303, 57], ['head', 310, 81], 8],
  [['head', 309, 63], ['head', 313, 77], 6.4],
];
const at = (bn: Bones, [bone, x, y, second]: B): P => {
  const p = ap(bn[bone], { x, y });
  if (!second) return p;
  const q = ap(bn[second], { x, y });
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
};

const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function ringAt(rs: Ring[], p: number): Ring {
  const n = rs.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(p))), t = p - i;
  const g = (k: number) => rs[Math.max(0, Math.min(n, k))];
  const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
  const q = (f: (r: Ring) => number) => cr(f(a), f(b), f(c), f(d), t);
  return { t: { x: q((r) => r.t.x), y: q((r) => r.t.y) }, b: { x: q((r) => r.b.x), y: q((r) => r.b.y) }, w: Math.max(0.5, q((r) => r.w)) };
}
/** Point of a cross-section at angle `th` (0 = top, + = near side), pushed out by `e` art units. */
function onRing(r: Ring, th: number, e = 0, z0 = 0): V3 {
  const cx = (r.t.x + r.b.x) / 2, cy = (r.t.y + r.b.y) / 2, ux = (r.t.x - r.b.x) / 2, uy = (r.t.y - r.b.y) / 2;
  const h = Math.hypot(ux, uy) || 1, c = Math.cos(th) * (1 + e / h);
  return [cx + ux * c, cy + uy * c, z0 + Math.sin(th) * (r.w + e)];
}

/** Collects the vertices of one pose; the first pose also records the topology. */
class Rec {
  pos: number[] = []; part: number[] = []; uv: number[] = []; idx: number[] = [];
  first: boolean;
  constructor(first: boolean) { this.first = first; }
  vert(p: V3, part: number, u = 0, v = 0) {
    this.pos.push((p[0] - NOSE_X) * S, (GROUND - p[1]) * S, p[2] * S);
    if (this.first) { this.part.push(part); this.uv.push(u, v); }
    return this.pos.length / 3 - 1;
  }
  /** Skin a list of rings. Closed tubes get end caps and always face outwards. */
  loft(rings: V3[][], part: number | ((i: number, j: number) => number), o: { open?: boolean; uv?: (i: number, j: number) => [number, number]; flip?: boolean } = {}) {
    const n = rings[0].length, start = this.pos.length / 3, i0 = this.idx.length;
    const pf = typeof part === 'number' ? () => part : part;
    rings.forEach((r, i) => r.forEach((p, j) => { const [u, v] = o.uv ? o.uv(i, j) : [0, 0]; this.vert(p, pf(i, j), u, v); }));
    const caps: number[] = [];
    if (!o.open) for (const i of [0, rings.length - 1]) {
      const c = rings[i].reduce<V3>((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]);
      caps.push(this.vert(c, pf(i, 0)));
    }
    if (!this.first) return;
    const m = o.open ? n - 1 : n;
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m; j++) {
      const a = start + i * n + j, b = start + i * n + ((j + 1) % n), c = a + n, d = b + n;
      this.idx.push(a, b, c, b, d, c);
    }
    if (!o.open) {
      const last = start + (rings.length - 1) * n;
      for (let j = 0; j < n; j++) this.idx.push(caps[0], start + ((j + 1) % n), start + j, caps[1], last + j, last + ((j + 1) % n));
      let vol = 0;
      for (let k = i0; k < this.idx.length; k += 3) {
        const [a, b, c] = [0, 1, 2].map((q) => this.idx[k + q] * 3), p = this.pos;
        vol += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
      }
      if (vol < 0) this.flip(i0);
    } else if (o.flip) this.flip(i0);
  }
  flip(from: number) { for (let k = from; k < this.idx.length; k += 3) { const t = this.idx[k]; this.idx[k] = this.idx[k + 1]; this.idx[k + 1] = t; } }
  ball(c: V3, r: number, part: number, m?: M, sx = 1) {
    const rings: V3[][] = [];
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      rings.push(Array.from({ length: 10 }, (_, j) => {
        const b = (j / 10) * Math.PI * 2;
        const p = { x: c[0] - Math.cos(a) * r * sx, y: c[1] + Math.sin(a) * Math.cos(b) * r }, q = m ? ap(m, p) : p;
        return [q.x, q.y, c[2] + Math.sin(a) * Math.sin(b) * r] as V3;
      }));
    }
    this.loft(rings, part);
  }
  /** A flat, tapering lock of hair along a centre line. */
  lock(line: V3[], width: number, thick: number, part: number) {
    const rings = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, u = i / (line.length - 1);
      const k = u < 0.35 ? 0.75 + 0.25 * (u / 0.35) : Math.pow(1 - (u - 0.35) / 0.65, 0.8) + 0.03;
      return Array.from({ length: 6 }, (_, j) => {
        const t = (j / 6) * Math.PI * 2, w = Math.cos(t) * width * k * 0.5, z = Math.sin(t) * thick * (0.4 + 0.6 * k) * 0.5;
        return [p[0] - (dy / l) * w, p[1] + (dx / l) * w, p[2] + z] as V3;
      });
    });
    this.loft(rings, part);
  }
}

// Leg cross-sections: [segment, t, front, back, half-width]
type LS = [number, number, number, number, number];
const FORE: LS[] = [[0, 0, 11, -13, 8], [0, 0.5, 14, -15, 10.5], [1, 0, 12.5, -14, 10], [1, 0.16, 11, -11, 8.4], [1, 0.5, 8.6, -7.8, 6.8], [1, 0.88, 6.9, -6.1, 5.8], [2, 0, 7.4, -6.6, 6.4], [2, 0.18, 5.6, -5.3, 4.9], [2, 0.5, 5, -4.9, 4.5], [2, 0.85, 5.4, -5.4, 4.9], [3, 0, 6, -6.4, 5.5], [3, 0.5, 4.6, -4.3, 4.6], [3, 1, 5.4, -5.4, 5.6]];
const HIND: LS[] = [[0, 0, 13, -14, 8], [0, 0.35, 17, -20, 12], [0, 0.7, 15.5, -22, 12.5], [1, 0, 11, -23, 11], [1, 0.22, 9.4, -16, 9.4], [1, 0.45, 8.2, -11.6, 7.8], [1, 0.75, 6.2, -7, 6], [2, 0, 6.8, -8, 6.2], [2, 0.16, 5.4, -5.8, 5], [2, 0.5, 4.9, -4.9, 4.6], [2, 0.85, 5.4, -5.4, 5], [3, 0, 5.8, -6.4, 5.5], [3, 0.5, 4.5, -4.2, 4.6], [3, 1, 5.4, -5.4, 5.6]];
const LEG_Z = { fore: 13, hind: 14.5 };

function build(c: Ctx, r: Rec) {
  const { bn, s, flow } = c;
  const trunk: Ring[] = TRUNK.map(([t, b, w]) => ({ t: at(bn, t), b: at(bn, b), w }));
  // body
  const SEG = 24, SUB = 3, rings: V3[][] = [];
  for (let i = 0; i <= (trunk.length - 1) * SUB; i++) { const q = ringAt(trunk, i / SUB); rings.push(Array.from({ length: SEG }, (_, j) => onRing(q, (j / SEG) * Math.PI * 2))); }
  r.loft(rings, (i, j) => {
    const p = i / SUB, top = Math.min(j, SEG - j);
    if (p > 17.4) return PART.muzzle;
    return p > 14.4 && top <= 1 ? PART.blaze : PART.coat;
  });
  // legs and hooves
  LEGS.forEach((l, i) => {
    const { pts, flat } = c.legs[i], side = l.near ? 1 : -1, z0 = LEG_Z[l.kind] * side;
    const base: Ring[] = (l.kind === 'fore' ? FORE : HIND).map(([sg, t, f, b, w]) => ({ t: limbPoint(pts, [sg, t, f]), b: limbPoint(pts, [sg, t, b]), w }));
    const defs = l.kind === 'fore' ? FORE : HIND, lr: V3[][] = [];
    for (let k = 0; k <= (base.length - 1) * 2; k++) { 
      // the top of the leg starts inside the body and comes out gradually, so no edge shows on the shoulder
      const q = ringAt(base, k / 2), deep = [0.35, 0.62, 0.86, 0.96][k] ?? 1;
      if (k < 2) { const f = k ? 0.8 : 0.45, mx = (q.t.x + q.b.x) / 2, my = (q.t.y + q.b.y) / 2; q.t = { x: mx + (q.t.x - mx) * f, y: my + (q.t.y - my) * f }; q.b = { x: mx + (q.b.x - mx) * f, y: my + (q.b.y - my) * f }; q.w *= f; }
      lr.push(Array.from({ length: 12 }, (_, j) => onRing(q, (j / 12) * Math.PI * 2, 0, z0 * deep))); }
    r.loft(lr, (k) => { const d = defs[Math.floor(k / 2)]; return d[0] + d[1] >= 2.3 ? PART.sock : PART.coat; });
    const co = pts[4], d = flat ? { x: 0, y: 1 } : dir(angOf(pts[3], co)), n = { x: d.y, y: -d.x };
    const hr = ([[-1, -5.4, 5.4, 5.8], [3, -5.6, 7.2, 6.5], [flat ? 7 : 7.6, -5.8, 9, 7.2]] as const).map(([dd, b, f, w]) => {
      const q: Ring = { t: { x: co.x + d.x * dd + n.x * f, y: co.y + d.y * dd + n.y * f }, b: { x: co.x + d.x * dd + n.x * b, y: co.y + d.y * dd + n.y * b }, w };
      return Array.from({ length: 12 }, (_, j) => onRing(q, (j / 12) * Math.PI * 2, 0, z0));
    });
    r.loft(hr, PART.hoof);
  });
  // ears, eyes, nostrils
  for (const z of [1, -1]) {
    const er: V3[][] = [0, 0.3, 0.65, 1].map((u) => {
      const rad = [3.6, 5, 3.4, 0.4][[0, 0.3, 0.65, 1].indexOf(u)];
      return Array.from({ length: 8 }, (_, j) => { const a = (j / 8) * Math.PI * 2; const q = ap(bn.head, { x: 265 - u * 5 + Math.cos(a) * rad, y: 34 - u * 21 }); return [q.x, q.y, z * (6 + u * 3) + Math.sin(a) * rad * 0.7] as V3; });
    });
    r.loft(er, PART.coat);
    r.ball([286, 48, z * 8.3], 4.6, PART.eye, bn.head);
    r.ball([288, 46, z * 12], 1.3, PART.white, bn.head);
    r.ball([308.5, 68, z * 5.9], 2, PART.eye, bn.head);
  }
  // mane, forelock and tail: overlapping locks that stream back and ripple once per stride
  const TAU = Math.PI * 2;
  for (let i = 0; i < 15; i++) {
    const u0 = i / 14, q = ringAt(trunk, 8.6 + u0 * 5), side = i % 3 === 0 ? -1 : 1, len = 30 + 7 * Math.sin(i * 2.4);
    const line: V3[] = [];
    for (let k = 0; k < 6; k++) {
      const u = k / 5, wv = Math.sin(TAU * (s - u * 0.55 - i * 0.045)) * 4.5 * u * flow;
      line.push([q.t.x + 2 - len * u * (0.25 + 0.72 * flow), q.t.y + 3 - 11 * Math.sin(Math.min(1, u * 1.3) * Math.PI) * (0.35 + 0.65 * flow) + (1 - flow) * 30 * u * u + 7 * u * flow + wv, side * (1 + u * (5 + 8 * (1 - flow))) + Math.sin(TAU * (s - u * 0.4 + i * 0.1)) * 2.5 * u * flow]);
    }
    r.lock(line, 13, 5, PART.mane);
  }
  for (let i = 0; i < 2; i++) {
    const line: V3[] = [0, 1, 2, 3].map((k) => { const u = k / 3, q = ap(bn.head, { x: 267 + u * (13 - 20 * flow), y: 29 + u * (12 - 16 * flow) + Math.sin(TAU * (s - u * 0.4)) * 2 * u }); return [q.x, q.y, (i ? 1 : -1) * (1.5 + 3 * u)]; });
    r.lock(line, 8, 5, PART.mane);
  }
  for (let i = 0; i < 11; i++) {
    const f = i / 10 - 0.5, len = 76 - Math.abs(f) * 30 + 6 * Math.sin(i * 3.1), line: V3[] = [];
    for (let k = 0; k < 8; k++) {
      const u = k / 7, wv = Math.sin(TAU * (s - u * 0.6 - i * 0.02)) * 9 * u * flow;
      const gx = 90 - len * u, gy = 85 - 13 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.8) + 17 * u * u + f * 26 * u + wv;
      const hx = 90 - 15 * Math.sin(Math.min(1, u * 2) * Math.PI / 2) + f * 10 * u, hy = 85 + 92 * u * u * (1 - Math.abs(f) * 0.3) + 8 * u;
      const q = ap(bn.tail, { x: gx * flow + hx * (1 - flow), y: gy * flow + hy * (1 - flow) });
      line.push([q.x, q.y, Math.sin(i * 2.3) * 8 * u + Math.sin(TAU * (s - u * 0.5 + 0.2)) * 4 * u * flow]);
    }
    r.lock(line, 14, 7, PART.mane);
  }
  // tack: number cloth on each side, saddle, girth, bridle and reins
  const sheet = (p0: number, p1: number, a0: number, a1: number, e: number, part: number, nI: number, nJ: number) => {
    const side = Math.sign(a1 - a0);
    const rr: V3[][] = [];
    for (let i = 0; i <= nI; i++) { const q = ringAt(trunk, p0 + ((p1 - p0) * i) / nI); rr.push(Array.from({ length: nJ + 1 }, (_, j) => onRing(q, a0 + ((a1 - a0) * j) / nJ, e))); }
    r.loft(rr, part, { open: true, uv: (i, j) => [side > 0 ? i / nI : 1 - i / nI, 1 - j / nJ], flip: side < 0 });
  };
  sheet(4.1, 7.35, 0, 1.95, 1.9, PART.cloth, 10, 9);
  sheet(4.1, 7.35, 0, -1.95, 1.9, PART.cloth, 10, 9);
  const band = (p0: number, p1: number, e: number, part: number) => {
    const rr: V3[][] = [];
    for (let i = 0; i <= 4; i++) { const q = ringAt(trunk, p0 + ((p1 - p0) * i) / 4), ee = e * Math.sin(((i + 0.35) / 4.7) * Math.PI); rr.push(Array.from({ length: SEG }, (_, j) => onRing(q, (j / SEG) * TAU, ee))); }
    r.loft(rr, part);
  };
  band(6.35, 6.75, 2.9, PART.tack);
  band(16.7, 17.05, 1.5, PART.tack);
  band(14.05, 14.35, 1.5, PART.tack);
  const sad: V3[][] = [];
  for (let i = 0; i <= 8; i++) { const q = ringAt(trunk, 5.2 + i * 0.2), lift = 3 + 4 * Math.pow(Math.abs(i / 4 - 1), 2); sad.push(Array.from({ length: 14 }, (_, j) => { const a = -0.75 + (1.5 * Math.min(j, 7)) / 7; return j <= 7 ? onRing(q, a, lift) : onRing(q, 0.75 - (1.5 * (j - 7)) / 7, 0.5); })); }
  r.loft(sad, PART.saddle);
  for (const z of [1, -1]) {
    const a = ap(bn.head, { x: 303, y: 73 }), b = ap(bn.root, { x: 217, y: 62 });
    const rr: V3[][] = [];
    for (let i = 0; i <= 5; i++) { const u = i / 5, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u + 5 * Math.sin(u * Math.PI), zz = z * (8 + 7 * Math.sin(u * Math.PI) - 2 * u); rr.push([[x, y - 0.9, zz], [x + 0.6, y, zz + 0.6], [x, y + 0.9, zz], [x - 0.6, y, zz - 0.6]]); }
    r.loft(rr, PART.tack);
  }
}

interface Baked { idx: number[]; part: number[]; uv: number[]; rest: number[]; P4: Float32Array<ArrayBuffer>; N4: Float32Array<ArrayBuffer>; rows: number }
let baked: Promise<Baked> | null = null;
/** Compute every pose once per page, a few at a time so the screen keeps moving while the teams bet. */
export function prepareHorse(): Promise<Baked> {
  return (baked ??= (async () => {
    const first = new Rec(true);
    build(gallopCtx(0), first);
    const n = first.pos.length / 3, rows = Math.ceil(n / TEX_W);
    const P4 = new Float32Array(TEX_W * rows * ROWS * 4), N4 = new Float32Array(TEX_W * rows * ROWS * 4);
    const tmp = new THREE.BufferGeometry();
    tmp.setIndex(first.idx);
    let since = performance.now();
    for (let k = 0; k < ROWS; k++) {
      const r = new Rec(false);
      build(k < POSES ? gallopCtx(k / POSES) : standCtx(k === STAND_B ? 1 : 0), r);
      tmp.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3));
      tmp.deleteAttribute('normal');
      tmp.computeVertexNormals();
      const nr = tmp.getAttribute('normal').array, off = k * rows * TEX_W * 4;
      for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) { P4[off + v * 4 + a] = r.pos[v * 3 + a]; N4[off + v * 4 + a] = nr[v * 3 + a]; }
      if (performance.now() - since > 12) { await new Promise((ok) => setTimeout(ok)); since = performance.now(); }
    }
    return { idx: first.idx, part: first.part, uv: first.uv, rest: first.pos, P4, N4, rows };
  })());
}

export interface HorseBake { geometry: THREE.InstancedBufferGeometry; pos: THREE.DataTexture; nor: THREE.DataTexture; rows: number }
/** Fresh graphics-card objects for one scene, over the shared poses. */
export async function bakeHorse(): Promise<HorseBake> {
  const b = await prepareHorse();
  const tex = (d: Float32Array<ArrayBuffer>) => { const t = new THREE.DataTexture(d, TEX_W, b.rows * ROWS, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(b.idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.rest, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(b.rest.length), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(b.part, 1));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(b.uv, 2));
  return { geometry: g, pos: tex(b.P4), nor: tex(b.N4), rows: b.rows };
}

/** GLSL shared by the visible and the shadow material: blend the two nearest poses and the line-up pose. */
export const POSE_GLSL = /* glsl */ `
uniform highp sampler2D uPos; uniform highp sampler2D uNor; uniform int uRows;
attribute vec3 aPose; // stride 0..1, gallop weight, idle 0..1
vec3 fetchPose(highp sampler2D t, int k) { return texelFetch(t, ivec2(gl_VertexID % ${TEX_W}, k * uRows + gl_VertexID / ${TEX_W}), 0).xyz; }
vec3 posed(highp sampler2D t) {
  float x = fract(aPose.x) * ${POSES}.0; int k = int(x);
  vec3 run = mix(fetchPose(t, k), fetchPose(t, (k + 1) % ${POSES}), fract(x));
  if (aPose.y > 0.999) return run;
  return mix(mix(fetchPose(t, ${STAND_A}), fetchPose(t, ${STAND_B}), aPose.z), run, aPose.y);
}
`;
export const PIVOT = { x: (BODY_PIVOT.x - NOSE_X) * S, y: (GROUND - BODY_PIVOT.y) * S };
/** Art coordinates → local metres. */
export const art = (x: number, y: number, z = 0) => new THREE.Vector3((x - NOSE_X) * S, (GROUND - y) * S, z * S);
