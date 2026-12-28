import { isFriends } from '../lib/mode';
import { IS_FAMILION, SHOW_EN } from '../config/edition';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Pair, Tri as TriT } from '../logic/types';
import { pairColor } from '../config/rounds';
import { ranking } from '../logic/scoring';

export function Snow({ count = 28 }: { count?: number }) {
  const flakes = useMemo(
    () => Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      size: 0.6 + Math.random() * 1.4,
      dur: 12 + Math.random() * 18,
      delay: -Math.random() * 30,
      drift: (Math.random() - 0.5) * 18,
      ch: i % 3 === 0 ? '❄' : '•',
    })),
    [count],
  );
  return (
    <div className="snow" aria-hidden>
      {flakes.map((f, i) => (
        <span key={i} className="flake" style={{
          left: `${f.left}%`, fontSize: `${f.size}em`, animationDuration: `${f.dur}s`,
          animationDelay: `${f.delay}s`, ['--drift' as string]: `${f.drift}vw`,
        }}>{f.ch}</span>
      ))}
    </div>
  );
}

export const Knit = ({ thin }: { thin?: boolean }) => <div className={thin ? 'knit thin' : 'knit'} aria-hidden />;

/** Spanish main line with the English subtitle under it. `lead="ca"` puts Catalan first (round 4). */
export function Tri({ t, lead = 'es', className, subClass = 'sub' }: { t?: TriT | null; lead?: 'es' | 'ca'; className?: string; subClass?: string }) {
  if (!t) return null;
  const L = IS_FAMILION ? 'es' : lead;
  const main = L === 'ca' && t.ca ? t.ca : t.es;
  const subs = (L === 'ca' && t.ca ? [t.es, t.en] : [t.en]).filter((x) => x && (SHOW_EN || x !== t.en));
  return (
    <span className={className}>
      <span>{main}</span>
      {subs.length > 0 && <span className={subClass} style={{ display: 'block', fontSize: '0.55em', marginTop: '0.25em' }}>{subs.join(' · ')}</span>}
    </span>
  );
}

export function PairTag({ pair, style }: { pair: Pick<Pair, 'slot' | 'team_name' | 'emoji' | 'members'>; style?: React.CSSProperties }) {
  return (
    <span className="tag" style={{ ['--c' as string]: pairColor(pair.slot), ...style }}>
      <span className="emoji">{pair.emoji || '🎁'}</span>
      <span className="tname">{pair.team_name || pair.members}</span>
    </span>
  );
}

export function TimerRing({ left, total, onTick }: { left: number | null; total: number; onTick?: (s: number) => void }) {
  const last = useRef<number | null>(null);
  const secs = left === null ? null : Math.ceil(left);
  useEffect(() => {
    if (secs !== null && secs !== last.current) { last.current = secs; onTick?.(secs); }
  }, [secs, onTick]);
  if (left === null) return null;
  const r = 44, c = 2 * Math.PI * r, frac = Math.max(0, Math.min(1, left / total));
  const urgent = left <= 5;
  return (
    <div className={'timer' + (urgent ? ' urgent' : '')} role="timer" aria-label={`${secs} segundos`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--fir-2)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={urgent ? 'var(--cranberry)' : 'var(--gold)'} strokeWidth="9"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <div className="num">{secs}</div>
    </div>
  );
}

/** Animates a number from its previous value. */
/** A number that counts up to `value`, written straight to the DOM (no React render per frame). */
export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  const reduce = useReducedMotion();
  useEffect(() => {
    const set = (n: number) => { if (el.current) el.current.textContent = String(n); };
    if (reduce) { set(value); from.current = value; return; }
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const n = Math.round(a + (b - a) * e);
      set(n); from.current = n;
      if (k < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, reduce]);
  return <span ref={el}>{from.current}</span>;
}

export function Scoreboard({ pairs, totals, compact }: { pairs: Pair[]; totals: Record<string, number>; compact?: boolean }) {
  const rows = ranking(pairs, totals);
  return (
    <div className="scoreboard" style={compact ? { gap: '0.6vh' } : undefined}>
      {rows.map(({ pair, total, place }) => (
        <motion.div layout layoutDependency={place} key={pair.id} transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          className={'score-row' + (place === 1 && total > 0 ? ' leader' : '')}>
          <span className="place">{place}</span>
          <span style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
            <PairTag pair={pair} />
            {place === 1 && total > 0 && <span aria-label="líder" style={{ marginLeft: '0.4em' }}>{isFriends() ? '👑' : '🎅'}</span>}
            <span className="members">{pair.members}</span>
          </span>
          <span className="pts"><CountUp value={total} /></span>
        </motion.div>
      ))}
    </div>
  );
}

/** Canvas confetti burst in the pair colours + gold. */
export function Confetti({ run = true }: { run?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!run || reduce) return;
    const cv = ref.current!; const c = cv.getContext('2d')!;
    cv.width = innerWidth; cv.height = innerHeight;
    const colors = ['#f2c14e', '#c8323b', '#fbf6ec', '#30a46c', '#3e8ef7', '#e93d82'];
    const parts = Array.from({ length: 220 }, () => ({
      x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.6,
      vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 8, h: 10 + Math.random() * 10,
      col: colors[Math.floor(Math.random() * colors.length)],
    }));
    let raf = 0; const t0 = performance.now();
    const loop = (t: number) => {
      c.clearRect(0, 0, cv.width, cv.height);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > cv.height + 20 && t - t0 < 6000) { p.y = -20; p.x = Math.random() * cv.width; }
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
      }
      if (t - t0 < 11000) raf = requestAnimationFrame(loop); else c.clearRect(0, 0, cv.width, cv.height);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [run, reduce]);
  return <canvas ref={ref} className="confetti" aria-hidden />;
}

/** A cranberry curtain that sweeps across when `k` changes (round transitions). */
export function Curtain({ k }: { k: string }) {
  const reduce = useReducedMotion();
  const first = useRef(true);
  const [show, setShow] = useState<string | null>(null);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduce) return;
    setShow(k);
    const id = setTimeout(() => setShow(null), 900);
    return () => clearTimeout(id);
  }, [k, reduce]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={show} className="curtain" initial={{ x: '-100%' }} animate={{ x: ['-100%', '0%', '0%', '100%'] }}
          transition={{ duration: 0.9, times: [0, 0.4, 0.55, 1], ease: 'easeInOut' }} exit={{ opacity: 0 }}>
          <div className="knit" style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
          <div className="knit" style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const SHAPES = ['★', '●', '▲', '■'];
