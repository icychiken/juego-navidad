import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { IS_FAMILION, SHOW_EN } from '../../config/edition';
import type { Live } from '../../lib/live';
import type { Game } from '../../logic/types';
import { HORSES } from '../../config/horses';
import { ridersOf, ridersText } from './riders';
import { buildRace } from '../../logic/race';
import { pickSeed, raceEvents, type RaceEvent } from '../../logic/raceDrama';
import { COUNTDOWN, raceClock, type Stage } from '../../logic/raceTimeline';
import { metric } from '../../lib/metrics';
import type { raceEntries } from '../../logic/derive';
import { serverNow } from '../../lib/clock';
import { sfx } from '../../lib/sound';
import type { createRaceScene, RaceScene } from '../../race2/scene';
import { createRaceAudio } from '../../race2/audio';
import { JockeyHead } from '../../components/Horse';
import { Confetti, PairTag } from '../../components/common';

type Entry = ReturnType<typeof raceEntries>[number];
interface Ui { stage: Stage; countdown: number; standings: number[]; ev: string }

const CAPTIONS: Record<RaceEvent['kind'], (name: string) => [string, string]> = {
  lead: (n) => [`¡${n} se pone en cabeza!`, SHOW_EN ? 'New leader' : ''],
  final: () => ['¡Recta final!', SHOW_EN ? 'Final stretch' : ''],
  finish: () => ['¡Foto finish!', SHOW_EN ? 'Photo finish' : ''],
};

