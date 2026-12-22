import type { Horse } from '../config/horses';
import { HEADS } from '../components/heads';
import { maneMarkup, tailMarkup } from './hair';

/**
 * Side view of a galloping racehorse (facing right, 320×240), drawn as SVG so it can become textures.
 *
 * Legs follow equine anatomy and a transverse gallop (footfalls: far hind, near hind, far fore,
 * near fore, then the gathered suspension, as in Muybridge's 1878 photographs):
 *  - Foreleg: shoulder → humerus → elbow (points back) → forearm → carpus/"knee" (only bends
 *    backwards) → cannon → fetlock → pastern → hoof. In stance the carpus is locked straight and the
 *    fetlock sinks under load; in swing the carpus folds the hoof up behind, then the leg reaches out.
 *  - Hind leg: hip → femur → stifle (points forward) → tibia/gaskin → hock (points back) → cannon →
 *    fetlock → pastern → hoof. Stifle and hock flex and extend together (reciprocal apparatus).
 * Stance is solved with inverse kinematics so the hoof stays planted; swing uses joint-angle key poses.
 *
 * The drawing is split in layers so the race can tint one shared set of frames per coat:
 *  body (legs, torso, neck, head; tintable), markings (white socks and blaze) and rider (saddle cloth
 *  and jockey, which only move with the body).
 */
export const GALLOP_FRAMES = 30;
export const ART_W = 320;
export const ART_H = 240;
export const NOSE_X = 311;
export const GROUND = 216;
export const BODY_PIVOT = { x: 165, y: 110 };
const HOOF_H = 7;

type P = { x: number; y: number };
const f = (n: number) => n.toFixed(1);
const RAD = Math.PI / 180;
const dir = (deg: number): P => ({ x: Math.sin(deg * RAD), y: Math.cos(deg * RAD) }); // 0° = straight down, + = forward
const angOf = (a: P, b: P) => Math.atan2(b.x - a.x, b.y - a.y) / RAD;
const add = (a: P, d: P, l: number): P => ({ x: a.x + d.x * l, y: a.y + d.y * l });
const smooth = (x: number) => x * x * (3 - 2 * x);

export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- body motion

/** Vertical bob (px, + = down) and pitch (deg, + = nose down) over the stride `s` ∈ [0,1). */
export function bodyMotion(s: number) {
  // Highest in the gathered suspension (~0.86), lowest while the forelegs take the weight.
  const y = -6.5 * Math.cos(2 * Math.PI * (s - 0.86)) + 1;
  // Hind push lifts the forehand; the landing forelegs then vault it up again.
  const pitch = 3 * Math.sin(2 * Math.PI * (s - 0.1));
  return { y, pitch };
}
/** The jockey absorbs part of the horse's bob. */
export function jockeyOffset(s: number) {
  return -bodyMotion(s).y * 0.55 + 1.4 * Math.sin(2 * Math.PI * (s - 0.2));
}
// ---------------------------------------------------------------- skeleton (bones as affine maps)

/**
 * The horse is a hierarchy of bones. Each bone is an affine map from the rest drawing to the
 * current pose, built on its parent's, so every part follows the one it hangs from:
 *   root (bob + pitch) → thorax → scapula (rotates with the foreleg) → foreleg chain
 *                      → pelvis (the back flexes and extends each stride) → hind-leg chain, tail
 *                      → neck → head (reacts to the neck, staying more level)
 */
type M = [number, number, number, number, number, number]; // SVG matrix(a b c d e f)
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const rot = (deg: number, cx: number, cy: number): M => {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
};
const tr = (x: number, y: number): M => [1, 0, 0, 1, x, y];
const ap = (m: M, p: P): P => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
const mx = (m: M) => `matrix(${m.map((v) => v.toFixed(4)).join(' ')})`;

const LUMBAR = { x: 150, y: 92 };
const SCAP_TOP = { x: 214, y: 86 };
const NECK_BASE = { x: 232, y: 98 };
const POLL = { x: 262, y: 40 };
const DOCK = { x: 88, y: 86 };
const wave = (s: number, ph: number) => Math.cos(2 * Math.PI * (s - ph));

/** Back flexion (deg): rounds in the gathered suspension, extends while the hind legs push off. */
const spineFlex = (s: number) => -4.5 * wave(s, 0.95);
const neckAngle = (s: number) => 6 * Math.sin(2 * Math.PI * (s - 0.35)); // nods down as the forelegs land

