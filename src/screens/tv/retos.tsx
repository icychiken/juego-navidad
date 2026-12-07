import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Ronda 2: a 10-second looping drawing of how each challenge is done, shown on the TV until the
 * host starts the 60 s. Every frame is a pure function of the loop time t (0..10 s), so the three
 * animations are easy to read and tweak. Flat side views in the game's colours.
 */

const LOOP = 10;
const C = { snow: '#fbf6ec', gold: '#f2c14e', cran: '#c8323b', fir: '#0e3a2c', fir2: '#14523d', ink: '#102a20', skin: '#f2c9a0', jeans: '#2b3a67', jeansFar: '#1f2b4f', wood: '#9a6a3a', woodDark: '#6e4a26', table: '#c08a52', blue: '#2a62c9' };

export type RetoKind = 'vasos' | 'papel' | 'caja';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

function useLoopTime(reduce: boolean | null) {
  const [t, setT] = useState(reduce ? 4 : 0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0; const t0 = performance.now();
    const loop = (now: number) => { setT(((now - t0) / 1000) % LOOP); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);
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

export function RetoAnim({ kind }: { kind: RetoKind }) {
  const reduce = useReducedMotion();
  const t = useLoopTime(reduce);
  const steps = STEPS[kind];
  const si = steps.reduce((acc, s, i) => (t >= s.from ? i : acc), 0);
  const fade = clamp(Math.min((t - 0) / 0.25, (LOOP - t) / 0.35)); // soft loop seam
  return (
    <div className="center" style={{ gap: '1.6vh', width: '100%' }}>
      <svg viewBox="0 0 960 500" style={{ height: 'min(46vh, 30vw)', width: 'auto', aspectRatio: '960 / 500', opacity: fade, borderRadius: 24, background: 'rgba(255,255,255,0.06)' }} role="img" aria-label="Cómo se hace el reto">
        {kind === 'vasos' && <Vasos t={t} />}
        {kind === 'papel' && <Papel t={t} />}
        {kind === 'caja' && <Caja t={t} />}
      </svg>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7em', fontSize: '2.1em', fontWeight: 800, minHeight: '1.6em' }}>
        <span style={{ background: si === steps.length - 1 ? 'var(--gold)' : 'var(--cranberry)', color: si === steps.length - 1 ? 'var(--fir)' : 'var(--snow)', borderRadius: 99, minWidth: '2.4em', height: '1.7em', padding: '0 0.4em', display: 'grid', placeItems: 'center', fontSize: '0.6em' }}>
          {si === steps.length - 1 ? '✓' : `${si + 1}/${steps.length - 1}`}
        </span>
        <span key={si}>{steps[si].text}</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- shared drawing */

const FLOOR = 450;

function Floor() {
  return <rect x={0} y={FLOOR} width={960} height={50} fill="rgba(0,0,0,0.18)" />;
}
function Check({ t, at, x, y }: { t: number; at: number; x: number; y: number }) {
  const k = ease(prog(t, at, at + 0.45));
  if (k <= 0) return null;
  const s = 0.6 + 0.4 * k + 0.08 * Math.sin((t - at) * 6) * (1 - prog(t, at + 0.5, at + 1.2));
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={k}>
      <circle r={44} fill={C.gold} />
      <path d="M-20 2 L-5 17 L22 -14" stroke={C.fir} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
/** Two-bone leg/arm: returns the joint point bending towards `side` (1 or -1). */
function ik(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, side: number) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const a = Math.atan2(dy, dx);
  const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const b = Math.acos(cos) * side;
  return [ax + Math.cos(a - b) * l1, ay + Math.sin(a - b) * l1] as const;
}
function Head({ x, y, r = 36, face = 'left', puff = 0, happy = 0 }: { x: number; y: number; r?: number; face?: 'left' | 'right' | 'front'; puff?: number; happy?: number }) {
  const dir = face === 'left' ? -1 : face === 'right' ? 1 : 0;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={C.skin} />
      {/* hat */}
      <path d={`M${-r} ${-r * 0.25} Q0 ${-r * 1.15} ${r} ${-r * 0.25} Z`} fill={C.cran} />
      <path d={`M${r * 0.6} ${-r * 0.65} Q${r * 1.4} ${-r * 1.2} ${r * 1.5} ${-r * 0.2}`} stroke={C.cran} strokeWidth={r * 0.32} fill="none" strokeLinecap="round" />
      <circle cx={r * 1.5} cy={-r * 0.15} r={r * 0.2} fill={C.snow} />
      <rect x={-r * 1.05} y={-r * 0.38} width={r * 2.1} height={r * 0.26} rx={r * 0.13} fill={C.snow} />
      {/* eyes */}
      {face === 'front'
        ? <><circle cx={-r * 0.35} cy={r * 0.1} r={r * 0.09} fill={C.ink} /><circle cx={r * 0.35} cy={r * 0.1} r={r * 0.09} fill={C.ink} /></>
        : <circle cx={dir * r * 0.45} cy={r * 0.08} r={r * 0.09} fill={C.ink} />}
      {/* cheeks puffed when blowing */}
      {puff > 0 && <circle cx={dir * r * 0.55} cy={r * 0.45} r={r * (0.22 + 0.16 * puff)} fill="#f3a9a0" />}
      {/* mouth */}
      {happy > 0
        ? <path d={face === 'front' ? `M${-r * 0.3} ${r * 0.42} Q0 ${r * 0.75} ${r * 0.3} ${r * 0.42}` : `M${dir * r * 0.25} ${r * 0.45} Q${dir * r * 0.6} ${r * 0.72} ${dir * r * 0.85} ${r * 0.4}`} stroke={C.ink} strokeWidth={r * 0.1} fill="none" strokeLinecap="round" />
        : <circle cx={face === 'front' ? 0 : dir * r * 0.75} cy={r * 0.48} r={r * (puff > 0 ? 0.12 : 0.07)} fill={C.ink} />}
    </g>
  );
}
function Limb({ pts, w, color }: { pts: (readonly [number, number])[]; w: number; color: string }) {
  return <polyline points={pts.map((p) => p.join(',')).join(' ')} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
}

/* ---------------------------------------------------------------- 1 · vasos con globo */

const TABLE = 330;
const CUP = { top: 74, bottom: 54, h: 92 };
function cupPath(cx: number, baseY: number) {
  return `M${cx - CUP.bottom / 2} ${baseY} L${cx - CUP.top / 2} ${baseY - CUP.h} L${cx + CUP.top / 2} ${baseY - CUP.h} L${cx + CUP.bottom / 2} ${baseY} Z`;
}
// row on the left, pyramid on the right: 3 below (rims touching), 2 on the rims above
const START = [110, 190, 270, 350, 430].map((x) => ({ x, y: TABLE }));
const PYR = [{ x: 620, y: TABLE }, { x: 694, y: TABLE }, { x: 768, y: TABLE }, { x: 657, y: TABLE - CUP.h }, { x: 731, y: TABLE - CUP.h }];
// cup k is moved during [s, e]; the first one slowly, the rest fast
// the first cup slowly (each caption stays on ~1.5–2.5 s, long enough to read), then the rest fast
const CUP_T = [[0, 5], [5, 5.85], [5.85, 6.7], [6.7, 7.55], [7.55, 8.4]] as const;

function Vasos({ t }: { t: number }) {
  let active = -1;
  let balloon = { x: 0, y: 0, r: 0 };
  let puff = 0;
  const cups = START.map((s, k) => {
    const [a, b] = CUP_T[k];
    const p = prog(t, a, b);
    const target = PYR[k];
    // phases: 0–.22 balloon goes in, .22–.5 blow it up inside the cup, .5–.8 carry, .8–1 let the air out
    const carry = ease(prog(p, 0.5, 0.8));
    const lift = Math.sin(carry * Math.PI) * 110;
    const x = lerp(s.x, target.x, carry), y = lerp(s.y, target.y, carry) - lift;
    if (t >= a && t < b) {
      active = k;
      const inP = ease(prog(p, 0, 0.22)), blow = ease(prog(p, 0.22, 0.5)), out = ease(prog(p, 0.8, 1));
      const r = lerp(10, 40, blow) * (1 - out * 0.72);
      const inside = y - CUP.h * 0.92;
      const by = out > 0 ? lerp(inside, inside - 140, out) : lerp(inside - 140, inside, inP);
      balloon = { x, y: by, r };
      puff = p > 0.22 && p < 0.5 ? 1 : 0;
    }
    return { x, y };
  });
  const done = t >= 8.4;
  // the player stands behind the table and follows the balloon
  const px = active >= 0 ? clamp(balloon.x + 120, 220, 860) : 880;
  const hand = active >= 0 ? { x: balloon.x, y: balloon.y - balloon.r * 1.12 - 22 } : done ? { x: px - 40, y: 60 } : { x: px - 50, y: 260 };
  const cup = (c: { x: number; y: number }, k: number) => (
    <g key={k}>
      <path d={cupPath(c.x, c.y)} fill={C.cran} stroke="#8e1f27" strokeWidth={3} />
      <path d={`M${c.x - CUP.top / 2 + 6} ${c.y - CUP.h + 14} L${c.x + CUP.top / 2 - 6} ${c.y - CUP.h + 14}`} stroke="rgba(255,255,255,0.5)" strokeWidth={4} />
    </g>
  );
  return (
    <g>
      <Floor />
      {/* player behind the table */}
      <rect x={px - 46} y={170} width={92} height={TABLE - 160} rx={34} fill={C.blue} />
      <Head x={px} y={128} face="left" puff={puff} happy={done ? 1 : 0} />
      {/* table */}
      <rect x={40} y={TABLE} width={880} height={22} rx={6} fill={C.table} />
      <rect x={80} y={TABLE + 22} width={22} height={FLOOR - TABLE - 22} fill={C.woodDark} />
      <rect x={858} y={TABLE + 22} width={22} height={FLOOR - TABLE - 22} fill={C.woodDark} />
      {/* cups; the balloon sits inside the active cup, drawn between the cup's back and front */}
      {cups.map((c, k) => (k === active ? null : cup(c, k)))}
      {active >= 0 && (
        <g>
          <ellipse cx={balloon.x} cy={balloon.y} rx={balloon.r} ry={balloon.r * 1.12} fill={C.gold} stroke="#c99a2a" strokeWidth={3} />
          <path d={`M${balloon.x} ${balloon.y - balloon.r * 1.1} L${hand.x} ${hand.y + 8}`} stroke="#c99a2a" strokeWidth={6} strokeLinecap="round" />
          {cup(cups[active], active)}
          {/* the part of the balloon that bulges over the rim */}
          <clipPath id="rim"><rect x={0} y={0} width={960} height={cups[active].y - CUP.h + 2} /></clipPath>
          <ellipse cx={balloon.x} cy={balloon.y} rx={balloon.r} ry={balloon.r * 1.12} fill={C.gold} stroke="#c99a2a" strokeWidth={3} clipPath="url(#rim)" />
        </g>
      )}
      {/* arm: shoulder to the hand pinching the balloon's neck */}
      <Limb pts={[[px - 20, 190], ik(px - 20, 190, hand.x, hand.y, 115, 115, 1), [hand.x, hand.y]]} w={20} color={C.blue} />
      <circle cx={hand.x} cy={hand.y} r={15} fill={C.skin} stroke="#d8a77d" strokeWidth={3} />
      {puff > 0 && [0, 1, 2].map((i) => {
        const k = (t * 2.2 + i / 3) % 1;
        return <path key={i} d={`M${px - 50 - k * 16} ${150 + i * 12} q -18 -6 -30 0`} stroke={C.snow} strokeWidth={4} fill="none" opacity={1 - k} strokeLinecap="round" />;
      })}
      {t > 5 && t < 8.4 && (
        <g transform="translate(880 60)"><rect x={-56} y={-26} width={112} height={52} rx={26} fill={C.gold} /><text textAnchor="middle" y={11} fontSize={30} fontWeight={800} fill={C.fir}>×3 ⏩</text></g>
      )}
      <Check t={t} at={8.5} x={520} y={140} />
    </g>
  );
}

/* ---------------------------------------------------------------- 2 · pies de elfo */

const SEAT_Y = 292, HIP = { x: 600, y: 286 }, THIGH = 118, SHIN = 132, REST_X = 512;
const PAPER0 = 70;
const PULLS = 5, P0 = 2.0, PD = 0.9, P1 = P0 + PULLS * PD;

function Papel({ t }: { t: number }) {
  // how much paper has been pulled in (0..1) and where its far edge is
  const pullK = (i: number) => ease(prog(t, P0 + (i + 0.45) * PD, P0 + (i + 1) * PD));
  let pulled = 0;
  for (let i = 0; i < PULLS; i++) pulled += pullK(i);
  const push = ease(prog(t, P1 + 0.05, P1 + 1.1));
  // pile of crumpled paper right in front of (then under) the chair
  const pileW = 40 + pulled * 22, pileH = 8 + pulled * 11;
  const pileRight = lerp(REST_X + 44, 690, push);
  const edge = lerp(PAPER0 + pulled * 70, pileRight - pileW, push);
  const flatEnd = Math.max(edge, pileRight - pileW);
  // feet: the active foot reaches forward, curls its toes on the paper and drags it back
  const foot = (leg: 0 | 1) => {
    let x = REST_X + (leg ? 10 : 0), curl = 0, lift = 0;
    if (t >= P0 && t < P1) {
      const i = Math.floor((t - P0) / PD), ph = (t - P0) / PD - i;
      if (i % 2 === leg) {
        const reach = ease(prog(ph, 0, 0.35)), back = ease(prog(ph, 0.45, 1));
        x = lerp(lerp(REST_X, REST_X - 120, reach), REST_X, back) + (leg ? 10 : 0);
        lift = Math.sin(prog(ph, 0, 0.35) * Math.PI) * 18;
        curl = prog(ph, 0.33, 0.45) * (1 - prog(ph, 0.9, 1));
      }
    }
    if (t >= P1 && t < P1 + 1.2) x = lerp(REST_X, REST_X + 60, Math.sin(prog(t, P1, P1 + 1.2) * Math.PI)) + (leg ? 10 : 0);
    return { x, y: FLOOR - 12 - lift, curl };
  };
  const done = t >= 8.4;
  const arm = done ? ease(prog(t, 8.4, 8.8)) : 0;
  const legs = ([1, 0] as const).map((leg) => {
    const f = foot(leg);
    const hip = { x: HIP.x + (leg ? 8 : 0), y: HIP.y };
    const knee = ik(hip.x, hip.y, f.x + 6, f.y - 18, THIGH, SHIN, -1);
    return { leg, f, hip, knee };
  });
  // crumpled pile: a row of soft bumps that grows as more paper is pulled in
  const bumps = 4;
  let pile = `M${pileRight - pileW} ${FLOOR}`;
  for (let i = 0; i < bumps; i++) {
    const x0 = pileRight - pileW + (pileW * i) / bumps, x1 = x0 + pileW / bumps;
    const h = pileH * (0.7 + 0.3 * Math.sin(i * 2.1 + 1)) * (i === 0 || i === bumps - 1 ? 0.75 : 1);
    pile += ` Q${(x0 + x1) / 2} ${FLOOR - h * 2} ${x1} ${FLOOR - (i === bumps - 1 ? 0 : h * 0.55)}`;
  }
  pile += ' Z';
  return (
    <g>
      <Floor />
      {/* paper: flat part + crumpled pile */}
      <rect x={edge} y={FLOOR - 8} width={Math.max(0, flatEnd - edge)} height={8} fill={C.gold} />
      {Array.from({ length: 12 }, (_, i) => edge + 16 + i * 34).filter((x) => x < flatEnd - 8).map((x) => (
        <rect key={x} x={x} y={FLOOR - 8} width={10} height={8} fill={C.cran} />
      ))}
      <path d={pile} fill={C.gold} stroke="#c99a2a" strokeWidth={3} strokeLinejoin="round" />
      {pulled > 0.3 && <path d={`M${pileRight - pileW * 0.7} ${FLOOR - pileH * 0.6} l${pileW * 0.18} ${-pileH * 0.5} M${pileRight - pileW * 0.35} ${FLOOR - pileH * 0.4} l${pileW * 0.12} ${-pileH * 0.7}`} stroke={C.cran} strokeWidth={5} strokeLinecap="round" />}
      {/* chair */}
      <rect x={560} y={SEAT_Y} width={150} height={16} rx={6} fill={C.wood} />
      <rect x={566} y={SEAT_Y + 16} width={12} height={FLOOR - SEAT_Y - 16} fill={C.woodDark} />
      <rect x={692} y={SEAT_Y + 16} width={12} height={FLOOR - SEAT_Y - 16} fill={C.woodDark} />
      <rect x={696} y={130} width={14} height={SEAT_Y - 130} rx={6} fill={C.woodDark} />
      {/* legs: far one darker */}
      {legs.map(({ leg, f, hip, knee }) => (
        <g key={leg}>
          <Limb pts={[[hip.x, hip.y], knee, [f.x + 6, f.y - 18]]} w={30} color={leg ? C.jeansFar : C.jeans} />
          {/* sock, toes curl down when gripping */}
          <g transform={`translate(${f.x} ${f.y})`}>
            <path d={`M10 -24 L14 4 L${-46 + f.curl * 8} 6 Q${-58 + f.curl * 6} ${4 + f.curl * 6} ${-50 + f.curl * 4} ${-8 + f.curl * 8} Z`} fill={leg ? '#1f7a4d' : '#2ea866'} />
            <path d={`M10 -24 L14 -10 L-10 -6`} stroke={C.snow} strokeWidth={5} fill="none" />
          </g>
        </g>
      ))}
      {/* body */}
      <path d={`M${HIP.x - 20} ${HIP.y + 10} L${HIP.x + 40} ${HIP.y + 10} L${HIP.x + 40} 160 Q${HIP.x + 10} 140 ${HIP.x - 18} 170 Z`} fill={C.cran} />
      <Head x={HIP.x + 6} y={118} face="left" happy={done ? 1 : 0} />
      {/* arms: holding the seat, raised at the end */}
      <Limb pts={[[HIP.x + 10, 180], [lerp(HIP.x - 10, HIP.x - 30, arm), lerp(240, 120, arm)], [lerp(HIP.x - 12, HIP.x - 40, arm), lerp(SEAT_Y - 4, 60, arm)]]} w={20} color={C.cran} />
      <circle cx={lerp(HIP.x - 12, HIP.x - 40, arm)} cy={lerp(SEAT_Y - 4, 60, arm)} r={13} fill={C.skin} />
      {t < P1 && t >= P0 && (
        <text x={240} y={120} fontSize={34} fontWeight={800} fill={C.gold} opacity={0.9}>¡Tira!</text>
      )}
      <Check t={t} at={8.5} x={300} y={150} />
    </g>
  );
}

/* ---------------------------------------------------------------- 3 · sacude la caja */

function Caja({ t }: { t: number }) {
  // hips shake side to side (here: forwards/backwards in the side view, which moves the box),
  // from 5.2 s knees bent and little jumps
  const shaking = t >= 2.0 && t < 8.4;
  const jumpPhase = t >= 5.2 && t < 8.4;
  const sh = shaking ? Math.sin(t * 22) : 0;
  const jump = jumpPhase ? Math.abs(Math.sin(t * 6.5)) * 34 : 0;
  const bend = jumpPhase ? 1 : shaking ? 0.4 : 0;
  const x0 = 430;
  const hipX = x0 + sh * 16, hipY = 300 - jump + bend * 26;
  const footY = FLOOR - Math.max(0, jump - 6);
  // balls leave the box at these times, the last one is stubborn (pops out and falls back once)
  const OUT = [2.4, 2.9, 3.4, 4.0, 4.6, 5.3, 5.9, 6.5, 7.2, 8.1];
  const left = OUT.filter((s) => t < s).length;
  const boxX = hipX + 52, boxY = hipY - 20;
  const done = t >= 8.4;
  const knees = ([1, 0] as const).map((leg) => {
    const fx = x0 - 6 + (leg ? 26 : 0);
    const hip = { x: hipX + (leg ? 10 : 0), y: hipY + 20 };
    const knee = ik(hip.x, hip.y, fx, footY - 14, 92, 96, 1);
    return { leg, fx, hip, knee };
  });
  return (
    <g>
      <Floor />
      {/* legs */}
      {knees.map(({ leg, fx, hip, knee }) => (
        <g key={leg}>
          <Limb pts={[[hip.x, hip.y], knee, [fx, footY - 14]]} w={30} color={leg ? C.jeansFar : C.jeans} />
          <rect x={fx - 34} y={footY - 18} width={48} height={18} rx={9} fill={C.ink} />
        </g>
      ))}
      {/* body leaning forward a little */}
      <g transform={`rotate(${-8 - bend * 8} ${hipX} ${hipY})`}>
        <rect x={hipX - 34} y={hipY - 150} width={72} height={170} rx={30} fill={C.cran} />
        {/* arms up, hands on the head */}
        <Limb pts={[[hipX - 10, hipY - 130], [hipX - 60, hipY - 190], [hipX - 6, hipY - 222]]} w={18} color={C.cran} />
        <Head x={hipX + 2} y={hipY - 190} face="left" happy={done ? 1 : 0} />
        <circle cx={hipX - 6} cy={hipY - 226} r={12} fill={C.skin} />
      </g>
      {/* belt and box on the lower back, opening facing backwards */}
      <rect x={hipX - 36} y={hipY - 30} width={80} height={12} rx={4} fill={C.ink} />
      <g transform={`rotate(${sh * 10} ${boxX - 20} ${boxY})`}>
        <rect x={boxX - 20} y={boxY - 50} width={70} height={100} rx={6} fill={C.snow} stroke={C.fir2} strokeWidth={4} />
        <rect x={boxX + 44} y={boxY - 26} width={10} height={52} rx={4} fill={C.fir} />
        {/* balls peeking out of the slot */}
        {Array.from({ length: Math.min(3, left) }, (_, i) => <circle key={i} cx={boxX + 40} cy={boxY - 14 + i * 14} r={8} fill="#ffffff" stroke="#d8cdb5" strokeWidth={2} />)}
      </g>
      {/* balls flying out and bouncing away */}
      {OUT.map((s, i) => {
        const age = t - s;
        if (age < 0 || t >= 9.6) return null;
        const vx = 220 + (i % 3) * 60, x = boxX + 56 + vx * Math.min(age, 1.4);
        const fall = Math.min(age, 1.4);
        const y0 = boxY;
        let y = y0 - 120 * fall + 0.5 * 900 * fall * fall;
        if (y > FLOOR - 10) y = FLOOR - 10 - Math.abs(Math.sin((age - 0.5) * 7)) * 30 * Math.max(0, 1 - age);
        return <circle key={i} cx={Math.min(x, 930 - (i % 4) * 22)} cy={Math.min(y, FLOOR - 10)} r={11} fill="#ffffff" stroke="#d8cdb5" strokeWidth={2} />;
      })}
      {/* counter */}
      <g transform="translate(150 130)">
        <circle r={70} fill={left === 0 ? C.gold : C.fir2} stroke={C.gold} strokeWidth={6} />
        <text textAnchor="middle" y={22} fontSize={68} fontWeight={800} fill={left === 0 ? C.fir : C.snow}>{left}</text>
        <text textAnchor="middle" y={104} fontSize={26} fill={C.snow} opacity={0.8}>pelotas</text>
      </g>
      {shaking && <text x={hipX + 110} y={hipY - 120} fontSize={36} fontWeight={800} fill={C.gold} opacity={0.5 + 0.5 * Math.abs(sh)}>↔</text>}
      <Check t={t} at={8.5} x={760} y={150} />
    </g>
  );
}
