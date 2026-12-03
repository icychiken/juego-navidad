import type { Horse } from '../config/horses';
import { HEADS } from '../components/heads';

/**
 * Side view of a galloping racehorse, drawn as SVG so it can be turned into textures.
 * The legs follow the footfalls of a transverse gallop (as in Muybridge's 1878 photographs,
 * public domain): far hind, near hind, far fore, near fore, then a gathered suspension.
 * Each hoof follows a path relative to the ground and a two-bone IK places knee and hock.
 */
export const GALLOP_FRAMES = 10;
export const ART_W = 320;
export const ART_H = 240;
const GROUND = 214;

type P = { x: number; y: number };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const bez = (p0: P, p1: P, p2: P, p3: P, t: number): P => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};
const f = (n: number) => n.toFixed(1);

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

interface LegDef { kind: 'fore' | 'hind'; land: number; near: boolean }
// Stride fraction at which each hoof lands; stance lasts STANCE of the stride.
const LEGS: LegDef[] = [
  { kind: 'hind', land: 0.0, near: false },
  { kind: 'hind', land: 0.11, near: true },
  { kind: 'fore', land: 0.3, near: false },
  { kind: 'fore', land: 0.41, near: true },
];
const STANCE = 0.27;
const GEO = {
  fore: { pivot: { x: 226, y: 126 }, l1: 46, l2: 46, front: 34, back: -26, bend: 1 },
  hind: { pivot: { x: 104, y: 118 }, l1: 50, l2: 50, front: 32, back: -34, bend: -1 },
};

/** Body bob (px, negative = up) and pitch (deg, negative = nose up) over the stride. */
function bodyMotion(s: number) {
  const y = -7 * Math.cos(2 * Math.PI * (s - 0.86)) + 1;
  const pitch = 3.2 * Math.sin(2 * Math.PI * (s - 0.08));
  return { y, pitch };
}

function bodyPoint(p: P, s: number): P {
  const { y, pitch } = bodyMotion(s);
  const a = (pitch * Math.PI) / 180;
  const cx = 165, cy = 110;
  const dx = p.x - cx, dy = p.y - cy;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) + y };
}

function hoofTarget(leg: LegDef, s: number, pivot: P): P {
  const g = GEO[leg.kind];
  let u = (s - leg.land + 1) % 1; // 0 = touchdown
  const front = pivot.x + g.front, back = pivot.x + g.back;
  if (u < STANCE) return { x: lerp(front, back, u / STANCE), y: GROUND };
  u = (u - STANCE) / (1 - STANCE);
  const p0 = { x: back, y: GROUND };
  const p3 = { x: front, y: GROUND };
  // Forelegs fold high under the chest then reach out; hind legs swing low under the belly.
  const p1 = leg.kind === 'fore' ? { x: back + 6, y: GROUND - 78 } : { x: back + 4, y: GROUND - 50 };
  const p2 = leg.kind === 'fore' ? { x: front + 34, y: GROUND - 46 } : { x: front - 4, y: GROUND - 44 };
  return bez(p0, p1, p2, p3, u);
}

function ik(a: P, target: P, l1: number, l2: number, bend: number): { knee: P; foot: P } {
  let dx = target.x - a.x, dy = target.y - a.y;
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.5;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const foot = { x: a.x + dx, y: a.y + dy };
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const ang = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, cosA)));
  return { knee: { x: a.x + Math.cos(ang) * l1, y: a.y + Math.sin(ang) * l1 }, foot };
}

/** A tapered limb segment as a polygon. */
function limb(a: P, b: P, wa: number, wb: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
  const c = Math.cos(ang), s = Math.sin(ang);
  return `M${f(a.x + c * wa / 2)} ${f(a.y + s * wa / 2)} L${f(b.x + c * wb / 2)} ${f(b.y + s * wb / 2)} L${f(b.x - c * wb / 2)} ${f(b.y - s * wb / 2)} L${f(a.x - c * wa / 2)} ${f(a.y - s * wa / 2)}Z`;
}