interface Bones { root: M; thorax: M; pelvis: M; neck: M; head: M; tail: M }
function bones(s: number): Bones {
  const { y, pitch } = bodyMotion(s);
  const root = mul(tr(0, y), rot(pitch, BODY_PIVOT.x, BODY_PIVOT.y));
  const pelvis = mul(root, rot(spineFlex(s), LUMBAR.x, LUMBAR.y));
  const neck = mul(root, rot(neckAngle(s), NECK_BASE.x, NECK_BASE.y));
  const head = mul(neck, rot(-0.45 * neckAngle(s - 0.04), POLL.x, POLL.y));
  // The tail reacts to the pelvis a moment later and lifts with speed.
  const tail = mul(pelvis, rot(1.8 * spineFlex(s - 0.08) - 4, DOCK.x, DOCK.y));
  return { root, thorax: root, pelvis, neck, head, tail };
}
/** Scapula rotation follows the humerus: protraction pulls the point of the shoulder forward and up. */
const scapula = (s: number, humerus: number) => mul(bones(s).thorax, rot(Math.max(-12, Math.min(12, -0.35 * (humerus + 40))), SCAP_TOP.x, SCAP_TOP.y));

// ---------------------------------------------------------------- legs

type Kind = 'fore' | 'hind';
interface LegDef { kind: Kind; land: number; near: boolean }
/** Stride fraction at which each hoof lands, in footfall order. */
export const LEGS: LegDef[] = [
  { kind: 'hind', land: 0.0, near: false },
  { kind: 'hind', land: 0.1, near: true },
  { kind: 'fore', land: 0.3, near: false },
  { kind: 'fore', land: 0.4, near: true },
];
const STANCE: Record<Kind, number> = { hind: 0.26, fore: 0.25 };

// Stance sweep (touch → lift) matches how far the ground moves under a planted hoof at race speed.
const FORE = { pivot: { x: 234, y: 108 }, len: [32, 44, 30, 13], touch: 46, lift: -42 };
const HIND = { pivot: { x: 104, y: 96 }, len: [40, 46, 34, 13], touch: 40, lift: -52 };

/** Absolute segment angles [upper, middle, cannon, pastern] for the swing, at swing fractions .25/.5/.75. */
const SWING_KEYS: Record<Kind, number[][]> = {
  // humerus, forearm, cannon, pastern
  fore: [
    [-30, -20, -100, -120], // carpus folds: hoof flicks up behind the elbow
    [0, 75, -60, -80], //      forearm lifts forward with the cannon still tucked (gathered suspension)
    [-10, 60, 50, 40], //      the cannon unfolds and the leg reaches ahead, then retracts to land
  ],
  // femur, tibia, cannon, pastern
  hind: [
    [5, -70, -25, -60], //     after push-off the hock flexes and the hoof flicks up behind
    [62, -50, 25, 0], //       stifle and hock flex together, hoof swings forward under the belly
    [52, -30, 30, 35], //      reaching forward to land under the body
  ],
};

function ik(a: P, target: P, l1: number, l2: number, bend: 1 | -1): { joint: P; end: P } {
  let dx = target.x - a.x, dy = target.y - a.y;
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01, min = Math.abs(l1 - l2) + 0.01;
  const k = d > max ? max / d : d < min ? min / d : 1;
  dx *= k; dy *= k; d *= k;
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  // In SVG coords (y down) a positive rotation turns a downward vector towards the back (−x).
  const ang = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, cosA)));
  return { joint: { x: a.x + Math.cos(ang) * l1, y: a.y + Math.sin(ang) * l1 }, end: { x: a.x + dx, y: a.y + dy } };
}

interface LegPose { pts: P[]; stance: boolean; u: number; hoof: P }

/** Pastern angle in stance: fetlock sinks under load, then the heel lifts for breakover. */
function stancePastern(kind: Kind, u: number) {
  const top = kind === 'fore' ? 70 : 62;
  return u < 0.45 ? 38 + (top - 38) * Math.sin((u / 0.45) * Math.PI / 2) : top - (top - 14) * Math.pow((u - 0.45) / 0.55, 1.3);
}

/** Where the leg hangs from: the shoulder joint (on the scapula) or the hip joint (on the pelvis). */
function legPivot(kind: Kind, s: number, humerus = -40): P {
  return kind === 'fore' ? ap(scapula(s, humerus), FORE.pivot) : ap(bones(s).pelvis, HIND.pivot);
}

function stancePose(kind: Kind, u: number, s: number): P[] {
  const g = kind === 'fore' ? FORE : HIND;
  const breakover = Math.max(0, (u - 0.78) / 0.22);
  const coronet = { x: g.pivot.x + g.touch + (g.lift - g.touch) * u, y: GROUND - HOOF_H - 6 * breakover * breakover };
  const pa = stancePastern(kind, u);
  const fet = add(coronet, dir(pa), -g.len[3]);
  if (kind === 'fore') {
    // Carpus locked: forearm + cannon act as one column; the elbow points back. The scapula
    // follows the humerus, which moves the shoulder joint, so solve twice.
    let pivot = legPivot('fore', s);
    let sol = ik(pivot, fet, g.len[0], g.len[1] + g.len[2], 1);
    pivot = legPivot('fore', s, angOf(pivot, sol.joint));
    sol = ik(pivot, fet, g.len[0], g.len[1] + g.len[2], 1);
    const knee = add(sol.joint, dir(angOf(sol.joint, sol.end)), g.len[1]);
    return [pivot, sol.joint, knee, sol.end, coronet];
  }
  // Reciprocal apparatus: hock angle follows the load; stifle points forward, hock back.
  const pivot = legPivot('hind', s);
  const hock = u < 0.45 ? 150 - 18 * Math.sin((u / 0.45) * Math.PI / 2) : 132 + 36 * smooth((u - 0.45) / 0.55);
  const [l1, l2, l3] = g.len;
  const d2 = Math.sqrt(l2 * l2 + l3 * l3 - 2 * l2 * l3 * Math.cos(hock * RAD));
  const { joint: stifle } = ik(pivot, fet, l1, d2, -1);
  const { joint: hk, end } = ik(stifle, fet, l2, l3, 1);
  return [pivot, stifle, hk, end, coronet];
}

