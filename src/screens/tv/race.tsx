import { T } from '../../config/texts';
import { IS_FAMILION, SHOW_EN } from '../../config/edition';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { Game } from '../../logic/types';
import { HORSES, RACE_PAYOUT, RACE_SECONDS } from '../../config/horses';
import { roundCfg } from '../../config/rounds';
import { buildRace, FINISH_TIMES } from '../../logic/race';
import { raceEntries } from '../../logic/derive';
import { RACE_MIN_BET } from '../../config/horses';
import { serverNow } from '../../lib/clock';
import { sfx } from '../../lib/sound';
import { HorseFigure, JockeyHead, preloadHorseFrames } from '../../components/Horse';
import { GALLOP_FRAMES } from '../../race2/horseArt';
import { Confetti, PairTag } from '../../components/common';
import { Timer } from './Tv';
import { Race2 } from './race2';
import { ridersOf, ridersText } from './riders';
import { COUNTDOWN } from '../../logic/raceTimeline';
import { createRaceScene, prepareRaceArt, preloadRaceHair } from '../../race2/scene';
import { nextMode, savedMode, simplerMode, type RaceMode } from '../../logic/raceMode';

const byId = (live: Live, id: string) => live.pairs.find((p) => p.id === id);

export function R6({ g, live, data }: { g: Game; live: Live; data: RoundData }) {
  // Download the hair images and draw every gallop pose while the teams pick, so the race starts at once.
  // The 2D race is prepared too: it is the one that takes over if this screen cannot do 3D.
  useEffect(() => {
    if (readMode() === '3d') void load3D().then((m) => m.prepareRace3D()).catch(() => {});
    preloadRaceHair(); void prepareRaceArt(HORSES).catch(() => {});
  }, []);
  const entries = raceEntries(data.answers, live.scores, RACE_MIN_BET);
  if (g.phase === 'reveal') return <Results g={g} live={live} entries={entries} />;
  if (g.phase === 'play' && g.step === 2 && g.race) return <Race g={g} live={live} entries={entries} />;
  return <Picks g={g} live={live} entries={entries} />;
}

type Entry = ReturnType<typeof raceEntries>[number];