function legSVG(leg: LegDef, s: number, coat: string, sock: boolean) {
  const g = GEO[leg.kind];
  const pivot = bodyPoint(g.pivot, s);
  const { knee, foot } = ik(pivot, hoofTarget(leg, s, pivot), g.l1, g.l2, g.bend);
  const col = leg.near ? coat : shade(coat, -0.32);
  const dark = shade(coat, -0.55);
  const top = leg.kind === 'fore' ? 17 : 20;
  // Pastern: short segment angled forward; hoof is a small wedge at its end.
  const la = Math.atan2(foot.y - knee.y, foot.x - knee.x);
  const pa = la - 0.5;
  const fet = foot;
  const toe = { x: fet.x + Math.cos(pa) * 11, y: fet.y + Math.sin(pa) * 11 };
  const sockCol = leg.near ? '#f3eee4' : '#c9c3b8';
  const hoofA = Math.atan2(toe.y - fet.y, toe.x - fet.x);
  const hx = Math.cos(hoofA), hy = Math.sin(hoofA);
  const hoof = `M${f(toe.x - hy * 5)} ${f(toe.y + hx * 5)} L${f(toe.x + hx * 5 - hy * 5)} ${f(toe.y + hy * 5 + hx * 5)} L${f(toe.x + hx * 6 + hy * 6)} ${f(toe.y + hy * 6 - hx * 6)} L${f(toe.x + hy * 5)} ${f(toe.y - hx * 5)}Z`;
  return [
    `<path d="${limb(pivot, knee, top, 10)}" fill="${col}"/>`,
    `<circle cx="${f(knee.x)}" cy="${f(knee.y)}" r="5.2" fill="${col}"/>`,
    `<path d="${limb(knee, fet, 9, 7)}" fill="${sock ? sockCol : col}"/>`,
    `<circle cx="${f(fet.x)}" cy="${f(fet.y)}" r="4.4" fill="${sock ? sockCol : col}"/>`,
    `<path d="${limb(fet, toe, 7.5, 7)}" fill="${sock ? sockCol : col}"/>`,
    `<path d="${hoof}" fill="${leg.near ? '#2a211b' : '#1c1612'}"/>`,
    leg.near ? '' : `<path d="${limb(pivot, knee, top, 10)}" fill="${dark}" opacity="0.15"/>`,
  ].join('');
}

function headSVG(h: Horse, x: number, y: number, size: number) {
  const k = size / 24;
  return `<g transform="translate(${f(x - 12 * k)} ${f(y - 12 * k)}) scale(${f(k)})">${HEADS[h.head]}</g>`;
}

const SOCKS: Record<number, boolean[]> = { 1: [false, true, false, true], 4: [true, true, true, true], 5: [false, false, false, true] };

/**
 * SVG of horse `h` at gallop frame `frame` (0..GALLOP_FRAMES-1), facing right, 320×240.
 * Includes saddle cloth with `number` and the jockey with the character head.
 */