function anglesOf(pts: P[]) {
  return [0, 1, 2, 3].map((i) => angOf(pts[i], pts[i + 1]));
}

/** Catmull-Rom through angle keys at equally spaced times (including both ends). */
function spline(keys: number[], v: number) {
  const n = keys.length - 1;
  const x = Math.min(n - 1e-9, Math.max(0, v * n));
  const i = Math.floor(x), t = x - i;
  const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(n, i + 2)];
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}

const poseCache = new Map<string, LegPose>();
export function legPose(leg: LegDef, s: number): LegPose {
  const key = `${leg.kind}${leg.land}:${s.toFixed(5)}`;
  const hit = poseCache.get(key);
  if (hit) return hit;
  const g = leg.kind === 'fore' ? FORE : HIND;
  const st = STANCE[leg.kind];
  const ph = (s - leg.land + 1) % 1; // 0 = touchdown
  let pose: LegPose;
  if (ph < st) {
    const pts = stancePose(leg.kind, ph / st, s);
    pose = { pts, stance: true, u: ph / st, hoof: { x: pts[4].x, y: GROUND } };
  } else {
    const v = (ph - st) / (1 - st);
    // Swing: interpolate joint angles from the lift-off pose, through the key poses, to touchdown.
    const liftS = (leg.land + st) % 1, touchS = leg.land;
    const a0 = anglesOf(stancePose(leg.kind, 1, liftS));
    const a1 = anglesOf(stancePose(leg.kind, 0, touchS));
    const keys = SWING_KEYS[leg.kind];
    const ang = [0, 1, 2, 3].map((j) => spline([a0[j], keys[0][j], keys[1][j], keys[2][j], a1[j]], v));
    const pts: P[] = [legPivot(leg.kind, s, ang[0])];
    for (let j = 0; j < 4; j++) pts.push(add(pts[j], dir(ang[j]), g.len[j]));
    // Never let a swinging hoof dip into the track.
    const over = pts[4].y + HOOF_H - GROUND;
    if (over > 0) pts[4] = { x: pts[4].x, y: pts[4].y - over };
    pose = { pts, stance: false, u: v, hoof: { x: pts[4].x, y: pts[4].y + HOOF_H } };
  }
  if (poseCache.size > 4000) poseCache.clear();
  poseCache.set(key, pose);
  return pose;
}

/** Hoof positions (art coordinates) and whether each is on the ground: for dust. */
export function hoofContacts(s: number) {
  return LEGS.map((l) => { const p = legPose(l, s); return { x: p.hoof.x, y: p.hoof.y, stance: p.stance, u: p.u, near: l.near }; });
}

// ---------------------------------------------------------------- skin

/**
 * The skin is one continuous outline around torso, neck, head and the near legs (the far legs get
 * their own, behind). Every outline point is bound to one or more bones with weights; points where
 * a leg meets the body are blended between the body bone and the limb, so the skin stretches and
 * folds there instead of opening a gap or showing two pieces overlapping. Limb points ride along the
 * leg chain; at the joints their normal is the average of the two segments around it.
 */
type BoneName = keyof Bones;
type LimbAt = [seg: number, t: number, off: number]; // off > 0 front of the leg, < 0 behind
type Bind = { bone: BoneName; p: P } | { leg: number; at: LimbAt };
type SkinPt = [Bind, number][];

