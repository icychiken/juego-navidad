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
function bodyPoint(p: P, s: number): P {
  const { y, pitch } = bodyMotion(s);
  const a = pitch * RAD;
  const dx = p.x - BODY_PIVOT.x, dy = p.y - BODY_PIVOT.y;
  return { x: BODY_PIVOT.x + dx * Math.cos(a) - dy * Math.sin(a), y: BODY_PIVOT.y + dx * Math.sin(a) + dy * Math.cos(a) + y };
}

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

const FORE = { pivot: { x: 234, y: 108 }, len: [32, 44, 30, 13], touch: 36, lift: -32 };
const HIND = { pivot: { x: 104, y: 96 }, len: [40, 46, 34, 13], touch: 30, lift: -42 };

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

function stancePose(kind: Kind, u: number, s: number): P[] {
  const g = kind === 'fore' ? FORE : HIND;
  const pivot = bodyPoint(g.pivot, s);
  const breakover = Math.max(0, (u - 0.78) / 0.22);
  const coronet = { x: g.pivot.x + g.touch + (g.lift - g.touch) * u, y: GROUND - HOOF_H - 6 * breakover * breakover };
  const pa = stancePastern(kind, u);
  const fet = add(coronet, dir(pa), -g.len[3]);
  if (kind === 'fore') {
    // Carpus locked: forearm + cannon act as one column; the elbow points back.
    const { joint: elbow, end } = ik(pivot, fet, g.len[0], g.len[1] + g.len[2], 1);
    const knee = add(elbow, dir(angOf(elbow, end)), g.len[1]);
    return [pivot, elbow, knee, end, coronet];
  }
  // Reciprocal apparatus: hock angle follows the load; stifle points forward, hock back.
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

export function legPose(leg: LegDef, s: number): LegPose {
  const g = leg.kind === 'fore' ? FORE : HIND;
  const st = STANCE[leg.kind];
  const ph = (s - leg.land + 1) % 1; // 0 = touchdown
  if (ph < st) {
    const pts = stancePose(leg.kind, ph / st, s);
    return { pts, stance: true, u: ph / st, hoof: { x: pts[4].x, y: GROUND } };
  }
  const v = (ph - st) / (1 - st);
  // Swing: interpolate joint angles from the lift-off pose, through the key poses, to touchdown.
  const liftS = (leg.land + st) % 1, touchS = leg.land;
  const a0 = anglesOf(stancePose(leg.kind, 1, liftS));
  const a1 = anglesOf(stancePose(leg.kind, 0, touchS));
  const keys = SWING_KEYS[leg.kind];
  const ang = [0, 1, 2, 3].map((j) => spline([a0[j], keys[0][j], keys[1][j], keys[2][j], a1[j]], v));
  const pts: P[] = [bodyPoint(g.pivot, s)];
  for (let j = 0; j < 4; j++) pts.push(add(pts[j], dir(ang[j]), g.len[j]));
  // Never let a swinging hoof dip into the track.
  const over = pts[4].y + HOOF_H - GROUND;
  if (over > 0) pts[4] = { x: pts[4].x, y: pts[4].y - over };
  return { pts, stance: false, u: v, hoof: { x: pts[4].x, y: pts[4].y + HOOF_H } };
}

/** Hoof positions (art coordinates) and whether each is on the ground: for dust. */
export function hoofContacts(s: number) {
  return LEGS.map((l) => { const p = legPose(l, s); return { x: p.hoof.x, y: p.hoof.y, stance: p.stance, u: p.u, near: l.near }; });
}

function taper(a: P, b: P, wa: number, wb: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
  const c = Math.cos(ang), s = Math.sin(ang);
  return `M${f(a.x + c * wa / 2)} ${f(a.y + s * wa / 2)} L${f(b.x + c * wb / 2)} ${f(b.y + s * wb / 2)} L${f(b.x - c * wb / 2)} ${f(b.y - s * wb / 2)} L${f(a.x - c * wa / 2)} ${f(a.y - s * wa / 2)}Z`;
}

function hoofPath(c: P, pastern: number, pose: LegPose) {
  if (pose.stance && pose.u < 0.78) {
    // Sole flat on the ground.
    return `M${f(c.x - 4)} ${f(c.y)} L${f(c.x + 4)} ${f(c.y)} L${f(c.x + 8)} ${GROUND} L${f(c.x - 4)} ${GROUND}Z`;
  }
  const d = dir(pastern), n = { x: d.y, y: -d.x };
  const p = (dd: number, nn: number) => `${f(c.x + d.x * dd + n.x * nn)} ${f(c.y + d.y * dd + n.y * nn)}`;
  return `M${p(0, -4)} L${p(0, 4)} L${p(8, 6)} L${p(7, -4)}Z`;
}

function legSVG(leg: LegDef, s: number, coat: string, mode: 'body' | 'marks', sock: boolean, key = 'h') {
  const pose = legPose(leg, s);
  const [a, b, c, d, e] = pose.pts;
  const pastern = angOf(d, e);
  const col = leg.near ? coat : shade(coat, -0.3);
  const shadeCol = shade(coat, -0.45);
  const fore = leg.kind === 'fore';
  if (mode === 'marks') {
    if (!sock) return '';
    const w = '#f6f1e8';
    return `<path d="${taper(c, d, 10, 8.5)}" fill="${w}"/><circle cx="${f(d.x)}" cy="${f(d.y)}" r="5" fill="${w}"/><path d="${taper(d, e, 8, 7)}" fill="${w}"/>`;
  }
  const parts: string[] = [];
  // Upper segment is mostly muscle blending into the body (shoulder/arm, or the big thigh).
  const grad = `url(#${key}${leg.near ? 'b' : 'f'})`;
  parts.push(`<circle cx="${f(a.x)}" cy="${f(a.y)}" r="${fore ? 15 : 21}" fill="${grad}"/>`);
  parts.push(`<path d="${taper(a, b, fore ? 30 : 42, fore ? 20 : 24)}" fill="${grad}"/>`);
  parts.push(`<circle cx="${f(b.x)}" cy="${f(b.y)}" r="${fore ? 9 : 11}" fill="${grad}"/>`);
  // Forearm / gaskin with tendon shadow on the back edge.
  parts.push(`<path d="${taper(b, c, fore ? 18 : 17, fore ? 11 : 10)}" fill="${col}"/>`);
  parts.push(`<path d="${taper(b, c, 4, 2)}" fill="${shadeCol}" opacity="0.35" transform="translate(${fore ? -4 : -3} 0)"/>`);
  parts.push(`<path d="${taper(b, c, 4, 1.5)}" fill="${shade(coat, 0.5)}" opacity="${leg.near ? 0.3 : 0.15}" transform="translate(${fore ? 4 : 3} 0)"/>`);
  // Knee (carpus) or hock, with the point of the hock behind.
  parts.push(`<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${fore ? 6.2 : 6}" fill="${col}"/>`);
  if (!fore) {
    const dc = dir(angOf(c, d));
    const p = { x: c.x - dc.y * 5, y: c.y + dc.x * 5 }; // point of hock, behind the joint
    parts.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="3.6" fill="${col}"/>`);
  }
  // Cannon, fetlock, pastern, hoof.
  parts.push(`<path d="${taper(c, d, 10, 8.5)}" fill="${col}"/>`);
  parts.push(`<path d="${taper(c, d, 2.5, 2)}" fill="${shadeCol}" opacity="0.3" transform="translate(-2.5 0)"/>`);
  parts.push(`<circle cx="${f(d.x)}" cy="${f(d.y)}" r="5" fill="${col}"/>`);
  parts.push(`<path d="${taper(d, e, 8, 7)}" fill="${col}"/>`);
  parts.push(`<path d="${hoofPath(e, pastern, pose)}" fill="${leg.near ? '#2a211b' : '#1c1612'}"/>`);
  return parts.join('');
}

// ---------------------------------------------------------------- whole horse

const MARKED = new Set([1, 4]); // white socks on the near legs and a blaze
const frameS = (frame: number) => (((frame % GALLOP_FRAMES) + GALLOP_FRAMES) % GALLOP_FRAMES) / GALLOP_FRAMES;

const TORSO = 'M84 98 C80 82 96 74 118 76 C140 79 156 88 176 86 C196 84 206 76 218 80 C236 86 252 98 254 114 C256 128 246 140 230 143 C214 146 196 143 176 144 C150 146 128 146 112 140 C94 134 86 116 84 98 Z';
const NECK = 'M212 84 C220 66 236 50 256 38 L274 40 C282 50 280 62 270 70 C262 80 256 96 252 112 C244 104 228 92 212 84Z';
const HEAD = 'M258 34 C266 28 278 30 286 38 C294 48 304 58 310 66 C314 72 310 80 302 80 C292 80 282 74 272 70 C262 66 254 56 254 46 C254 40 255 37 258 34Z';

/** Coat filters: fine hair grain along the body and soft blur for muscle shading. */
function coatDefs(key: string, coat: string) {
  const light = shade(coat, 0.22), dark = shade(coat, -0.35);
  return `<defs>`
    + `<linearGradient id="${key}b" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="152"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${coat}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`
    + `<linearGradient id="${key}f" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="152"><stop offset="0" stop-color="${shade(coat, -0.15)}"/><stop offset="1" stop-color="${shade(coat, -0.45)}"/></linearGradient>`
    + `<linearGradient id="${key}m" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></linearGradient>`
    + `<filter id="${key}g" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="0.7 2.6" numOctaves="2" seed="4" result="n"/>`
    + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.9 0 0 0 -0.42" result="dk"/>`
    + `<feComposite in="dk" in2="SourceAlpha" operator="in" result="dkc"/>`
    + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -0.7 0 0 0 0.26" result="lt"/>`
    + `<feComposite in="lt" in2="SourceAlpha" operator="in" result="ltc"/>`
    + `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="dkc"/><feMergeNode in="ltc"/></feMerge></filter>`
    + `<filter id="${key}s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>`
    + `<filter id="${key}t" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>`
    + `<clipPath id="${key}c"><path d="${TORSO}"/></clipPath>`
    + `<clipPath id="${key}n"><path d="${NECK}"/><path d="${HEAD}"/></clipPath>`
    + `</defs>`;
}

/** Muscle relief on the torso: shoulder, ribs, hindquarter, flank and girth, as soft light and shade. */
function torsoRelief(key: string, coat: string) {
  const L = shade(coat, 0.55), D = shade(coat, -0.6);
  return `<g clip-path="url(#${key}c)">`
    + `<g filter="url(#${key}s)">`
    + `<ellipse cx="108" cy="96" rx="26" ry="22" fill="${L}" opacity="0.35"/>` // hindquarter
    + `<ellipse cx="120" cy="84" rx="9" ry="6" fill="${L}" opacity="0.35"/>` // point of hip
    + `<ellipse cx="224" cy="106" rx="16" ry="24" fill="${L}" opacity="0.32" transform="rotate(-25 224 106)"/>` // shoulder
    + `<ellipse cx="172" cy="104" rx="30" ry="12" fill="${L}" opacity="0.14"/>` // ribs
    + `<path d="M212 84 C220 100 226 116 228 136" stroke="${D}" stroke-width="7" fill="none" opacity="0.32"/>` // behind the shoulder
    + `<ellipse cx="214" cy="140" rx="16" ry="8" fill="${D}" opacity="0.45"/>` // girth / elbow
    + `<path d="M140 92 C132 108 128 124 130 140" stroke="${D}" stroke-width="8" fill="none" opacity="0.28"/>` // flank
    + `<path d="M96 116 C104 126 112 134 124 142" stroke="${D}" stroke-width="7" fill="none" opacity="0.3"/>` // stifle line
    + `<ellipse cx="170" cy="146" rx="60" ry="10" fill="${D}" opacity="0.4"/>` // belly
    + `</g>`
    + `<path d="M96 78 C120 74 150 86 176 85 C196 84 206 76 218 79" stroke="${L}" stroke-width="2.2" fill="none" opacity="0.55" filter="url(#${key}t)"/>` // rim light on the topline
    + `<path d="M164 96 C170 110 172 124 170 138 M180 96 C186 110 188 124 186 138" stroke="${D}" stroke-width="1.4" fill="none" opacity="0.16" filter="url(#${key}t)"/>` // ribs
    + `</g>`;
}

/** Neck and head detail: crest light, jugular groove, cheek, muzzle, eye and nostril. */
function headRelief(key: string, coat: string) {
  const L = shade(coat, 0.55), D = shade(coat, -0.6);
  return `<g clip-path="url(#${key}n)"><g filter="url(#${key}s)">`
    + `<path d="M218 80 C228 64 242 50 258 40" stroke="${L}" stroke-width="8" fill="none" opacity="0.35"/>` // crest
    + `<path d="M266 72 C256 84 246 96 238 104" stroke="${D}" stroke-width="5" fill="none" opacity="0.35"/>` // jugular groove
    + `<ellipse cx="270" cy="54" rx="10" ry="11" fill="${L}" opacity="0.38"/>` // cheek
    + `<path d="M300 64 C306 70 310 76 306 80" stroke="${D}" stroke-width="9" fill="none" opacity="0.55"/>` // muzzle
    + `</g>`
    + `<path d="M262 46 C266 58 274 66 282 70" stroke="${D}" stroke-width="1.6" fill="none" opacity="0.4" filter="url(#${key}t)"/>` // jaw line
    + `</g>`;
}

export type BodyLayer = 'body' | 'marks' | 'tail' | 'mane';

/**
 * One layer of the horse without rider at `frame`. `coat` (and `hair` for tail and mane) may be a
 * neutral colour so the race can tint a shared set of frames per horse.
 */
export function horseBodySVG(frame: number, coat: string, mode: BodyLayer = 'body', key = 'h', hair = '#ffffff'): string {
  const s = frameS(frame);
  const { y: by, pitch } = bodyMotion(s);
  const dark = shade(coat, -0.35);
  const body = `translate(0 ${f(by)}) rotate(${f(pitch)} ${BODY_PIVOT.x} ${BODY_PIVOT.y})`;
  const neckA = 6 * Math.sin(2 * Math.PI * (s - 0.35)); // head nods down as the forelegs take the weight
  const neckT = `rotate(${f(neckA)} 232 98)`;
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">`;

  if (mode === 'tail') return `${open}<g transform="${body}">${tailMarkup(s, hair)}</g></svg>`;
  if (mode === 'mane') return `${open}<g transform="${body}"><g transform="${neckT}">${maneMarkup(s, hair)}</g></g></svg>`;
  const legs = (near: boolean) => LEGS.filter((l) => l.near === near).map((l) => legSVG(l, s, coat, mode, near, key)).join('');
  const far = mode === 'body' ? `<g filter="url(#${key}g)">${legs(false)}</g>` : legs(false);
  const near = mode === 'body' ? `<g filter="url(#${key}g)">${legs(true)}</g>` : legs(true);
  if (mode === 'marks') {
    const blaze = `<g transform="${body}"><g transform="${neckT}"><path d="M280 38 C290 48 298 58 304 66 L300 68 C292 58 284 48 278 40Z" fill="#f6f1e8"/></g></g>`;
    return `${open}${blaze}${near}</svg>`;
  }

  const torso = `<g filter="url(#${key}g)"><path d="${TORSO}" fill="url(#${key}b)"/></g>` + torsoRelief(key, coat);
  const neck = `<g transform="${neckT}">`
    + `<g filter="url(#${key}g)"><path d="${NECK}" fill="url(#${key}b)"/><path d="${HEAD}" fill="${coat}"/></g>`
    + headRelief(key, coat)
    + `<path d="M296 62 C304 66 310 70 310 74" stroke="${dark}" stroke-width="2" fill="none"/>`
    + `<path d="M300 70 C304 69 306 72 304 75 C302 76 300 74 300 70Z" fill="#1a120c"/>` // nostril
    + `<ellipse cx="276" cy="44" rx="3.6" ry="2.8" fill="#1a120c"/><path d="M272 42 C275 39 279 40 281 43" stroke="${dark}" stroke-width="1.2" fill="none"/><circle cx="277.2" cy="43" r="0.9" fill="#fff"/>`
    + `<path d="M262 32 L262 16 L270 30Z" fill="${coat}"/><path d="M264 30 L264 20 L268 29Z" fill="${shade(coat, -0.55)}"/>`
    + `<path d="M266 36 C272 46 284 60 298 66 M270 68 C276 60 284 52 290 46" stroke="#3a2416" stroke-width="2.2" fill="none"/>`
    + `</g>`;

  return open + coatDefs(key, coat)
    + `<ellipse cx="170" cy="${GROUND + 5}" rx="${f(78 - by * 2)}" ry="7" fill="#000" opacity="0.22"/>`
    + far
    + `<g transform="${body}">${torso}${neck}</g>`
    + near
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