export function horseSVG(h: Horse, frame: number, opts: { number?: number } = {}): string {
  const s = (((frame % GALLOP_FRAMES) + GALLOP_FRAMES) % GALLOP_FRAMES) / GALLOP_FRAMES;
  const { y: by, pitch } = bodyMotion(s);
  const coat = h.coat;
  const light = shade(coat, 0.22), dark = shade(coat, -0.35), mane = shade(coat, -0.6);
  const socks = SOCKS[h.n] ?? [false, false, false, false];
  const id = `c${h.n}`;
  const body = `translate(0 ${f(by)}) rotate(${f(pitch)} 165 110)`;
  const neckA = -6 * Math.sin(2 * Math.PI * (s - 0.35)); // head nods down as the forelegs land
  const tailWave = Math.sin(2 * Math.PI * s);
  // Jockey stays steadier than the horse: cancel part of the bob.
  const jy = -by * 0.55 + 1.5 * Math.sin(2 * Math.PI * (s - 0.2));

  const far = LEGS.filter((l) => !l.near).map((l) => legSVG(l, s, coat, socks[LEGS.indexOf(l)])).join('');
  const near = LEGS.filter((l) => l.near).map((l) => legSVG(l, s, coat, socks[LEGS.indexOf(l)])).join('');

  const tail = `<path d="M86 92 C${f(66)} ${f(96 + tailWave * 4)} ${f(48)} ${f(108 - tailWave * 8)} ${f(30)} ${f(126 + tailWave * 10)} C${f(46)} ${f(118 + tailWave * 6)} ${f(62)} ${f(112)} ${f(80)} 104 Z" fill="${mane}"/>`
    + `<path d="M84 96 C66 ${f(104 + tailWave * 3)} 52 ${f(114 - tailWave * 6)} 40 ${f(128 + tailWave * 8)}" stroke="${shade(coat, -0.45)}" stroke-width="3" fill="none" stroke-linecap="round"/>`;

  const torso = `<path d="M84 98 C80 82 96 74 118 76 C140 79 156 88 176 86 C196 84 206 76 218 80 C236 86 252 98 254 114 C256 128 246 140 230 143 C214 146 196 143 176 144 C150 146 128 146 112 140 C94 134 86 116 84 98 Z" fill="url(#${id}b)"/>`
    + `<path d="M112 140 C128 146 150 146 176 144 C196 143 214 146 230 143 C222 150 196 151 176 150 C148 152 126 150 112 140Z" fill="${dark}" opacity="0.5"/>`
    + `<ellipse cx="112" cy="104" rx="30" ry="28" fill="${light}" opacity="0.18"/>`
    + `<path d="M226 96 C238 104 244 116 240 132" stroke="${dark}" stroke-width="2.5" fill="none" opacity="0.35"/>`;

  const neck = `<g transform="rotate(${f(neckA)} 232 98)">`
    + `<path d="M212 84 C220 66 236 50 256 38 L274 40 C282 50 280 62 270 70 C262 80 256 96 252 112 C244 104 228 92 212 84Z" fill="url(#${id}b)"/>`
    // head
    + `<path d="M258 34 C266 28 278 30 286 38 C294 48 304 58 310 66 C314 72 310 80 302 80 C292 80 282 74 272 70 C262 66 254 56 254 46 C254 40 255 37 258 34Z" fill="${coat}"/>`
    + `<path d="M296 62 C304 66 310 70 310 74" stroke="${dark}" stroke-width="2" fill="none"/>`
    + `<ellipse cx="303" cy="72" rx="2.2" ry="1.6" fill="#1a120c"/>`
    + `<circle cx="276" cy="44" r="3" fill="#1a120c"/><circle cx="277" cy="43" r="0.9" fill="#fff"/>`
    + `<path d="M262 32 L262 16 L270 30Z" fill="${coat}"/><path d="M264 30 L264 20 L268 29Z" fill="${dark}"/>`
    // blaze for light-coated horses
    + (h.n === 1 || h.n === 4 ? `<path d="M280 38 C290 48 298 58 304 66 L300 68 C292 58 284 48 278 40Z" fill="#f3eee4"/>` : '')
    // mane
    + `<path d="M214 82 C222 62 238 46 258 34 L262 40 C246 52 236 64 230 82 C226 88 220 88 214 82Z" fill="${mane}"/>`
    + `<path d="M222 76 l-8 6 M232 62 l-9 4 M242 50 l-9 3 M252 42 l-8 1" stroke="${mane}" stroke-width="3" stroke-linecap="round"/>`
    // bridle
    + `<path d="M266 36 C272 46 284 60 298 66 M270 68 C276 60 284 52 290 46" stroke="#3a2416" stroke-width="2.2" fill="none"/>`
    + `</g>`;

  const saddle = `<path d="M146 84 C160 90 178 90 196 84 L200 116 C180 122 160 122 142 116Z" fill="${h.silk}"/>`
    + `<path d="M146 84 C160 90 178 90 196 84" stroke="#fff" stroke-width="2.5" fill="none" opacity="0.7"/>`
    + (opts.number !== undefined ? `<text x="171" y="110" text-anchor="middle" font-size="20" font-weight="800" font-family="Atkinson Hyperlegible, Arial, sans-serif" fill="#fff">${opts.number}</text>` : '')
    + `<path d="M156 82 C168 78 184 78 194 82 L192 88 C180 86 168 86 158 88Z" fill="#3a2416"/>`
    + `<path d="M178 88 L174 144" stroke="#3a2416" stroke-width="4"/>`;

  // Jockey crouched forward in racing position.
  const jockey = `<g transform="translate(0 ${f(jy)})">`
    + `<path d="M176 92 L188 118" stroke="#3a2416" stroke-width="1.6"/>`
    + `<path d="M166 78 C176 80 186 86 196 92 L194 100 C182 96 172 92 162 88Z" fill="#f3eee4"/>` // thigh
    + `<path d="M194 92 L186 112 L192 114 L202 94Z" fill="#f3eee4"/>` // shin
    + `<path d="M184 110 L196 112 L198 120 L182 118Z" fill="#1d1d22"/>` // boot
    + `<path d="M160 74 C172 60 196 54 214 58 C220 62 220 70 214 74 C198 74 180 80 166 86 C160 84 158 78 160 74Z" fill="${h.silk}"/>` // torso
    + `<path d="M170 66 C184 60 200 58 212 60" stroke="#fff" stroke-width="3" fill="none" opacity="0.55"/>`
    + `<path d="M206 64 C218 70 228 76 238 80" stroke="${h.silk}" stroke-width="8" stroke-linecap="round" fill="none"/>` // arm
    + `<circle cx="240" cy="81" r="4.5" fill="#f1c27d"/>`
    + `<path d="M240 82 C252 76 262 70 272 66" stroke="#3a2416" stroke-width="1.6" fill="none"/>` // reins
    + headSVG(h, 218, 44, 50)
    + `</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_W} ${ART_H}" width="${ART_W}" height="${ART_H}">`
    + `<defs><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${coat}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`
    + `<ellipse cx="170" cy="${GROUND + 6}" rx="${f(78 - by * 2)}" ry="7" fill="#000" opacity="0.22"/>`
    + far
    + `<g transform="${body}">${tail}${torso}${neck}${saddle}${jockey}</g>`
    + near
    + `</svg>`;
}