function limbPoint(pts: P[], [seg, t, off]: LimbAt): P {
  const segDir = (j: number) => { const a = pts[j], b = pts[j + 1]; const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
  let d = segDir(seg);
  if (t <= 0 && seg > 0) { const p = segDir(seg - 1); d = { x: d.x + p.x, y: d.y + p.y }; }
  if (t >= 1 && seg < 3) { const n = segDir(seg + 1); d = { x: d.x + n.x, y: d.y + n.y }; }
  const l = Math.hypot(d.x, d.y) || 1;
  const front = { x: d.y / l, y: -d.x / l };
  const a = pts[seg], b = pts[seg + 1];
  return { x: a.x + (b.x - a.x) * t + front.x * off, y: a.y + (b.y - a.y) * t + front.y * off };
}

// Width profiles of the visible legs, top → bottom: front edge (+) and back edge (−).
const PROFILE: Record<Kind, { front: LimbAt[]; back: LimbAt[] }> = {
  fore: {
    front: [[1, 0.1, 10], [1, 0.5, 8], [1, 0.88, 6.3], [2, 0, 6.6], [2, 0.18, 5.1], [2, 0.5, 4.6], [2, 0.85, 4.8], [3, 0, 5.2], [3, 0.5, 3.9], [3, 1, 4.4]],
    back: [[1, 0.04, -11], [1, 0.16, -9.4], [1, 0.5, -6.8], [1, 0.88, -5.6], [2, 0, -6.2], [2, 0.18, -4.7], [2, 0.5, -4.3], [2, 0.85, -4.8], [3, 0, -5.9], [3, 0.5, -3.6], [3, 1, -4.4]],
  },
  hind: {
    // stifle bulge in front, then the gaskin narrows to the hock; the cannon is thin and straight
    front: [[0, 0.8, 11.5], [0, 1, 9.6], [1, 0.12, 9], [1, 0.42, 7.4], [1, 0.75, 5.4], [2, 0, 6], [2, 0.16, 4.7], [2, 0.5, 4.2], [2, 0.85, 4.7], [3, 0, 5.1], [3, 0.5, 3.8], [3, 1, 4.3]],
    // muscular gaskin, thin Achilles tendon, clear point of hock behind
    back: [[1, 0.22, -15.5], [1, 0.45, -11], [1, 0.7, -6.6], [1, 0.9, -5], [2, 0, -7.4], [2, 0.08, -5.4], [2, 0.25, -4.2], [2, 0.5, -4.2], [2, 0.85, -4.7], [3, 0, -5.8], [3, 0.5, -3.5], [3, 1, -4.3]],
  },
};

const B = (bone: BoneName, x: number, y: number, w = 1): [Bind, number] => [{ bone, p: { x, y } }, w];
const Lb = (leg: number, at: LimbAt, w = 1): [Bind, number] => [{ leg, at }, w];
const NEAR_HIND = 1, NEAR_FORE = 3;
const limbRun = (leg: number, list: LimbAt[]): SkinPt[] => list.map((at) => [Lb(leg, at)]);
const rev = <T,>(a: T[]) => [...a].reverse();

/** The near-side outline, clockwise from the withers along the back. */
const SKIN: SkinPt[] = [
  [B('thorax', 214, 80, 0.6), B('neck', 214, 80, 0.4)],
  [B('thorax', 196, 84)], [B('thorax', 176, 86)],
  [B('thorax', 156, 86, 0.5), B('pelvis', 156, 86, 0.5)],
  [B('pelvis', 138, 80)], [B('pelvis', 118, 76)], [B('pelvis', 100, 77)], [B('pelvis', 88, 84)],
  // near hind leg: point of buttock → hamstrings (pelvis blending into the thigh and gaskin) →
  // gaskin … hoof … front of the cannon → stifle → flank fold
  [B('pelvis', 82, 99.001)],
  [B('pelvis', 83, 114, 0.7), Lb(NEAR_HIND, [1, 0, -24], 0.3)],
  [B('pelvis', 87, 129, 0.35), Lb(NEAR_HIND, [1, 0.1, -19], 0.65)],
  ...limbRun(NEAR_HIND, PROFILE.hind.back),
  ...limbRun(NEAR_HIND, rev(PROFILE.hind.front)),
  [B('pelvis', 122, 134, 0.45), Lb(NEAR_HIND, [0, 0.6, 13], 0.55)],
  [B('pelvis', 140, 146, 0.7), B('thorax', 140, 146, 0.3)],
  [B('thorax', 160, 148)], [B('thorax', 182, 147)], [B('thorax', 200, 146)],
  // near foreleg: girth → back of the forearm … hoof … front of the forearm → chest
  [B('thorax', 212, 146, 0.5), Lb(NEAR_FORE, [1, 0, -11], 0.5)],
  ...limbRun(NEAR_FORE, PROFILE.fore.back),
  ...limbRun(NEAR_FORE, rev(PROFILE.fore.front)),
  [B('thorax', 238, 136, 0.5), Lb(NEAR_FORE, [0, 0.75, 12], 0.5)],
  [B('thorax', 250, 125)], [B('thorax', 254, 112)],
  // neck underside, head, and back up the crest
  [B('thorax', 252, 104, 0.5), B('neck', 252, 104, 0.5)],
  [B('neck', 257, 92)], [B('neck', 263, 80)],
  [B('neck', 270, 70, 0.5), B('head', 270, 70, 0.5)],
  [B('head', 284, 76)], [B('head', 296, 80)], [B('head', 305, 80)], [B('head', 311, 73)], [B('head', 310, 65)],
  [B('head', 302, 56)], [B('head', 293, 46)], [B('head', 285, 37)], [B('head', 276, 31)], [B('head', 266, 30)],
  [B('head', 258, 33, 0.5), B('neck', 258, 33, 0.5)],
  [B('neck', 248, 40)], [B('neck', 236, 49)], [B('neck', 226, 59)], [B('neck', 218, 70)],
];

const HAMSTRING = SKIN.findIndex((pt) => pt.length === 1 && 'bone' in pt[0][0] && pt[0][0].p.y === 99.001);

function resolve(pt: SkinPt, bn: Bones, legs: LegPose[]): P {
  let x = 0, y = 0;
  for (const [b, w] of pt) {
    const q = 'bone' in b ? ap(bn[b.bone], b.p) : limbPoint(legs[b.leg].pts, b.at);
    x += q.x * w; y += q.y * w;
  }
  return { x, y };
}

/** Smooth closed path through the points (Catmull-Rom as cubic Béziers). */
function closedPath(ps: P[]) {
  const n = ps.length;
  let d = `M${f(ps[0].x)} ${f(ps[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = ps[(i - 1 + n) % n], p1 = ps[i], p2 = ps[(i + 1) % n], p3 = ps[(i + 2) % n];
    d += `C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d + 'Z';
}

/** Outline of one whole leg (for the far legs) or of a stretch of it (socks). */
function limbOutline(pts: P[], kind: Kind, fromSeg = -1) {
  const keep = (at: LimbAt) => at[0] + at[1] >= fromSeg;
  const front = PROFILE[kind].front.filter(keep).map((at) => limbPoint(pts, at));
  const back = PROFILE[kind].back.filter(keep).map((at) => limbPoint(pts, at));
  if (fromSeg < 0) {
    // Close the top well inside the body.
    if (kind === 'fore') return closedPath([limbPoint(pts, [0, 0.55, 9]), ...front, ...rev(back), limbPoint(pts, [0, 0.55, -9])]);
    return closedPath([limbPoint(pts, [0, 0.4, 10]), ...front, ...rev(back), limbPoint(pts, [1, 0.1, -19]), limbPoint(pts, [1, 0, -21]), limbPoint(pts, [0, 0.45, -12])]);
  }
  return closedPath([...front, ...rev(back)]);
}

/** Far hind leg: hangs from the far side of the rump with its own hamstring line, like the near one. */
function farHindOutline(pts: P[], pelvis: M) {
  const front = PROFILE.hind.front.map((at) => limbPoint(pts, at));
  const back = PROFILE.hind.back.map((at) => limbPoint(pts, at));
  const A = ap(pelvis, { x: 85, y: 101 }), G = back[0];
  const dx = G.x - A.x, dy = G.y - A.y, len = Math.hypot(dx, dy) || 1;
  const out = { x: -dy / len, y: dx / len };
  const ham = [1, 2].map((k) => { const t = k / 3, b = 0.1 * len * Math.sin(Math.PI * t); return { x: A.x + dx * t + out.x * b, y: A.y + dy * t + out.y * b }; });
  return closedPath([ap(pelvis, { x: 112, y: 100 }), A, ...ham, ...back, ...rev(front), limbPoint(pts, [0, 0.4, 10])]);
}

function hoofPath(pose: LegPose) {
  const c = pose.pts[4], pastern = angOf(pose.pts[3], c);
  if (pose.stance && pose.u < 0.78) return `M${f(c.x - 4.4)} ${f(c.y)} L${f(c.x + 4.4)} ${f(c.y)} L${f(c.x + 8.5)} ${GROUND} L${f(c.x - 4.6)} ${GROUND}Z`;
  const d = dir(pastern), n = { x: d.y, y: -d.x };
  const p = (dd: number, nn: number) => `${f(c.x + d.x * dd + n.x * nn)} ${f(c.y + d.y * dd + n.y * nn)}`;
  return `M${p(0, -4.4)} L${p(0, 4.4)} L${p(8, 6.4)} L${p(7.2, -4.6)}Z`;
}

// ---------------------------------------------------------------- whole horse

const MARKED = new Set([1, 4]); // white socks on the near legs and a blaze
const frameS = (frame: number) => (((frame % GALLOP_FRAMES) + GALLOP_FRAMES) % GALLOP_FRAMES) / GALLOP_FRAMES;

/** Coat filters: fine hair grain and soft blur for muscle shading. */
function coatDefs(key: string, coat: string, skin: string) {
  const light = shade(coat, 0.12), dark = shade(coat, -0.35);
  return `<defs>`
    + `<linearGradient id="${key}b" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="152"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${coat}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`
    + `<linearGradient id="${key}f" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="152"><stop offset="0" stop-color="${shade(coat, -0.15)}"/><stop offset="1" stop-color="${shade(coat, -0.45)}"/></linearGradient>`
    + `<filter id="${key}g" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="0.7 2.6" numOctaves="2" seed="4" result="n"/>`
    + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.8 0 0 0 -0.38" result="dk"/>`
    + `<feComposite in="dk" in2="SourceAlpha" operator="in" result="dkc"/>`
    + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -0.5 0 0 0 0.17" result="lt"/>`
    + `<feComposite in="lt" in2="SourceAlpha" operator="in" result="ltc"/>`
    + `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="dkc"/><feMergeNode in="ltc"/></feMerge></filter>`
    + `<filter id="${key}s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>`
    + `<filter id="${key}t" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>`
    + `<clipPath id="${key}c"><path d="${skin}"/></clipPath>`
    + `</defs>`;
}

/** Muscle relief, each piece riding on its bone so it moves with the muscle under it. */
function relief(key: string, coat: string, bn: Bones, legs: LegPose[]) {
  const L = shade(coat, 0.4), D = shade(coat, -0.6);
  const on = (m: M, body: string) => `<g transform="${mx(m)}">${body}</g>`;
  const fore = legs[NEAR_FORE].pts, hind = legs[NEAR_HIND].pts;
  const along = (a: P, b: P, w: number, c: string, o: number) => `<path d="M${f(a.x)} ${f(a.y)} L${f(b.x)} ${f(b.y)}" stroke="${c}" stroke-width="${w}" opacity="${o}" stroke-linecap="round"/>`;
  const sh = (p: P, d: P, k: number) => ({ x: p.x + d.x * k, y: p.y + d.y * k });
  const fdir = (a: P, b: P) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.y - a.y) / l, y: -(b.x - a.x) / l }; };
  const fa = fdir(fore[1], fore[2]), ga = fdir(hind[1], hind[2]), ca = fdir(fore[2], fore[3]), ch = fdir(hind[2], hind[3]);
  return `<g clip-path="url(#${key}c)"><g filter="url(#${key}s)">`
    + on(bn.pelvis, `<ellipse cx="106" cy="98" rx="16" ry="24" fill="${L}" opacity="0.22" transform="rotate(-30 106 98)"/><ellipse cx="120" cy="84" rx="9" ry="6" fill="${L}" opacity="0.35"/><path d="M140 92 C132 108 128 124 130 140" stroke="${D}" stroke-width="8" fill="none" opacity="0.26"/>`)
    + on(bn.thorax, `<ellipse cx="172" cy="104" rx="30" ry="12" fill="${L}" opacity="0.14"/><ellipse cx="170" cy="148" rx="58" ry="10" fill="${D}" opacity="0.4"/><ellipse cx="212" cy="142" rx="14" ry="7" fill="${D}" opacity="0.4"/>`)
    // shoulder and arm muscles follow the humerus; thigh and gaskin follow femur and tibia
    + `<ellipse cx="${f((fore[0].x + fore[1].x) / 2)}" cy="${f((fore[0].y + fore[1].y) / 2 - 6)}" rx="15" ry="22" fill="${L}" opacity="0.3" transform="rotate(${f(-angOf(fore[0], fore[1]))} ${f((fore[0].x + fore[1].x) / 2)} ${f((fore[0].y + fore[1].y) / 2)})"/>`
    + along(sh(fore[0], fa, -14), sh(fore[1], fa, -10), 7, D, 0.3)
    + `</g>`
    // leg light on the front edge, tendons in shadow behind
    + `<g filter="url(#${key}t)">` + along(sh(fore[1], fa, 5), sh(fore[2], fa, 3), 2.2, L, 0.35) + along(sh(fore[1], fa, -5), sh(fore[2], fa, -3.5), 2.2, D, 0.3)
    + along(sh(fore[2], ca, 2.6), sh(fore[3], ca, 2.8), 1.4, L, 0.3) + along(sh(fore[2], ca, -2.6), sh(fore[3], ca, -2.8), 1.6, D, 0.35)
    + along(sh(hind[1], ga, 5), sh(hind[2], ga, 3), 2.2, L, 0.3) + along(sh(hind[2], ch, -2.6), sh(hind[3], ch, -2.8), 1.6, D, 0.35) + `</g>`
    + `<path d="M96 78 C120 74 150 86 176 85 C196 84 206 76 218 79" stroke="${L}" stroke-width="2.2" fill="none" opacity="0.55" filter="url(#${key}t)" transform="${mx(bn.root)}"/>`
    + on(bn.neck, `<g filter="url(#${key}s)"><path d="M218 80 C228 64 242 50 258 40" stroke="${L}" stroke-width="8" fill="none" opacity="0.35"/><path d="M266 72 C256 84 246 96 238 104" stroke="${D}" stroke-width="5" fill="none" opacity="0.35"/></g>`)
    + on(bn.head, `<g filter="url(#${key}s)"><ellipse cx="270" cy="54" rx="10" ry="11" fill="${L}" opacity="0.38"/><path d="M300 64 C306 70 310 76 306 80" stroke="${D}" stroke-width="9" fill="none" opacity="0.55"/></g><path d="M262 46 C266 58 274 66 282 70" stroke="${D}" stroke-width="1.6" fill="none" opacity="0.4" filter="url(#${key}t)"/>`)
    + `</g>`;
}

