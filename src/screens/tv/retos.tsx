import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Ronda 2: a 10-second looping drawing of how each challenge is done, shown on the TV until the
 * host starts the 60 s. Every frame is a pure function of the loop time t (0..10 s), so it can also
 * be captured to video for Familion's promos without changes.
 *
 * Craft rules (docs: "Animación y ritmo del juego"): one cartoon elf (no real faces), filled shapes
 * with a dark outline that reads from the sofa, side views, grounded with shadows, anticipation and
 * follow-through, three short captions that stay up long enough to read, ~1.5 s hold on the goal.
 * With reduced motion it shows three key poses, one after another, without movement.
 */

const LOOP = 10;
const C = {
  snow: '#fbf6ec', gold: '#f2c14e', goldDark: '#c99a2a', cran: '#c8323b', cranDark: '#8e1f27', fir: '#0e3a2c',
  green: '#1f7a4d', greenDark: '#155a38', ink: '#0b241b', skin: '#f4caa1', skinDark: '#d8a77d',
  wall: '#17503d', wallDark: '#123f30', floor: '#9b6c40', floorDark: '#7d5530', wood: '#a8743f', woodDark: '#7a5129',
};
const OL = C.ink; // outline
const OW = 5; // outline width

export type RetoKind = 'vasos' | 'papel' | 'caja';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const backOut = (k: number) => { const c = 1.7; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
const hash = (i: number, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Loop time; with reduced motion it steps through three key poses instead of moving. */
function useLoopTime(reduce: boolean | null, keys: number[]) {
  const [t, setT] = useState(reduce ? keys[0] : 0);
  useEffect(() => {
    if (reduce) {
      let i = 0; setT(keys[0]);
      const id = setInterval(() => { i = (i + 1) % keys.length; setT(keys[i]); }, 3300);
      return () => clearInterval(id);
    }
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => { setT(((now - t0) / 1000) % LOOP); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduce, keys]);
  return t;
}

interface Step { from: number; text: string }
// Three short steps (three or four words each, readable from the sofa) and the goal, held ~1.5 s.
const STEPS: Record<RetoKind, Step[]> = {
  vasos: [
    { from: 0, text: 'Mete el globo y sopla' },
    { from: 2.5, text: 'Lleva el vaso, sin tocarlo' },
    { from: 4.0, text: 'Deshincha y repite' },
    { from: 8.4, text: '¡Pirámide de 3 + 2!' },
  ],
  papel: [
    { from: 0, text: 'Sentado y en calcetines' },
    { from: 2.0, text: 'Tira con los dedos de los pies' },
    { from: 6.5, text: 'Todo debajo de la silla' },
    { from: 8.4, text: '¡Conseguido!' },
  ],
  caja: [
    { from: 0, text: 'Manos en la cabeza' },
    { from: 2.0, text: 'Mueve la cadera' },
    { from: 5.2, text: 'Dobla rodillas y salta' },
    { from: 8.4, text: '¡Caja vacía!' },
  ],
};
const KEYS: Record<RetoKind, number[]> = { vasos: [1.9, 3.2, 9.2], papel: [0.8, 3.6, 9.2], caja: [0.8, 3.6, 9.2] };

export function RetoAnim({ kind }: { kind: RetoKind }) {
  const reduce = useReducedMotion();
  const t = useLoopTime(reduce, KEYS[kind]);
  const steps = STEPS[kind];
  const si = steps.reduce((acc, s, i) => (t >= s.from ? i : acc), 0);
  const fade = reduce ? 1 : clamp(Math.min(t / 0.25, (LOOP - t) / 0.35)); // soft loop seam
  const last = si === steps.length - 1;
  return (
    <div className="center" style={{ gap: '1.6vh', width: '100%' }}>
      <svg viewBox="0 0 960 500" style={{ height: 'min(46vh, 30vw)', width: 'auto', aspectRatio: '960 / 500', borderRadius: 24, overflow: 'hidden', boxShadow: '0 0 0 4px rgba(242,193,78,0.35)' }}
        role="img" aria-label="Cómo se hace el reto">
        <Room />
        <g opacity={fade}>
          {kind === 'vasos' && <Vasos t={t} />}
          {kind === 'papel' && <Papel t={t} />}
          {kind === 'caja' && <Caja t={t} />}
        </g>
      </svg>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7em', fontSize: '2.1em', fontWeight: 800, minHeight: '1.6em' }}>
        <span style={{ background: last ? 'var(--gold)' : 'var(--cranberry)', color: last ? 'var(--fir)' : 'var(--snow)', borderRadius: 99, minWidth: '2.4em', height: '1.7em', padding: '0 0.4em', display: 'grid', placeItems: 'center', fontSize: '0.6em' }}>
          {last ? '✓' : `${si + 1}/${steps.length - 1}`}
        </span>
        <span key={si}>{steps[si].text}</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- shared drawing */

const FLOOR = 440;

/** The living room: wall with a garland, skirting board and a wooden floor. */
function Room() {
  return (
    <g>
      <defs>
        <linearGradient id="r-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.wall} /><stop offset="1" stopColor={C.wallDark} /></linearGradient>
        <pattern id="r-wrap" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="28" height="28" fill={C.cran} /><rect width="9" height="28" fill={C.gold} /><circle cx="19" cy="8" r="2.5" fill={C.snow} />
        </pattern>
        <pattern id="r-box" width="22" height="22" patternUnits="userSpaceOnUse">
          <rect width="22" height="22" fill={C.snow} /><rect width="22" height="6" fill="#e9dcc2" />
        </pattern>
      </defs>
      <rect width={960} height={FLOOR} fill="url(#r-wall)" />
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} cx={hash(i, 1) * 960} cy={20 + hash(i, 2) * (FLOOR - 60)} r={1.5 + hash(i, 3) * 2} fill="#ffffff" opacity={0.08} />
      ))}
      {/* garland */}
      <path d="M0 18 Q240 70 480 22 Q720 70 960 18" stroke={C.greenDark} strokeWidth={10} fill="none" />
      {[90, 210, 330, 480, 630, 750, 870].map((x, i) => (
        <circle key={x} cx={x} cy={i % 2 ? 46 : 40} r={9} fill={[C.gold, C.cran, C.snow][i % 3]} stroke={OL} strokeWidth={3} />
      ))}
      <rect y={FLOOR - 16} width={960} height={16} fill={C.wallDark} />
      <rect y={FLOOR - 16} width={960} height={4} fill="#2a6b54" />
      <rect y={FLOOR} width={960} height={500 - FLOOR} fill={C.floor} />
      {[0, 1].map((r) => Array.from({ length: 6 }, (_, i) => (
        <line key={`${r}${i}`} x1={i * 180 + (r ? 90 : 0)} y1={FLOOR + r * 30} x2={i * 180 + (r ? 90 : 0)} y2={FLOOR + 30 + r * 30} stroke={C.floorDark} strokeWidth={3} />
      )))}
      <line x1={0} y1={FLOOR + 30} x2={960} y2={FLOOR + 30} stroke={C.floorDark} strokeWidth={3} />
    </g>
  );
}

/** A limb or body part drawn as a thick rounded line with a dark outline. */
function Bone({ pts, w, c }: { pts: (readonly [number, number])[]; w: number; c: string }) {
  const p = pts.map((q) => q.join(',')).join(' ');
  return (
    <g>
      <polyline points={p} stroke={OL} strokeWidth={w + OW * 2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={p} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
function Shadow({ x, y, w, o = 0.28 }: { x: number; y: number; w: number; o?: number }) {
  return <ellipse cx={x} cy={y} rx={w / 2} ry={Math.max(3, w * 0.09)} fill="#000" opacity={o} />;
}
function Hand({ x, y, r = 13 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill={C.skin} stroke={OL} strokeWidth={OW - 1} />;
}
/** Two-bone IK: the joint between a and b, bending to `side` (1 or -1). */
function ik(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, side: number) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const a = Math.atan2(dy, dx);
  const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const b = Math.acos(cos) * side;
  return [ax + Math.cos(a - b) * l1, ay + Math.sin(a - b) * l1] as const;
}

/** The game's elf, head only (side view facing left): pointed ear, floppy hat with follow-through. */
function ElfHead({ x, y, r = 34, t, puff = 0, happy = 0, flop = 0 }: { x: number; y: number; r?: number; t: number; puff?: number; happy?: number; flop?: number }) {
  const sway = Math.sin(t * 3) * 0.08 + flop;
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* ear */}
      <path d={`M${r * 0.55} ${-r * 0.05} L${r * 1.25} ${-r * 0.55} L${r * 0.75} ${r * 0.35} Z`} fill={C.skin} stroke={OL} strokeWidth={OW - 1} strokeLinejoin="round" />
      <circle r={r} fill={C.skin} stroke={OL} strokeWidth={OW} />
      {/* hat: band, cone flopping backwards, pompom */}
      <g transform={`rotate(${sway * 57} ${r * 0.2} ${-r * 0.55})`}>
        <path d={`M${-r * 0.95} ${-r * 0.45} Q${-r * 0.1} ${-r * 2.1} ${r * 1.55} ${-r * 1.55} Q${r * 0.7} ${-r * 0.9} ${r * 0.95} ${-r * 0.45} Z`} fill={C.green} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
        <circle cx={r * 1.6} cy={-r * 1.55} r={r * 0.26} fill={C.gold} stroke={OL} strokeWidth={OW - 1} />
      </g>
      <rect x={-r * 1.02} y={-r * 0.62} width={r * 2.04} height={r * 0.34} rx={r * 0.17} fill={C.gold} stroke={OL} strokeWidth={OW - 1} />
      {/* face: eye, cheek, nose, mouth */}
      <circle cx={-r * 0.42} cy={r * 0.02} r={r * 0.11} fill={OL} />
      <circle cx={-r * 0.25} cy={r * 0.48} r={r * (0.2 + 0.18 * puff)} fill="#f2a39a" opacity={0.85} />
      <circle cx={-r * 0.92} cy={r * 0.22} r={r * 0.13} fill={C.skinDark} />
      {happy > 0
        ? <path d={`M${-r * 0.75} ${r * 0.5} Q${-r * 0.5} ${r * 0.85} ${-r * 0.22} ${r * 0.52}`} stroke={OL} strokeWidth={OW - 1} fill="#7a2230" strokeLinecap="round" />
        : <ellipse cx={-r * 0.72} cy={r * 0.58} rx={r * (puff ? 0.12 : 0.14)} ry={r * (puff ? 0.12 : 0.05)} fill={OL} />}
    </g>
  );
}
function Confetti({ t, at, x, y }: { t: number; at: number; x: number; y: number }) {
  const age = t - at;
  if (age < 0) return null;
  return (
    <g>
      {Array.from({ length: 28 }, (_, i) => {
        const a = -Math.PI / 2 + (hash(i, 7) - 0.5) * 2.4, v = 260 + hash(i, 8) * 220;
        const px = x + Math.cos(a) * v * age, py = y + Math.sin(a) * v * age + 420 * age * age;
        const rot = (hash(i, 9) - 0.5) * 900 * age;
        return <rect key={i} x={px - 6} y={py - 3} width={12} height={6} rx={2} fill={[C.gold, C.cran, C.snow, C.green][i % 4]} transform={`rotate(${rot} ${px} ${py})`} opacity={clamp(1.4 - age)} />;
      })}
    </g>
  );
}
function Check({ t, at, x, y }: { t: number; at: number; x: number; y: number }) {
  const k = prog(t, at, at + 0.4);
  if (k <= 0) return null;
  const s = backOut(k);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r={46} fill={C.gold} stroke={OL} strokeWidth={OW} />
      <path d="M-20 2 L-5 17 L22 -14" stroke={C.fir} strokeWidth={11} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
function Pill({ x, y, text, on = false }: { x: number; y: number; text: string; on?: boolean }) {
  const w = 30 + text.length * 17;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={0} y={-26} width={w} height={52} rx={26} fill={on ? C.gold : C.snow} stroke={OL} strokeWidth={OW - 1} />
      <text x={w / 2} y={11} textAnchor="middle" fontSize={30} fontWeight={800} fill={C.fir}>{text}</text>
    </g>
  );
}

/* ---------------------------------------------------------------- 1 · vasos con globo */

const TABLE = 318;
const CUP = { top: 76, bottom: 54, h: 94 };
function Cup({ x, y, wobble = 0 }: { x: number; y: number; wobble?: number }) {
  const tw = CUP.top / 2, bw = CUP.bottom / 2;
  return (
    <g transform={`rotate(${wobble} ${x} ${y - CUP.h})`}>
      <path d={`M${x - bw} ${y} L${x - tw} ${y - CUP.h} L${x + tw} ${y - CUP.h} L${x + bw} ${y} Z`} fill={C.cran} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
      <path d={`M${x - tw + 12} ${y - CUP.h + 14} L${x - bw + 9} ${y - 10}`} stroke="#ffffff" strokeWidth={6} opacity={0.35} strokeLinecap="round" />
      <ellipse cx={x} cy={y - CUP.h} rx={tw} ry={8} fill={C.cranDark} stroke={OL} strokeWidth={OW - 1} />
    </g>
  );
}
// row on the left, pyramid on the right: 3 below (rims touching), 2 on the rims above
const START = [110, 192, 274, 356, 438].map((x) => ({ x, y: TABLE }));
const PYR = [{ x: 612, y: TABLE }, { x: 688, y: TABLE }, { x: 764, y: TABLE }, { x: 650, y: TABLE - CUP.h }, { x: 726, y: TABLE - CUP.h }];
// the first cup slowly (each caption stays on ~1.5–2.5 s, long enough to read), then the rest fast
const CUP_T = [[0, 5], [5, 5.85], [5.85, 6.7], [6.7, 7.55], [7.55, 8.4]] as const;

function Vasos({ t }: { t: number }) {
  let active = -1, wob = 0, blowing = 0;
  let balloon = { x: 0, y: 0, r: 0, squash: 0 };
  const cups = START.map((s, k) => {
    const [a, b] = CUP_T[k];
    const p = prog(t, a, b);
    const target = PYR[k];
    // phases: 0–.22 balloon goes in, .22–.5 blow it up inside the cup, .5–.8 carry, .8–1 let the air out
    const carry = ease(prog(p, 0.5, 0.8));
    const lift = Math.sin(carry * Math.PI) * 120;
    const x = lerp(s.x, target.x, carry), y = lerp(s.y, target.y, carry) - lift;
    if (t >= a && t < b) {
      active = k;
      const inP = ease(prog(p, 0, 0.22)), blow = easeOut(prog(p, 0.22, 0.5)), out = ease(prog(p, 0.8, 1));
      const r = lerp(11, 42, blow) * (1 - out * 0.72);
      const inside = y - CUP.h * 0.92;
      balloon = {
        x, r,
        y: out > 0 ? lerp(inside, inside - 150, out) : lerp(inside - 150, inside, inP),
        squash: p > 0.22 && p < 0.5 ? Math.sin(t * 18) * 0.06 : 0,
      };
      blowing = p > 0.22 && p < 0.5 ? 1 : 0;
      wob = carry > 0 && carry < 1 ? Math.sin(t * 14) * 6 * Math.sin(carry * Math.PI) : 0;
    }
    return { x, y };
  });
  const done = t >= 8.4;
  const placed = CUP_T.filter(([, e]) => t >= e).length;
  // the elf stands behind the table and leans towards the cup to blow
  const ex = active >= 0 ? clamp(balloon.x + (blowing ? 70 : 120), 200, 860) : done ? 890 : 520;
  const headY = blowing ? balloon.y - balloon.r - 70 : 120;
  const hand = active >= 0 ? { x: balloon.x + 2, y: balloon.y - balloon.r * 1.12 - 18 } : done ? { x: ex + 6, y: 56 } : { x: ex - 50, y: TABLE - 14 };
  const mouth = { x: ex - 30, y: headY + 20 };
  const bx = balloon.x, by = balloon.y, br = balloon.r;
  const neckTop = blowing ? mouth : { x: hand.x, y: hand.y };
  const drawBalloon = (clip?: string) => (
    <g clipPath={clip}>
      <ellipse cx={bx} cy={by} rx={br * (1 + balloon.squash)} ry={br * 1.12 * (1 - balloon.squash)} fill={C.gold} stroke={OL} strokeWidth={OW} />
      <ellipse cx={bx - br * 0.38} cy={by - br * 0.45} rx={br * 0.18} ry={br * 0.28} fill="#ffffff" opacity={0.6} />
    </g>
  );
  return (
    <g>
      {/* the elf: body behind the table */}
      <path d={`M${ex - 50} ${TABLE} L${ex - 42} ${headY + 40} Q${ex} ${headY + 20} ${ex + 44} ${headY + 40} L${ex + 52} ${TABLE} Z`} fill={C.cran} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
      <line x1={ex - 46} y1={TABLE - 40} x2={ex + 48} y2={TABLE - 40} stroke={C.greenDark} strokeWidth={14} />
      <ElfHead x={ex} y={headY} t={t} puff={blowing} happy={done ? 1 : 0} flop={blowing ? 0.15 : 0} />
      {/* table with a cloth */}
      <rect x={30} y={TABLE} width={900} height={20} rx={6} fill={C.snow} stroke={OL} strokeWidth={OW} />
      <path d={`M40 ${TABLE + 20} L920 ${TABLE + 20} L920 ${TABLE + 46} Q480 ${TABLE + 58} 40 ${TABLE + 46} Z`} fill={C.snow} stroke={OL} strokeWidth={OW} />
      <rect x={70} y={TABLE + 50} width={22} height={FLOOR - TABLE - 50} fill={C.woodDark} stroke={OL} strokeWidth={OW - 1} />
      <rect x={868} y={TABLE + 50} width={22} height={FLOOR - TABLE - 50} fill={C.woodDark} stroke={OL} strokeWidth={OW - 1} />
      {/* cups (with their shadows), the active one wraps the balloon */}
      {cups.map((c, k) => (k === active ? null : <g key={k}><Shadow x={c.x} y={TABLE + 2} w={60} o={c.y < TABLE - 2 && k < 3 ? 0.1 : 0.22} /><Cup x={c.x} y={c.y} /></g>))}
      {active >= 0 && (
        <g>
          <Shadow x={cups[active].x} y={TABLE + 2} w={60} o={0.22 * (1 - clamp((TABLE - cups[active].y) / 150))} />
          {drawBalloon()}
          <path d={`M${bx} ${by - br * 1.12} Q${(bx + neckTop.x) / 2 + 10} ${(by + neckTop.y) / 2} ${neckTop.x} ${neckTop.y}`} stroke={C.goldDark} strokeWidth={7} fill="none" strokeLinecap="round" />
          <Cup x={cups[active].x} y={cups[active].y} wobble={wob} />
          {/* the part of the balloon that bulges over the rim */}
          <clipPath id="rim"><rect x={0} y={0} width={960} height={cups[active].y - CUP.h + 2} /></clipPath>
          {drawBalloon('url(#rim)')}
        </g>
      )}
      {/* arm to the hand that pinches the balloon's neck */}
      <Bone pts={[[ex - 24, headY + 62], ik(ex - 24, headY + 62, hand.x + 8, hand.y, 100, 100, 1), [hand.x + 8, hand.y]]} w={22} c={C.cran} />
      <Hand x={hand.x + 8} y={hand.y} />
      {blowing > 0 && [0, 1, 2].map((i) => {
        const k = (t * 2.4 + i / 3) % 1;
        return <path key={i} d={`M${mouth.x - 26 - k * 22} ${mouth.y - 18 + i * 16} q -16 -6 -28 0`} stroke={C.snow} strokeWidth={5} fill="none" opacity={1 - k} strokeLinecap="round" />;
      })}
      <Pill x={24} y={468} text={`Vasos ${placed}/5`} on={done} />
      {t > 5 && t < 8.4 && <Pill x={806} y={468} text="⏩ ×3" />}
      <Confetti t={t} at={8.45} x={688} y={160} />
      <Check t={t} at={8.5} x={470} y={150} />
    </g>
  );
}

/* ---------------------------------------------------------------- 2 · pies de elfo */

const SEAT_Y = 292, HIP = { x: 606, y: 282 }, THIGH = 116, SHIN = 132, REST_X = 512;
const PAPER0 = 60;
const PULLS = 5, P0 = 2.0, PD = 0.9, P1 = P0 + PULLS * PD;

function Sock({ x, y, curl, near }: { x: number; y: number; curl: number; near: boolean }) {
  const fill = near ? C.green : C.greenDark;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M12 -30 L16 6 L${-44 + curl * 8} 8 Q${-60 + curl * 6} ${6 + curl * 6} ${-50 + curl * 4} ${-10 + curl * 8} Q-20 -16 -4 -22 Z`}
        fill={fill} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
      <path d="M-2 -22 L4 6" stroke={C.snow} strokeWidth={7} />
      <path d="M-18 -18 L-14 7" stroke={C.snow} strokeWidth={7} />
      <path d={`M${-44 + curl * 8} 8 Q${-60 + curl * 6} ${6 + curl * 6} ${-50 + curl * 4} ${-10 + curl * 8}`} stroke={C.snow} strokeWidth={6} fill="none" />
    </g>
  );
}

function Papel({ t }: { t: number }) {
  const pullK = (i: number) => ease(prog(t, P0 + (i + 0.45) * PD, P0 + (i + 1) * PD));
  let pulled = 0;
  for (let i = 0; i < PULLS; i++) pulled += pullK(i);
  const push = ease(prog(t, P1 + 0.05, P1 + 1.1));
  // crumpled pile in front of (then under) the chair, growing as paper is pulled in
  const pileW = 44 + pulled * 22, pileH = 10 + pulled * 11;
  const pileRight = lerp(REST_X + 46, 690, push);
  const edge = lerp(PAPER0 + pulled * 74, pileRight - pileW, push);
  const pulling = t >= P0 && t < P1;
  // the active foot reaches forward, curls its toes on the paper and drags it back
  const foot = (leg: 0 | 1) => {
    let x = REST_X + (leg ? 12 : 0), curl = 0, lift = 0;
    if (pulling) {
      const i = Math.floor((t - P0) / PD), ph = (t - P0) / PD - i;
      if (i % 2 === leg) {
        const reach = ease(prog(ph, 0, 0.35)), back = ease(prog(ph, 0.45, 1));
        x = lerp(lerp(REST_X, REST_X - 125, reach), REST_X, back) + (leg ? 12 : 0);
        lift = Math.sin(prog(ph, 0, 0.35) * Math.PI) * 20;
        curl = prog(ph, 0.33, 0.45) * (1 - prog(ph, 0.9, 1));
      }
    }
    if (t >= P1 && t < P1 + 1.2) x = lerp(REST_X, REST_X + 60, Math.sin(prog(t, P1, P1 + 1.2) * Math.PI)) + (leg ? 12 : 0);
    return { x, y: FLOOR - 12 - lift, curl };
  };
  // leaning back a little on each pull
  const lean = pulling ? Math.max(0, Math.sin(((t - P0) / PD) * Math.PI * 2 - 1.2)) * 6 : 0;
  const done = t >= 8.4;
  const arm = done ? backOut(prog(t, 8.4, 8.8)) : 0;
  const bounce = done ? Math.abs(Math.sin((t - 8.4) * 7)) * 8 * (1 - prog(t, 8.8, 9.8)) : 0;
  const legs = ([1, 0] as const).map((leg) => {
    const f = foot(leg);
    const hip = { x: HIP.x + (leg ? 8 : 0), y: HIP.y - bounce };
    const knee = ik(hip.x, hip.y, f.x + 6, f.y - 22, THIGH, SHIN, -1);
    return { leg, f, hip, knee };
  });
  const bumps = 4;
  let pile = `M${pileRight - pileW} ${FLOOR}`;
  for (let i = 0; i < bumps; i++) {
    const x0 = pileRight - pileW + (pileW * i) / bumps, x1 = x0 + pileW / bumps;
    const h = pileH * (0.7 + 0.3 * Math.sin(i * 2.1 + 1)) * (i === 0 || i === bumps - 1 ? 0.75 : 1);
    pile += ` Q${(x0 + x1) / 2} ${FLOOR - h * 2} ${x1} ${FLOOR - (i === bumps - 1 ? 0 : h * 0.55)}`;
  }
  pile += ' Z';
  const shoulder = { x: HIP.x + 18 + lean, y: 170 - bounce };
  const handAt = { x: lerp(HIP.x - 18, HIP.x - 44, arm), y: lerp(SEAT_Y - 2, 52, arm) };
  return (
    <g>
      {/* paper: flat part + crumpled pile */}
      {edge < pileRight - pileW && <rect x={edge} y={FLOOR - 9} width={pileRight - pileW - edge} height={9} fill="url(#r-wrap)" stroke={OL} strokeWidth={3} />}
      <path d={pile} fill="url(#r-wrap)" stroke={OL} strokeWidth={OW - 1} strokeLinejoin="round" />
      {pulled > 0.4 && <path d={`M${pileRight - pileW * 0.7} ${FLOOR - pileH * 0.5} l${pileW * 0.15} ${-pileH * 0.6} M${pileRight - pileW * 0.35} ${FLOOR - pileH * 0.3} l${pileW * 0.1} ${-pileH * 0.8}`} stroke={OL} strokeWidth={3} strokeLinecap="round" opacity={0.6} />}
      {/* chair */}
      <Shadow x={640} y={FLOOR + 4} w={190} />
      <rect x={566} y={SEAT_Y + 14} width={14} height={FLOOR - SEAT_Y - 14} fill={C.woodDark} stroke={OL} strokeWidth={OW - 1} />
      <rect x={696} y={SEAT_Y + 14} width={14} height={FLOOR - SEAT_Y - 14} fill={C.woodDark} stroke={OL} strokeWidth={OW - 1} />
      <rect x={700} y={118} width={16} height={SEAT_Y - 110} rx={7} fill={C.wood} stroke={OL} strokeWidth={OW - 1} />
      <rect x={556} y={SEAT_Y} width={164} height={18} rx={7} fill={C.wood} stroke={OL} strokeWidth={OW} />
      {/* legs (far one darker) with striped socks */}
      {legs.map(({ leg, f, hip, knee }) => (
        <g key={leg}>
          <Bone pts={[[hip.x, hip.y], knee, [f.x + 6, f.y - 22]]} w={30} c={leg ? C.greenDark : C.green} />
          <Sock x={f.x} y={f.y} curl={f.curl} near={!leg} />
        </g>
      ))}
      {/* body leaning back, belt, head */}
      <path d={`M${HIP.x - 24} ${HIP.y + 12 - bounce} L${HIP.x + 40} ${HIP.y + 12 - bounce} L${shoulder.x + 26} ${shoulder.y - 8} Q${shoulder.x} ${shoulder.y - 26} ${shoulder.x - 26} ${shoulder.y - 2} Z`}
        fill={C.cran} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
      <line x1={HIP.x - 20} y1={HIP.y - 6 - bounce} x2={HIP.x + 38} y2={HIP.y - 6 - bounce} stroke={C.greenDark} strokeWidth={12} />
      <ElfHead x={shoulder.x + 2} y={shoulder.y - 52} t={t} happy={done ? 1 : 0} flop={lean * 0.02} />
      {/* arm holding the seat, raised at the end */}
      <Bone pts={[[shoulder.x - 4, shoulder.y + 10], ik(shoulder.x - 4, shoulder.y + 10, handAt.x, handAt.y, 70, 72, done ? -1 : 1), [handAt.x, handAt.y]]} w={20} c={C.cran} />
      <Hand x={handAt.x} y={handAt.y} />
      {/* direction cue while pulling */}
      {pulling && (
        <g opacity={0.9}>
          <path d={`M${edge + 40} ${FLOOR - 70} Q${(edge + REST_X) / 2} ${FLOOR - 110} ${REST_X - 40} ${FLOOR - 70}`} stroke={C.gold} strokeWidth={9} fill="none" strokeLinecap="round" strokeDasharray="2 18" />
          <path d={`M${REST_X - 58} ${FLOOR - 86} L${REST_X - 36} ${FLOOR - 70} L${REST_X - 60} ${FLOOR - 56}`} stroke={C.gold} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      <Pill x={24} y={468} text={`Papel ${Math.round(clamp((pulled / PULLS) * 0.85 + push * 0.15) * 100)}%`} on={done} />
      <Confetti t={t} at={8.45} x={620} y={200} />
      <Check t={t} at={8.5} x={300} y={170} />
    </g>
  );
}

/* ---------------------------------------------------------------- 3 · sacude la caja */

function Caja({ t }: { t: number }) {
  const shaking = t >= 2.0 && t < 8.4;
  const jumpPhase = t >= 5.2 && t < 8.4;
  const sh = shaking ? Math.sin(t * 20) : 0;
  const jump = jumpPhase ? Math.abs(Math.sin(t * 6.5)) * 36 : 0;
  const bend = jumpPhase ? 1 : shaking ? 0.45 : 0;
  const x0 = 420;
  const hipX = x0 + sh * 18, hipY = 300 - jump + bend * 28;
  const footY = FLOOR - Math.max(0, jump - 6);
  // balls leave the box at these times; the box is empty at the end
  const OUT = [2.4, 2.9, 3.4, 4.0, 4.6, 5.3, 5.9, 6.5, 7.2, 8.1];
  const left = OUT.filter((s) => t < s).length;
  const boxX = hipX + 52, boxY = hipY - 24;
  const done = t >= 8.4;
  const happy = done ? 1 : 0;
  const legs = ([1, 0] as const).map((leg) => {
    const fx = x0 - 8 + (leg ? 28 : 0);
    const hip = { x: hipX + (leg ? 10 : 0), y: hipY + 20 };
    const knee = ik(hip.x, hip.y, fx, footY - 16, 94, 98, 1);
    return { leg, fx, hip, knee };
  });
  const tilt = -8 - bend * 10;
  return (
    <g>
      <Shadow x={x0 + 10} y={FLOOR + 4} w={150 - jump} />
      {/* legs with pointy elf shoes */}
      {legs.map(({ leg, fx, hip, knee }) => (
        <g key={leg}>
          <Bone pts={[[hip.x, hip.y], knee, [fx, footY - 16]]} w={30} c={leg ? C.greenDark : C.green} />
          <path d={`M${fx + 14} ${footY - 22} L${fx + 16} ${footY} L${fx - 44} ${footY} Q${fx - 58} ${footY - 12} ${fx - 46} ${footY - 18} Z`} fill={leg ? C.cranDark : C.cran} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
        </g>
      ))}
      {/* body leaning forward, both hands on the head */}
      <g transform={`rotate(${tilt} ${hipX} ${hipY})`}>
        <path d={`M${hipX - 38} ${hipY + 18} L${hipX - 34} ${hipY - 130} Q${hipX} ${hipY - 160} ${hipX + 36} ${hipY - 130} L${hipX + 40} ${hipY + 18} Z`} fill={C.cran} stroke={OL} strokeWidth={OW} strokeLinejoin="round" />
        <Bone pts={[[hipX + 16, hipY - 120], [hipX + 58, hipY - 178], [hipX + 8, hipY - 222]]} w={20} c={C.cranDark} />
        <ElfHead x={hipX} y={hipY - 190} t={t} happy={happy} flop={sh * 0.12} />
        <Bone pts={[[hipX - 14, hipY - 120], [hipX - 64, hipY - 182], [hipX - 10, hipY - 226]]} w={20} c={C.cran} />
        <Hand x={hipX - 8} y={hipY - 228} />
      </g>
      {/* ribbon belt with a bow, box on the lower back with the slot facing backwards */}
      <rect x={hipX - 42} y={hipY - 34} width={96} height={14} rx={5} fill={C.gold} stroke={OL} strokeWidth={OW - 1} />
      <path d={`M${hipX - 44} ${hipY - 27} l-22 -14 l0 28 Z M${hipX - 44} ${hipY - 27} l-18 22`} fill={C.gold} stroke={OL} strokeWidth={OW - 1} strokeLinejoin="round" />
      <g transform={`rotate(${sh * 12} ${boxX - 16} ${boxY})`}>
        <rect x={boxX - 18} y={boxY - 52} width={74} height={104} rx={8} fill="url(#r-box)" stroke={OL} strokeWidth={OW} />
        <rect x={boxX - 18} y={boxY - 52} width={74} height={18} rx={8} fill={C.cran} stroke={OL} strokeWidth={OW - 1} />
        <ellipse cx={boxX + 56} cy={boxY + 4} rx={9} ry={30} fill={OL} />
        {Array.from({ length: Math.min(3, left) }, (_, i) => (
          <circle key={i} cx={boxX + 50} cy={boxY - 12 + i * 16} r={9} fill="#ffffff" stroke={OL} strokeWidth={3} />
        ))}
      </g>
      {/* hip-shake swooshes */}
      {shaking && [0, 1].map((i) => (
        <path key={i} d={`M${boxX + 90 + i * 22} ${boxY - 40} q ${14 + sh * 10} 40 0 80`} stroke={C.snow} strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.25 + 0.35 * Math.abs(sh)} />
      ))}
      {/* balls flying out and bouncing on the floor */}
      {OUT.map((s, i) => {
        const age = t - s;
        if (age < 0) return null;
        const vx = 230 + (i % 3) * 60;
        const fly = Math.min(age, 1.3);
        const x = Math.min(boxX + 62 + vx * fly, 930 - (i % 5) * 26);
        let y = boxY - 130 * fly + 0.5 * 900 * fly * fly;
        let sq = 0;
        if (y >= FLOOR - 11) {
          const b = Math.max(0, 1 - (age - 0.6) * 1.2);
          y = FLOOR - 11 - Math.abs(Math.sin((age - 0.5) * 8)) * 34 * b;
          sq = y > FLOOR - 14 ? 0.25 * b : 0;
        }
        return <ellipse key={i} cx={x} cy={Math.min(y, FLOOR - 11) + sq * 6} rx={11 * (1 + sq)} ry={11 * (1 - sq)} fill="#ffffff" stroke={OL} strokeWidth={3} />;
      })}
      {/* counter */}
      <g transform="translate(130 150)">
        <circle r={66} fill={left === 0 ? C.gold : C.snow} stroke={OL} strokeWidth={OW} />
        <text textAnchor="middle" y={24} fontSize={70} fontWeight={800} fill={C.fir}>{left}</text>
        <text textAnchor="middle" y={100} fontSize={26} fontWeight={700} fill={C.snow}>pelotas</text>
      </g>
      <Confetti t={t} at={8.45} x={480} y={160} />
      <Check t={t} at={8.5} x={780} y={150} />
    </g>
  );
}