/** The race: a WebGL scene (3D or 2D) plus DOM overlays that change a few times per second. */
/** A WebGL context the browser does not flag as slow (software rendering, blocklisted GPU). */
function hasFastWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const o = { failIfMajorPerformanceCaveat: true };
    const gl = c.getContext('webgl2', o) ?? c.getContext('webgl', o);
    (gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

export function Race2({ g, live, entries, onFail, create, name }: {
  g: Game; live: Live; entries: Entry[];
  /** Draws the race: the 3D scene or the 2D one. */
  create: typeof createRaceScene; name: string;
  /** This drawing cannot go on; `remember` when it is this screen's fault and would happen again. */
  onFail: (remember: boolean) => void;
}) {
  const race = g.race!;
  const seed = useMemo(() => pickSeed(race.order, race.seed), [race.order, race.seed]);
  const track = useMemo(() => buildRace(race.order, seed), [race.order, seed]);
  const events = useMemo(() => raceEvents(race.order, seed), [race.order, seed]);
  const start = Date.parse(race.started_at);
  const host = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;
  // Start from the line-up, not from race.order (the result): the bar would slide from one to the other.
  const [ui, setUi] = useState<Ui>({ stage: 'countdown', countdown: 3, standings: track.standings(-1), ev: '' });
  const bar = useRef<HTMLDivElement>(null);
  const teamOf = (h: number) => ridersOf(live, entries, h);
  const badgeKey = HORSES.map((h) => teamOf(h.n).map((p) => p.id).join('+')).join(',');

  useEffect(() => {
    let scene: RaceScene | null = null, raf = 0, alive = true, last = -1, uiKey = '';
    // Race time comes from the frame timestamps (vsync-aligned), anchored once to the server clock:
    // Date.now() inside the loop is not aligned with the display and makes fast scenery judder.
    const anchor = serverNow() - performance.now();
    const audio = createRaceAudio();
    const badges = HORSES.map((h) => {
      const [p, q] = teamOf(h.n);
      if (!p) return null;
      // Two riders share the tag: «🎅 Ana · ⛄ Bea» (the small tag keeps the first emoji).
      return { emoji: p.emoji ?? '🏇', name: (p.team_name ?? p.members) + (q ? ` · ${q.emoji ?? ''} ${q.team_name ?? q.members}` : '') };
    });
    // The clock, captions and sound run from the first frame, even while the scene is still loading.
    // If the scene breaks or the device cannot draw it fast enough, switch to a simpler race
    // on its own (and remember it on this TV) instead of freezing in front of everyone.
    let failed = false, slow = 0;
    const giveUp = (why: string, e?: unknown) => {
      if (failed || !alive) return;
      failed = true;
      console.error(`Carrera ${name}: paso a una más sencilla (${why})`, e ?? '');
      metric('race_fallback', 0, { round: 6, meta: { why, name } });
      // A slow download or a one-off error says nothing about this screen: next race it tries again.
      onFail(why === 'lenta' || why === 'sin gráfica');
    };
    const loop = (now: number) => {
      if (failed) return;
      raf = requestAnimationFrame(loop);
      const gap = last < 0 ? 16 : now - last;
      // Two seconds' worth of frames slower than 5 per second: this screen cannot run this race.
      // The 3D scene gets longer because it first lowers its own quality.
      if (scene) { slow = gap > 200 ? slow + gap : 0; if (slow > (scene.tooSlow ? 5000 : 2000) || scene.tooSlow?.()) return giveUp('lenta'); }
      const dt = last < 0 ? 1 / 60 : Math.min(0.1, gap / 1000); last = now;
      const c = raceClock((anchor + now - start) / 1000);
      const excite = c.stage === 'live' ? Math.max(0, Math.min(1, (c.t - 35) / 18)) : 1;
      const standings = track.standings(c.t);
      if (scene) {
        const u0 = performance.now();
        try { scene.update({ t: c.t, dt, stage: c.stage, track, excite }); } catch (e) { return giveUp('error', e); }
        if (import.meta.env.DEV) { const w = window as unknown as { __upd?: number[] }; (w.__upd ??= []).push(performance.now() - u0); }
      }
      audio.update({ stage: c.stage, t: c.t, countdown: c.countdown, leaderSpeed: track.speed(standings[0], c.t), excite, events });
      // The progress bar is written straight to the DOM; React only re-renders when something it
      // shows changes (stage, countdown digit, order, caption), a handful of times per race.
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, track.progress(standings[0], c.t))})`;
      const ev = c.stage === 'live' ? [...events].reverse().find((e) => e.kind !== 'finish' && e.t <= c.t && c.t - e.t < 2) : undefined;
      const evKey = ev ? `${ev.kind}|${ev.t}|${ev.horse}` : '';
      const key = `${c.stage}|${c.countdown}|${standings.join('')}|${evKey}`;
      if (key !== uiKey) { uiKey = key; setUi({ stage: c.stage, countdown: c.countdown, standings, ev: evKey }); }
    };
    raf = requestAnimationFrame(loop);
    // A hidden tab stops drawing: that pause is not slowness.
    const onVis = () => { last = -1; slow = 0; };
    document.addEventListener('visibilitychange', onVis);
    if (!hasFastWebGL()) { queueMicrotask(() => giveUp('sin gráfica')); return () => { alive = false; document.removeEventListener('visibilitychange', onVis); cancelAnimationFrame(raf); audio.stop(); }; }
    // The scene must be ready before the horses have run 3 seconds. Coming in late (the TV was reloaded
    // mid-race, or this scene takes over from a heavier one) it gets 6 seconds of its own.
    const deadline = setTimeout(() => { if (!scene) giveUp('carga lenta'); }, Math.max(6000, start + COUNTDOWN * 1000 + 3000 - serverNow()));
    const t0 = performance.now();
    create(host.current!, { horses: HORSES, badges, reduceMotion: reduce, track })
      .then((s) => {
        if (!alive) { s.destroy(); return; }
        scene = s;
        // How long the scene took, and how far the horses were already running when it appeared (> 0 = late).
        metric('race_load', performance.now() - t0, { round: 6, meta: { name, late: Math.round(serverNow() - start - COUNTDOWN * 1000) } });
      })
      .catch((e) => giveUp('error', e));
    return () => { alive = false; clearTimeout(deadline); document.removeEventListener('visibilitychange', onVis); cancelAnimationFrame(raf); scene?.destroy(); audio.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, track, badgeKey, reduce]);

  const done = ui.stage === 'done';
  useEffect(() => { if (done) sfx.fanfare(); }, [done]);

  const [evKind, , evHorse] = ui.ev.split('|');
  const caption = ui.stage === 'photo' ? CAPTIONS.finish('') : ui.ev ? CAPTIONS[evKind as RaceEvent['kind']](HORSES[Number(evHorse)].name) : null;
  const captionKey = ui.stage === 'photo' ? 'photo' : ui.ev;
  const winner = HORSES[race.order[0]];
  const order = done ? race.order : ui.standings;

  return (
    <div className="fill" style={{ position: 'relative', borderRadius: 18, overflow: 'hidden', border: '3px solid var(--line)' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />

      {/* Top bar: title, progress to the line, replay badge */}
      <div style={{ position: 'absolute', top: '3%', left: '3%', right: '3%', display: 'flex', alignItems: 'center', gap: '1.2em', pointerEvents: 'none' }}>
        <span className="display" style={{ fontSize: '1.2em', textShadow: '0 2px 0 #0008' }}>🏇 La gran carrera</span>
        <div style={{ flex: 1, height: '0.7em', borderRadius: 99, background: '#0007', border: '2px solid #fbf6ec88', overflow: 'hidden' }}>
          <div ref={bar} style={{ width: '100%', height: '100%', background: 'linear-gradient(90deg, var(--gold), #fff3c4)', transform: 'scaleX(0)', transformOrigin: 'left', willChange: 'transform' }} />
        </div>
        <span style={{ fontSize: '1.2em' }}>🏁</span>
        {ui.stage === 'replay' && (
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: [1, 0.4, 1] }} transition={{ repeat: Infinity, duration: 1.2 }}
            style={{ background: 'var(--cranberry)', padding: '0.15em 0.6em', borderRadius: 8, fontWeight: 700 }}>{SHOW_EN ? '● Repetición · Replay' : '● Repetición'}</motion.span>
        )}
      </div>

      {/* Event captions */}
      <AnimatePresence>
        {caption && (
          <motion.div key={captionKey} initial={{ y: -30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -20 }}
            style={{ position: 'absolute', top: '12%', left: 0, right: 0, textAlign: 'center', pointerEvents: 'none' }}>
            <span className="display" style={{ display: 'inline-block', background: 'var(--snow)', color: 'var(--ink)', padding: '0.2em 0.8em', borderRadius: 16, fontSize: '1.9em', boxShadow: '0 0 0 5px var(--gold), 0 8px 0 #0006' }}>
              {caption[0]}{caption[1] && <> <span style={{ fontFamily: 'var(--body)', fontSize: '0.45em', opacity: 0.7 }}>{caption[1]}</span></>}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live standings */}
      {/* The text scales with the bar (cqi), so «Polvorón Express» fits whole on a laptop as on a big TV. */}
      <div style={{ position: 'absolute', left: '2%', right: '2%', bottom: '2.5%', display: 'flex', gap: '0.6%', pointerEvents: 'none', containerType: 'inline-size' }}>
        {order.map((hn, place) => {
          const h = HORSES[hn];
          const team = teamOf(hn);
          // During the countdown this is the starting list, by the number on each saddle cloth: no
          // places and no gold, so nobody reads a leader (or a winner) into it before the gun.
          const lineup = ui.stage === 'countdown';
          const first = place === 0 && !lineup;
          return (
            <motion.div key={hn} layout="position" layoutDependency={order.join('')} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '0.35em', background: first ? 'var(--gold)' : '#0e3a2cee', color: first ? 'var(--ink)' : 'var(--snow)', borderRadius: 12, padding: '0.25em 0.45em', border: `3px solid ${h.silk}`, fontSize: 'min(0.78em, calc(1.2cqi - 2px))' }}>
              {lineup
                ? <b className="display" style={{ fontSize: '1.1em', background: h.silk, color: '#fff', borderRadius: 6, padding: '0 0.3em', textShadow: '0 1px 0 #0006' }}>{h.n + 1}</b>
                : <b className="display" style={{ fontSize: '1.3em' }}>{place + 1}</b>}
              <JockeyHead horse={h} size="1.75em" />
              <span style={{ minWidth: 0, lineHeight: 1.1 }}>
                <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</b>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', opacity: 0.85 }}>{team.length ? ridersText(team) : IS_FAMILION ? 'Sin jugador' : 'Sin equipo'}</span>
              </span>
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>
        {ui.stage === 'countdown' && (
          <motion.div key={ui.countdown} initial={{ scale: 2.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
            className="display" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: '12em', color: 'var(--gold)', textShadow: '0 6px 0 #0008', pointerEvents: 'none' }}>
            {ui.countdown}
          </motion.div>
        )}
        {done && (
          <div key="winner" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', zIndex: 5, pointerEvents: 'none' }}>
            <motion.div initial={{ y: 60, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }}
              style={{ background: 'var(--snow)', color: 'var(--ink)', borderRadius: 24, padding: '0.6em 1.4em', boxShadow: '0 0 0 8px var(--gold)', textAlign: 'center' }}>
              <div style={{ fontSize: '0.8em' }}>{SHOW_EN ? '🏆 Gana · Winner' : '🏆 Gana'}</div>
              <div className="display" style={{ fontSize: '2.4em', display: 'flex', alignItems: 'center', gap: '0.3em' }}><JockeyHead horse={winner} size={72} /> {winner.name}</div>
              {teamOf(winner.n).length > 0 && <div style={{ marginTop: '0.3em', display: 'flex', gap: '0.4em', justifyContent: 'center' }}>{teamOf(winner.n).map((x) => <PairTag key={x.id} pair={x} />)}</div>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {done && <Confetti />}
    </div>
  );
}