/** Regions of the drawing the tail and mane layers cover (art units). */
export const TAIL_CROP = { x: -30, y: 50, w: 175, h: 190 };
export const MANE_CROP = { x: 196, y: 0, w: 124, h: 130 };
/** The dense hair is baked at this many pixels per art unit, for twice the gallop poses. */
export const HAIR_SCALE = 2;
export const HAIR_POSES = GALLOP_FRAMES * 2;

/** Bone maps the hair hangs from at `frame`: tail, neck, and head relative to the neck (forelock). */
export function hairTransforms(frame: number) {
  const s = frameS(frame);
  const bn = bones(s);
  return { tail: bn.tail as number[], neck: bn.neck as number[], headRel: rot(-0.45 * neckAngle(s - 0.04), POLL.x, POLL.y) as number[] };
}

export type BodyLayer = 'body' | 'marks' | 'tail' | 'mane';

/**
 * One layer of the horse without rider at `frame` (fractional frames give in-between poses).
 * `coat` (and `hair` for tail and mane) may be a neutral colour so the race can tint a shared set
 * of frames per horse.
 */
export function horseBodySVG(frame: number, coat: string, mode: BodyLayer = 'body', key = 'h', hair = '#ffffff'): string {
  const s = frameS(frame);
  const bn = bones(s);
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">`;
  if (mode === 'tail') return `${open}<g transform="${mx(bn.tail)}">${tailMarkup(s, hair)}</g></svg>`;
  if (mode === 'mane') {
    const headRel = rot(-0.45 * neckAngle(s - 0.04), POLL.x, POLL.y); // head relative to the neck
    return `${open}<g transform="${mx(bn.neck)}">${maneMarkup(s, hair, mx(headRel))}</g></svg>`;
  }
  const legs = LEGS.map((l) => legPose(l, s));
  if (mode === 'marks') {
    const w = '#f6f1e8';
    const blaze = `<g transform="${mx(bn.head)}"><path d="M280 38 C290 48 298 58 304 66 L300 68 C292 58 284 48 278 40Z" fill="${w}"/></g>`;
    const socks = [NEAR_HIND, NEAR_FORE].map((i) => `<path d="${limbOutline(legs[i].pts, LEGS[i].kind, 2.3)}" fill="${w}"/>`).join('');
    return `${open}${blaze}${socks}</svg>`;
  }

  const skinPts = SKIN.map((pt) => resolve(pt, bn, legs));
  // Hamstrings: the skin from the point of buttock to the back of the gaskin is a gently convex
  // line that stretches with the leg, so it never folds into a crease under the rump.
  {
    const A = skinPts[HAMSTRING], G = skinPts[HAMSTRING + 3];
    const dx = G.x - A.x, dy = G.y - A.y, len = Math.hypot(dx, dy) || 1;
    const out = { x: -dy / len, y: dx / len };
    for (const k of [1, 2]) {
      const t = k / 3, bulge = 0.1 * len * Math.sin(Math.PI * t);
      skinPts[HAMSTRING + k] = { x: A.x + dx * t + out.x * bulge, y: A.y + dy * t + out.y * bulge };
    }
  }
  const skin = closedPath(skinPts);
  const dark = shade(coat, -0.35);
  const farLegs = LEGS.map((l, i) => (l.near ? '' : `<path d="${l.kind === 'hind' ? farHindOutline(legs[i].pts, bn.pelvis) : limbOutline(legs[i].pts, l.kind)}" fill="url(#${key}f)"/>`)).join('');
  const hooves = (near: boolean) => LEGS.map((l, i) => (l.near === near ? `<path d="${hoofPath(legs[i])}" fill="${near ? '#2a211b' : '#1c1612'}"/>` : '')).join('');
  const ears = `<g transform="${mx(bn.head)}"><path d="M261 33 L260 15 L270 30Z" fill="${coat}"/><path d="M263 30 L263 19 L267 29Z" fill="${shade(coat, -0.55)}"/></g>`;
  const face = `<g transform="${mx(bn.head)}">`
    + `<path d="M296 62 C304 66 310 70 310 74" stroke="${dark}" stroke-width="2" fill="none"/>`
    + `<path d="M300 70 C304 69 306 72 304 75 C302 76 300 74 300 70Z" fill="#1a120c"/>`
    + `<ellipse cx="276" cy="44" rx="3.6" ry="2.8" fill="#1a120c"/><path d="M272 42 C275 39 279 40 281 43" stroke="${dark}" stroke-width="1.2" fill="none"/><circle cx="277.2" cy="43" r="0.9" fill="#fff"/>`
    + `<path d="M266 36 C272 46 284 60 298 66 M270 68 C276 60 284 52 290 46" stroke="#3a2416" stroke-width="2.2" fill="none"/>`
    + `</g>`;

  return open + coatDefs(key, coat, skin)
    + `<ellipse cx="170" cy="${GROUND + 5}" rx="${f(78 - bodyMotion(s).y * 2)}" ry="7" fill="#000" opacity="0.22"/>`
    + `<g filter="url(#${key}g)">${farLegs}</g>${hooves(false)}`
    + ears
    + `<g filter="url(#${key}g)"><path d="${skin}" fill="url(#${key}b)"/></g>`
    + relief(key, coat, bn, legs)
    + face
    + hooves(true)
    + `</svg>`;
}


