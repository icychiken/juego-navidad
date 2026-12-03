import type { Horse } from '../config/horses';
import { HEADS } from '../components/heads';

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

function legSVG(leg: LegDef, s: number, coat: string, mode: 'body' | 'marks', sock: boolean) {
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
  parts.push(`<path d="${taper(a, b, fore ? 30 : 42, fore ? 20 : 24)}" fill="${col}"/>`);
  parts.push(`<circle cx="${f(b.x)}" cy="${f(b.y)}" r="${fore ? 9 : 11}" fill="${col}"/>`);
  // Forearm / gaskin with tendon shadow on the back edge.
  parts.push(`<path d="${taper(b, c, fore ? 18 : 17, fore ? 11 : 10)}" fill="${col}"/>`);
  parts.push(`<path d="${taper(b, c, 4, 2)}" fill="${shadeCol}" opacity="0.35" transform="translate(${fore ? -4 : -3} 0)"/>`);
  // Knee (carpus) or hock, with the point of the hock behind.
  parts.push(`<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${fore ? 6.2 : 6}" fill="${col}"/>`);
  if (!fore) {
    const dc = dir(angOf(c, d));
    const p = { x: c.x - dc.y * 5, y: c.y + dc.x * 5 }; // point of hock, behind the joint
    parts.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="3.6" fill="${col}"/>`);
  }
  // Cannon, fetlock, pastern, hoof.
  parts.push(`<path d="${taper(c, d, 10, 8.5)}" fill="${col}"/>`);
  parts.push(`<circle cx="${f(d.x)}" cy="${f(d.y)}" r="5" fill="${col}"/>`);
  parts.push(`<path d="${taper(d, e, 8, 7)}" fill="${col}"/>`);
  parts.push(`<path d="${hoofPath(e, pastern, pose)}" fill="${leg.near ? '#2a211b' : '#1c1612'}"/>`);
  return parts.join('');
}

// ---------------------------------------------------------------- whole horse

const MARKED = new Set([1, 4]); // white socks on the near legs and a blaze
const frameS = (frame: number) => (((frame % GALLOP_FRAMES) + GALLOP_FRAMES) % GALLOP_FRAMES) / GALLOP_FRAMES;

/** Horse without rider. `coat` may be a neutral grey so the race can tint it per horse. */
export function horseBodySVG(frame: number, coat: string, mode: 'body' | 'marks' = 'body', key = 'h'): string {
  const s = frameS(frame);
  const { y: by, pitch } = bodyMotion(s);
  const light = shade(coat, 0.22), dark = shade(coat, -0.35), mane = shade(coat, -0.6);
  const body = `translate(0 ${f(by)}) rotate(${f(pitch)} ${BODY_PIVOT.x} ${BODY_PIVOT.y})`;
  const neckA = 6 * Math.sin(2 * Math.PI * (s - 0.35)); // head nods down as the forelegs take the weight
  const tailWave = Math.sin(2 * Math.PI * (s + 0.15));
  const far = LEGS.filter((l) => !l.near).map((l) => legSVG(l, s, coat, mode, false)).join('');
  const near = LEGS.filter((l) => l.near).map((l) => legSVG(l, s, coat, mode, true)).join('');
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">`;

  if (mode === 'marks') {
    const blaze = `<g transform="${body}"><g transform="rotate(${f(neckA)} 232 98)"><path d="M280 38 C290 48 298 58 304 66 L300 68 C292 58 284 48 278 40Z" fill="#f6f1e8"/></g></g>`;
    return `${open}${blaze}${near}</svg>`;
  }

  const tail = `<path d="M86 92 C66 ${f(96 + tailWave * 4)} 48 ${f(108 - tailWave * 8)} 30 ${f(126 + tailWave * 10)} C46 ${f(118 + tailWave * 6)} 62 112 80 104 Z" fill="${mane}"/>`
    + `<path d="M84 96 C66 ${f(104 + tailWave * 3)} 52 ${f(114 - tailWave * 6)} 40 ${f(128 + tailWave * 8)}" stroke="${shade(coat, -0.45)}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const torso = `<path d="M84 98 C80 82 96 74 118 76 C140 79 156 88 176 86 C196 84 206 76 218 80 C236 86 252 98 254 114 C256 128 246 140 230 143 C214 146 196 143 176 144 C150 146 128 146 112 140 C94 134 86 116 84 98 Z" fill="url(#${key}b)"/>`
    + `<path d="M112 140 C128 146 150 146 176 144 C196 143 214 146 230 143 C222 150 196 151 176 150 C148 152 126 150 112 140Z" fill="${dark}" opacity="0.5"/>`
    + `<ellipse cx="112" cy="104" rx="30" ry="28" fill="${light}" opacity="0.18"/>`
    + `<path d="M226 96 C238 104 244 116 240 132" stroke="${dark}" stroke-width="2.5" fill="none" opacity="0.35"/>`
    + `<path d="M150 118 C160 124 176 126 196 122" stroke="${dark}" stroke-width="1.5" fill="none" opacity="0.25"/>`;
  const neck = `<g transform="rotate(${f(neckA)} 232 98)">`
    + `<path d="M212 84 C220 66 236 50 256 38 L274 40 C282 50 280 62 270 70 C262 80 256 96 252 112 C244 104 228 92 212 84Z" fill="url(#${key}b)"/>`
    + `<path d="M258 34 C266 28 278 30 286 38 C294 48 304 58 310 66 C314 72 310 80 302 80 C292 80 282 74 272 70 C262 66 254 56 254 46 C254 40 255 37 258 34Z" fill="${coat}"/>`
    + `<path d="M296 62 C304 66 310 70 310 74" stroke="${dark}" stroke-width="2" fill="none"/>`
    + `<ellipse cx="303" cy="72" rx="2.2" ry="1.6" fill="#1a120c"/>`
    + `<circle cx="276" cy="44" r="3" fill="#1a120c"/><circle cx="277" cy="43" r="0.9" fill="#fff"/>`
    + `<path d="M262 32 L262 16 L270 30Z" fill="${coat}"/><path d="M264 30 L264 20 L268 29Z" fill="${dark}"/>`
    + `<path d="M214 82 C222 62 238 46 258 34 L262 40 C246 52 236 64 230 82 C226 88 220 88 214 82Z" fill="${mane}"/>`
    + `<path d="M222 76 l-8 6 M232 62 l-9 4 M242 50 l-9 3 M252 42 l-8 1" stroke="${mane}" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M266 36 C272 46 284 60 298 66 M270 68 C276 60 284 52 290 46" stroke="#3a2416" stroke-width="2.2" fill="none"/>`
    + `</g>`;

  return open
    + `<defs><linearGradient id="${key}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${coat}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`
    + `<ellipse cx="170" cy="${GROUND + 5}" rx="${f(78 - by * 2)}" ry="7" fill="#000" opacity="0.22"/>`
    + far
    + `<g transform="${body}">${tail}${torso}${neck}</g>`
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
  const body = strip(horseBodySVG(frame, h.coat, 'body', `c${h.n}`));
  const marks = hasMarkings(h) ? strip(horseBodySVG(frame, h.coat, 'marks')) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">`
    + body + marks
    + `<g transform="translate(0 ${f(by)}) rotate(${f(pitch)} ${BODY_PIVOT.x} ${BODY_PIVOT.y})">${saddleMarkup(h, opts.number)}<g transform="translate(0 ${f(jockeyOffset(s))})">${jockeyMarkup(h)}</g></g>`
    + `</svg>`;
}
