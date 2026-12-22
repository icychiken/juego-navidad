import { useEffect, useMemo, useRef, useState } from 'react';
import type { Live } from '../../lib/live';
import type { Game, Pair } from '../../logic/types';
import type { raceEntries } from '../../logic/derive';
import { Race2 } from '../tv/race2';
import { createRaceScene } from '../../race2/scene';
import { createRaceScene3D, race3Stats } from '../../race3/scene3d';

const TEAMS = ['Los Polvorones', 'Renos Locos', 'Turrón Duro', 'Las Zambombas', 'Elfos Cansados'];
const ICONS = ['🎅', '🦌', '🍪', '🔔', '⭐'];
const pairs: Pair[] = TEAMS.map((n, i) => ({ id: `demo${i}`, slot: i, members: n, team_name: n, emoji: ICONS[i], joined: true, turron_round: null, is_bot: true }));

/** Side-by-side trial: the same race (same seed, same teams) drawn by the current scene or by the 3D one. */
export default function Race3Demo() {
  const [run, setRun] = useState({ k: 0, three: true, from: 0, seed: 5, order: [2, 0, 5, 1, 4, 3] });
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { g, live, entries } = useMemo(() => {
    const now = new Date(Date.now() - (run.from ? run.from * 1000 : 0)).toISOString();
    const g = { id: 1, round: 6, phase: 'play', step: 2, item: 0, item_started_at: now, race: { order: run.order, seed: run.seed, started_at: now } } as unknown as Game;
    const live = { game: g, pairs, scores: [], counts: [], online: true, totals: {}, answered: 0, votes: 0, answersVersion: 0 } as unknown as Live;
    const entries = pairs.map((p, i) => ({ pair_id: p.id, horse: i, bet: 200 })) as unknown as ReturnType<typeof raceEntries>;
    return { g, live, entries };
  }, [run]);
  const start = (o: Partial<typeof run>) => { setFailed(false); setRun((r) => ({ ...r, from: 0, ...o, k: r.k + 1 })); };
  const other = () => start({ order: [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5), seed: Math.floor(Math.random() * 2 ** 31) });

  // Frames per second as this device really draws them, for either version.
  const [info, setInfo] = useState('');
  useEffect(() => {
    let raf = 0, n = 0, t0 = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); n++;
      if (t - t0 < 1000) return;
      const s = run.three ? race3Stats : null;
      setInfo(`${Math.round((n * 1000) / (t - t0))} fps${s ? ` · calidad ${4 - s.quality}/4 · ${s.width}×${s.height}` : ''}`); n = 0; t0 = t;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [run]);

  return (
    <div className="tv" ref={root}>
      <main className="tv-stage" key={run.k} style={{ padding: 0 }}>
        {failed
          ? <p className="tv-prompt" style={{ margin: 'auto', padding: '1em' }}>Este navegador no tiene gráficos 3D. En el juego saldría la carrera clásica.</p>
          : <Race2 g={g} live={live} entries={entries} onFail={() => setFailed(true)} patient create={run.three ? createRaceScene3D : createRaceScene} />}
      </main>
      <footer className="demo3-bar">
        <span className="demo3-seg" role="group" aria-label="Versión de la carrera">
          <button id="v-3d" aria-pressed={run.three} onClick={() => start({ three: true })}>En 3D</button>
          <button id="v-actual" aria-pressed={!run.three} onClick={() => start({ three: false })}>La actual</button>
        </span>
        <button id="desde-inicio" onClick={() => start({})}>Repetir</button>
        <button id="recta-final" onClick={() => start({ from: 42 })}>Recta final</button>
        <button id="otra" onClick={other}>Otra carrera</button>
        <button id="pantalla" onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else root.current?.requestFullscreen?.().catch(() => {}); }}>Pantalla completa</button>
        <span className="demo3-info">{failed ? '' : info}</span>
      </footer>
      <style>{`
        .demo3-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px; font: 700 15px/1.2 var(--body); background: #0a2a20; color: var(--snow); position: relative; z-index: 2; }
        .demo3-bar button { min-height: 44px; padding: 0 14px; font: inherit; color: var(--snow); background: #ffffff1c; border: 0; border-radius: 10px; cursor: pointer; }
        .demo3-bar button:focus-visible { outline: 3px solid var(--gold); outline-offset: 2px; }
        .demo3-seg { display: inline-flex; background: #0006; border-radius: 12px; padding: 3px; }
        .demo3-seg button { background: none; }
        .demo3-seg button[aria-pressed=true] { background: var(--gold); color: var(--ink); }
        .demo3-info { margin-left: auto; font-weight: 400; opacity: 0.85; font-variant-numeric: tabular-nums; }
      `}</style>
    </div>
  );
}