function headSVG(h: Horse, x: number, y: number, size: number) {
  const k = size / 24;
  return `<g transform="translate(${f(x - 12 * k)} ${f(y - 12 * k)}) scale(${f(k)})">${HEADS[h.head]}</g>`;
}

/** Saddle cloth with number (moves with the body), at rest position. */
function saddleMarkup(h: Horse, number?: number) {
  return `<path d="M146 84 C160 90 178 90 196 84 L200 116 C180 122 160 122 142 116Z" fill="${h.silk}"/>`
    + `<path d="M146 84 C160 90 178 90 196 84" stroke="#fff" stroke-width="2.5" fill="none" opacity="0.7"/>`
    + (number !== undefined ? `<text x="171" y="110" text-anchor="middle" font-size="20" font-weight="800" font-family="Atkinson Hyperlegible, Arial, sans-serif" fill="#fff">${number}</text>` : '')
    + `<path d="M156 82 C168 78 184 78 194 82 L192 88 C180 86 168 86 158 88Z" fill="#3a2416"/>`
    + `<path d="M178 88 L174 144" stroke="#3a2416" stroke-width="4"/>`;
}
/** Jockey crouched forward in racing position, at rest position. */
function jockeyMarkup(h: Horse) {
  return `<path d="M176 92 L188 118" stroke="#3a2416" stroke-width="1.6"/>`
    + `<path d="M166 78 C176 80 186 86 196 92 L194 100 C182 96 172 92 162 88Z" fill="#f3eee4"/>`
    + `<path d="M194 92 L186 112 L192 114 L202 94Z" fill="#f3eee4"/>`
    + `<path d="M184 110 L196 112 L198 120 L182 118Z" fill="#1d1d22"/>`
    + `<path d="M160 74 C172 60 196 54 214 58 C220 62 220 70 214 74 C198 74 180 80 166 86 C160 84 158 78 160 74Z" fill="${h.silk}"/>`
    + `<path d="M170 66 C184 60 200 58 212 60" stroke="#fff" stroke-width="3" fill="none" opacity="0.55"/>`
    + `<path d="M206 64 C218 70 228 76 238 80" stroke="${h.silk}" stroke-width="8" stroke-linecap="round" fill="none"/>`
    + `<circle cx="240" cy="81" r="4.5" fill="#f1c27d"/>`
    + `<path d="M240 82 C252 76 262 70 272 66" stroke="#3a2416" stroke-width="1.6" fill="none"/>`
    + headSVG(h, 218, 44, 50);
}

