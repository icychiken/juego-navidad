import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/** Canvas fireworks: rockets rise, burst into sparks that fall and fade. */
export function Fireworks({ seconds = 14 }: { seconds?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const cv = ref.current!; const c = cv.getContext('2d')!;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    c.scale(dpr, dpr);
    const W = innerWidth, H = innerHeight;
    const colors = ['#f2c14e', '#e5484d', '#fbf6ec', '#30a46c', '#3e8ef7', '#f76b15', '#a06cd5'];
    type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string };
    type Rocket = { x: number; y: number; vy: number; ty: number; col: string };
    const sparks: Spark[] = [], rockets: Rocket[] = [];
    let raf = 0, last = performance.now(), nextRocket = 0;
    const t0 = last;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t = (now - t0) / 1000;
      if (t < seconds && now > nextRocket) {
        rockets.push({ x: W * (0.15 + Math.random() * 0.7), y: H, vy: -H * (0.9 + Math.random() * 0.3), ty: H * (0.12 + Math.random() * 0.3), col: colors[Math.floor(Math.random() * colors.length)] });
        nextRocket = now + 350 + Math.random() * 650;
      }
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, W, H);
      c.globalCompositeOperation = 'lighter';
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt; r.vy *= 0.985;
        c.fillStyle = '#fff3c4'; c.fillRect(r.x - 1.5, r.y, 3, 10);
        if (r.y <= r.ty) {
          rockets.splice(i, 1);
          const n = 70 + Math.floor(Math.random() * 50), sp = H * (0.18 + Math.random() * 0.12);
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, v = sp * (0.6 + Math.random() * 0.4);
            sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.4 + Math.random() * 0.6, max: 2, col: Math.random() < 0.2 ? '#fbf6ec' : r.col });
          }
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.vx *= 1 - dt * 1.6; s.vy = s.vy * (1 - dt * 1.6) + H * 0.25 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        c.globalAlpha = Math.min(1, s.life / 1.2);
        c.fillStyle = s.col;
        c.beginPath(); c.arc(s.x, s.y, 2.2, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
      if (t < seconds + 3 || sparks.length) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduce, seconds]);
  return <canvas ref={ref} aria-hidden style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 4 }} />;
}