/** Idle gallop: the phase, updated only when it moves to the next of the GALLOP_FRAMES poses. */
function usePhase(speed = 7, offset = 0) {
  const [phase, setPhase] = useState(offset);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    let raf = 0; const t0 = performance.now(); let last = -1;
    const step = (2 * Math.PI) / GALLOP_FRAMES;
    const loop = (t: number) => {
      const ph = offset + ((t - t0) / 1000) * speed, k = Math.floor(ph / step);
      if (k !== last) { last = k; setPhase(ph); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [speed, reduce, offset]);
  return phase;
}

/** One paddock horse that gallops on its own: only this image re-renders, and only when the pose
 *  changes (the whole screen used to re-render every frame). Poses are decoded up front. */
function PaddockHorse({ horse, width, offset }: { horse: (typeof HORSES)[number]; width: number; offset: number }) {
  const phase = usePhase(5, offset);
  return <HorseFigure horse={horse} phase={phase} width={width} number={horse.n + 1} />;
}

function Picks({ g, live, entries }: { g: Game; live: Live; entries: Entry[] }) {
  useEffect(() => { preloadHorseFrames(HORSES); }, []);
  const cfg = roundCfg(6)!;
  const betting = g.step === 1;
  const players = live.pairs.filter((p) => p.joined);
  // The horse is the card's picture: about a fifth of the screen height, so it reads from the sofa.
  const horseW = Math.round(Math.min(innerWidth * 0.1, innerHeight * 0.18));
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column', gap: '2vh' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '2vw' }}>
        <div style={{ flex: 1 }}>
          <h2 className="tv-prompt">{betting ? T.tvPlaceBets : T.tvPickHorse}</h2>
          <p className="sub" style={{ margin: '0.3em 0 0' }}>{T.tvRaceSub(betting, RACE_MIN_BET)}</p>
        </div>
        <Timer g={g} total={betting ? cfg.seconds2! : cfg.seconds!} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2vh 2vw', flex: 1 }}>
        {HORSES.map((h) => {
          const es = entries.filter((x) => x.horse === h.n);
          const ps = ridersOf(live, entries, h.n);
          const p = ps[0];
          return (
            <motion.div key={h.n} className="card" style={{ display: 'flex', alignItems: 'center', gap: '1em', borderColor: p ? h.silk : 'var(--line)', borderWidth: 3, opacity: p ? 1 : 0.92 }}>
              <PaddockHorse horse={h} width={horseW} offset={h.n} />
              <div style={{ minWidth: 0 }}>
                <div className="display" style={{ fontSize: '1.1em' }}>{h.name}</div>
                <div className="muted" style={{ fontSize: '0.7em' }}>{h.jockey}</div>
                <div style={{ marginTop: '0.5em', fontSize: '0.75em' }}>
                  {ps.length ? ps.map((x, i) => (
                    <div key={x.id} style={{ marginTop: i ? '0.3em' : 0 }}>
                      <PairTag pair={x} />
                      {betting && <span className="gold" style={{ marginLeft: '0.5em' }}>{es[i]?.betPlaced ? '✓ apostado' : '…'}</span>}
                    </div>
                  )) : <span className="muted">{SHOW_EN ? 'Libre · Free' : 'Libre'}</span>}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="muted" style={{ textAlign: 'center', fontSize: '0.8em' }}>
        1.º ×3 · 2.º ×1 · 3.º recupera · 4.º–6.º pierde · {entries.length} de {players.length} {IS_FAMILION ? 'jugadores' : 'equipos'} con caballo
      </div>
    </div>
  );
}

const MODE_KEY = 'jn-race-mode', LEGACY_KEY = 'jn-race-classic', MODE_EVENT = 'jn-race-mode';
const readMode = (): RaceMode => { try { return savedMode(localStorage.getItem(MODE_KEY), localStorage.getItem(LEGACY_KEY)); } catch { return '3d'; } };
/** Remember on this screen how to draw the race. */
function saveMode(m: RaceMode) {
  try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ }
  dispatchEvent(new Event(MODE_EVENT));
}
/** How this TV draws the race: 3D, 2D or classic. The C key (or the demo button) goes round them. */
export function useRaceMode(): [RaceMode, () => void] {
  const [mode, setMode] = useState(readMode);
  useEffect(() => {
    const sync = () => setMode(readMode());
    // The demo page uses this hook twice: only the first listener answers each press.
    const key = (e: KeyboardEvent) => { if ((e.key === 'c' || e.key === 'C') && !e.defaultPrevented) { e.preventDefault(); cycleMode(); } };
    addEventListener(MODE_EVENT, sync);
    addEventListener('keydown', key);
    return () => { removeEventListener(MODE_EVENT, sync); removeEventListener('keydown', key); };
  }, []);
  return [mode, cycleMode];
}
function cycleMode() { saveMode(nextMode(readMode())); }

/** The 3D scene lives in its own file, downloaded while the teams pick; nobody else pays for it. */
const load3D = () => import('../../race3/scene3d');
const create3D: typeof createRaceScene = async (host, opts) => (await load3D()).createRaceScene3D(host, opts);

function Race(props: { g: Game; live: Live; entries: Entry[] }) {
  const [saved] = useRaceMode();
  // If a drawing fails, the next simpler one takes over at the same second of the same race.
  const [fell, setFell] = useState<{ from: RaceMode; to: RaceMode } | null>(null);
  const mode = fell && fell.from === saved ? fell.to : saved;
  if (mode === 'classic') return <ClassicRace {...props} />;
  const onFail = (remember: boolean) => {
    const to = simplerMode(mode);
    if (remember) saveMode(to); else setFell({ from: saved, to });
  };
  return <Race2 key={mode} {...props} name={mode} create={mode === '3d' ? create3D : createRaceScene} onFail={onFail} />;
}

function ClassicRace({ g, live, entries }: { g: Game; live: Live; entries: Entry[] }) {
  const race = g.race!;
  const track = useMemo(() => buildRace(race.order, race.seed), [race.order, race.seed]);
  const start = Date.parse(race.started_at);
  const [t, setT] = useState(-COUNTDOWN);
  const phases = useRef<number[]>(HORSES.map(() => 0));
  const last = useRef<number | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      const tt = (serverNow() - start) / 1000 - COUNTDOWN;
      const dt = last.current === null ? 0 : (now - last.current) / 1000;
      last.current = now;
      if (tt > 0) HORSES.forEach((h) => { phases.current[h.n] += track.speed(h.n, tt) * dt * 13; });
      setT(tt);
      if (tt < RACE_SECONDS + 4) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [start, track]);

  // Sound: countdown beeps, hooves while running, fanfare for the winner.
  const lastSec = useRef<number | null>(null);
  useEffect(() => {
    const s = Math.ceil(t);
    if (s === lastSec.current) return;
    lastSec.current = s;
    if (t < 0) sfx.urgent();
    else if (s === 1) sfx.bell();
  }, [t]);
  useEffect(() => {
    const id = setInterval(() => {
      const tt = (serverNow() - start) / 1000 - COUNTDOWN;
      if (tt > 0 && tt < FINISH_TIMES[0]) sfx.hoof(tt > 45);
    }, 230);
    return () => clearInterval(id);
  }, [start]);
  const finished = t >= FINISH_TIMES[0];
  useEffect(() => { if (finished) sfx.fanfare(); }, [finished]);

  const stand = track.standings(Math.max(0, t));
  const leader = HORSES[stand[0]];
  const winner = HORSES[race.order[0]];
  const teamOf = (h: number) => ridersOf(live, entries, h);
  const FINISH = 88; // % of the lane where the line sits
  const START = 14;

  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column', gap: '1.2vh', position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1em', minHeight: '2.2em' }}>
        <span className="display" style={{ fontSize: '1.5em' }}>🏇 La gran carrera</span>
        <span className="spacer" style={{ flex: 1 }} />
        {t > 0 && !finished && (
          <motion.span key={leader.n} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="gold" style={{ fontSize: '1.1em' }}>
            En cabeza: <b>{leader.name}</b>
          </motion.span>
        )}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', borderRadius: 18, overflow: 'hidden', border: '3px solid var(--line)' }}>
        {HORSES.map((h, i) => {
          const p = Math.max(0, track.progress(h.n, Math.max(0, t)));
          const team = teamOf(h.n);
          return (
            <div key={h.n} style={{ flex: 1, display: 'flex', alignItems: 'center', background: i % 2 ? '#2f6b3f' : '#357a47', borderBottom: '2px dashed rgba(251,246,236,0.25)', position: 'relative' }}>
              <div style={{ width: '17%', paddingLeft: '0.8em', fontSize: '0.7em', lineHeight: 1.15, zIndex: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3em' }}>
                  <span className="display" style={{ color: h.silk, fontSize: '1.3em', textShadow: '0 1px 0 #0006' }}>{h.n + 1}</span>
                  <b>{h.name}</b>
                </div>
                {team.length > 0 && <div style={{ marginTop: '0.2em' }}>{ridersText(team)}</div>}
              </div>
              <div style={{ position: 'relative', flex: 1, height: '100%', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', left: `${START}%`, top: 0, bottom: 0, width: 3, background: 'rgba(251,246,236,0.6)' }} />
                <div style={{ position: 'absolute', left: `${FINISH}%`, top: 0, bottom: 0, width: 14, background: 'repeating-conic-gradient(#fbf6ec 0 25%, #102a20 0 50%) 0 0 / 14px 14px' }} />
                <div style={{
                  position: 'absolute', bottom: '3%', height: '80%', left: `calc(${START + p * (FINISH - START)}% - 12.5vh)`,
                  display: 'flex', alignItems: 'flex-end', transition: reduce ? 'left 0.5s linear' : undefined,
                }}>
                  <HorseFigure horse={h} phase={reduce ? 0 : phases.current[h.n]} width={0} number={h.n + 1} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <AnimatePresence>
        {t < 0 && (
          <motion.div key={Math.ceil(t)} initial={{ scale: 2.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
            className="display" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: '12em', color: 'var(--gold)', textShadow: '0 6px 0 #0008', pointerEvents: 'none' }}>
            {Math.ceil(-t) || '¡Ya!'}
          </motion.div>
        )}
        {finished && (
          <div key="winner" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', zIndex: 5, pointerEvents: 'none' }}>
          <motion.div initial={{ y: 60, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }}
            style={{ background: 'var(--snow)', color: 'var(--ink)', borderRadius: 24, padding: '0.6em 1.4em', boxShadow: '0 0 0 8px var(--gold)', textAlign: 'center' }}>
            <div style={{ fontSize: '0.8em' }}>{SHOW_EN ? '🏆 Gana · Winner' : '🏆 Gana'}</div>
            <div className="display" style={{ fontSize: '2.4em', display: 'flex', alignItems: 'center', gap: '0.3em' }}><JockeyHead horse={winner} size={64} /> {winner.name}</div>
            {teamOf(winner.n).length > 0 && <div style={{ marginTop: '0.3em', display: 'flex', gap: '0.4em', justifyContent: 'center' }}>{teamOf(winner.n).map((x) => <PairTag key={x.id} pair={x} />)}</div>}
          </motion.div>
          </div>
        )}
      </AnimatePresence>
      {finished && <Confetti />}
    </div>
  );
}

const fmtPts = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function Results({ g, live, entries }: { g: Game; live: Live; entries: Entry[] }) {
  const order = g.race?.order ?? [];
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <h1 className="tv-title" style={{ fontSize: '2.4em', textAlign: 'center' }}>Resultados de la carrera</h1>
      <div className="scoreboard" style={{ gap: '0.8vh' }}>
        {order.map((hn, place) => {
          const h = HORSES[hn];
          const es = entries.filter((x) => x.horse === hn);
          const mult = RACE_PAYOUT[place];
          return (
            <motion.div key={hn} className={'score-row' + (place === 0 ? ' leader' : '')} initial={{ x: -50, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: (order.length - place) * 0.35 }}>
              <span className="place">{place + 1}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.6em', minWidth: 0 }}>
                <JockeyHead horse={h} size={40} />
                <b>{h.name}</b>
                {es.length === 0 && <span className="muted" style={{ fontSize: '0.75em' }}>{IS_FAMILION ? 'Sin jugador' : 'sin equipo'}</span>}
                {es.map((e) => {
                  const p = byId(live, e.pair_id);
                  return p && (
                    <span key={e.pair_id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4em' }}>
                      <PairTag pair={p} />
                      <span className="muted" style={{ fontSize: '0.75em' }}>apuesta {e.bet}{es.length > 1 ? ` (${fmtPts(e.bet * mult)})` : ''}</span>
                    </span>
                  );
                })}
                {es.length > 0 && <span className="muted" style={{ fontSize: '0.75em' }}>{mult > 0 ? `×${mult}` : mult === 0 ? 'recupera' : 'pierde'}</span>}
              </span>
              <span className="pts" style={{ color: mult > 0 ? 'var(--gold)' : mult < 0 ? 'var(--cranberry)' : 'var(--snow-dim)' }}>
                {es.length === 1 ? fmtPts(es[0].bet * mult) : ''}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