/** Rider layers as standalone SVGs at rest (the race moves them with `bodyMotion`/`jockeyOffset`). */
export function riderSVG(h: Horse, part: 'saddle' | 'jockey', number?: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">${part === 'saddle' ? saddleMarkup(h, number) : jockeyMarkup(h)}</svg>`;
}

export const hasMarkings = (h: Horse) => MARKED.has(h.n);

/** Complete horse with rider at `frame`, for the DOM (cards, phones, preview). */
export function horseSVG(h: Horse, frame: number, opts: { number?: number } = {}): string {
  const s = frameS(frame);
  const { y: by, pitch } = bodyMotion(s);
  const strip = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const tail = strip(horseBodySVG(frame, h.coat, 'tail', `c${h.n}`, h.mane));
  const body = strip(horseBodySVG(frame, h.coat, 'body', `c${h.n}`));
  const marks = hasMarkings(h) ? strip(horseBodySVG(frame, h.coat, 'marks')) : '';
  const mane = strip(horseBodySVG(frame, h.coat, 'mane', `c${h.n}`, h.mane));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">`
    + tail + body + marks + mane
    + `<g transform="translate(0 ${f(by)}) rotate(${f(pitch)} ${BODY_PIVOT.x} ${BODY_PIVOT.y})">${saddleMarkup(h, opts.number)}<g transform="translate(0 ${f(jockeyOffset(s))})">${jockeyMarkup(h)}</g></g>`
    + `</svg>`;
}

// The 3D race (src/race3) builds its horse on this same skeleton, so both gallop alike.
export { ap, bones, dir, angOf, limbPoint, tr, mul, rot };
export type { Bones, M, P };
