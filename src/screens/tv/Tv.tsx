import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { AnimatePresence, motion } from 'motion/react';
import { useLive, type Live } from '../../lib/live';
import { getPin, useRoundData, type RoundData } from '../../lib/hostData';
import { useCountdown } from '../../lib/clock';
import { isMuted, setMuted, sfx } from '../../lib/sound';
import { roundCfg } from '../../config/rounds';
import { ranking } from '../../logic/scoring';
import type { Game, Pair } from '../../logic/types';
import { Confetti, Curtain, Knit, PairTag, Scoreboard, Snow, TimerRing, Tri } from '../../components/common';
import { PinGate } from '../../components/PinGate';
import { R1, R2, R3, R4, R5, R7 } from './rounds';
import { R6 } from './race';

export const joinUrl = () => `${location.origin}${location.pathname}#/jugar`;

export default function Tv() {
  const [pin, setPinS] = useState(getPin());
  const live = useLive();
  const g = live.game;
  const data = useRoundData(pin, g?.round ?? 0, live.answersVersion);
  const [muted, setM] = useState(isMuted());
  useTvSounds(g);

  if (!pin) return <PinGate title="Pantalla de la TV" onOk={setPinS} />;
  if (!g) return <div className="tv center"><Snow /><p className="display" style={{ fontSize: '2em' }}>Conectando…</p></div>;

  const cfg = roundCfg(g.round);
  const players = live.pairs.filter((p) => p.joined);

  return (
    <div className="tv">
      <Snow />
      <Knit />
      <Curtain k={`${g.round}`} />
      <main className="tv-stage">
        <AnimatePresence mode="wait">
          <motion.div key={`${g.round}-${g.phase}-${g.round === 3 || g.round === 7 ? 'x' : g.item}-${g.round === 5 ? g.step : ''}`}
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.35 }} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <Stage g={g} live={live} data={data} />
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="tv-foot">
        {cfg && <span className="round-name">Ronda {g.round} · {cfg.name.es}</span>}
        {g.round === 0 && <span className="round-name">Juego de Navidad</span>}
        {g.round === 8 && <span className="round-name">¡Final!</span>}
        <span>{players.length} parejas conectadas</span>
        {!live.online && <span style={{ color: 'var(--gold-2)' }}>Reconectando…</span>}
        <span className="spacer" />
        <button className="btn ghost small" onClick={() => { setMuted(!muted); setM(!muted); }}>
          {muted ? 'Activar sonido' : 'Silenciar'}
        </button>
        <button className="btn ghost small" onClick={() => document.documentElement.requestFullscreen?.()}>Pantalla completa</button>
      </footer>
      <Knit />
    </div>
  );
}

function Stage({ g, live, data }: { g: Game; live: Live; data: RoundData }) {
  if (g.round === 0) return <Lobby g={g} live={live} />;
  if (g.round === 8) return <Podium live={live} />;
  if (g.phase === 'intro') return <RoundIntro g={g} live={live} />;
  if (g.phase === 'scores') return <Scores g={g} live={live} />;
  const props = { g, live, data };
  switch (g.round) {
    case 1: return <R1 {...props} />;
    case 2: return <R2 {...props} />;
    case 3: return <R3 {...props} />;
    case 4: return <R4 {...props} />;
    case 5: return <R5 {...props} />;
    case 6: return <R6 {...props} />;
    case 7: return <R7 {...props} />;
  }
  return null;
}

/** Sound cues driven by the game state. */
function useTvSounds(g: Game | null) {
  const prev = useRef<Game | null>(null);
  useEffect(() => {
    const p = prev.current; prev.current = g;
    if (!g || !p) return;
    if (g.round !== p.round) { g.round === 8 ? sfx.fanfare() : sfx.whoosh(); return; }
    if (g.phase !== p.phase) {
      if (g.phase === 'reveal') sfx.bell();
      if (g.phase === 'play') sfx.pop();
      if (g.phase === 'scores') sfx.drumroll(1.2);
      return;
    }
    if (g.lobby_stage !== p.lobby_stage && g.lobby_stage === 'draw') sfx.drumroll(1.4);
    if (g.step !== p.step && g.phase === 'reveal') sfx.pop();
    if (g.item !== p.item) sfx.pop();
  }, [g]);
}

export function useTick() {
  return useCallback((s: number) => { if (s > 0 && s <= 5) sfx.urgent(); }, []);
}

export function Timer({ g, total }: { g: Game; total: number }) {
  const left = useCountdown(g.timer_ends_at);
  const tick = useTick();
  return <TimerRing left={left} total={total} onTick={tick} />;
}

export function Answered({ n, of, label = 'han respondido' }: { n: number; of: number; label?: string }) {
  return <div className="counter"><b>{n}</b> / {of} {label}</div>;
}

/* ---------------- Bienvenida ---------------- */
function Lobby({ g, live }: { g: Game; live: Live }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(joinUrl(), { margin: 0, width: 600, color: { dark: '#0e3a2c', light: '#fbf6ec' } }).then(setQr);
  }, []);
  const joined = live.pairs.filter((p) => p.joined);

  if (g.lobby_stage === 'draw') return <Draw pairs={live.pairs} />;

  if (g.lobby_stage === 'ready') {
    return (
      <div className="center fill" style={{ gap: '3vh' }}>
        <h1 className="tv-title">¡Que empiece el juego!</h1>
        <div className="tag-cloud" style={{ justifyContent: 'center', maxWidth: '80vw', fontSize: '1.2em' }}>
          {live.pairs.map((p) => (
            <motion.span key={p.id} initial={{ scale: 0 }} animate={{ scale: 1 }}><PairTag pair={p} /></motion.span>
          ))}
        </div>
        <p className="muted">Let the game begin!</p>
      </div>
    );
  }

  return (
    <div className="lobby-grid">
      <div>
        <h1 className="tv-title">Juego de<br />Navidad</h1>
        <p style={{ fontSize: '1.2em', marginTop: '3vh' }}>Una persona de cada pareja: escanead el código con el móvil.</p>
        <p className="sub">One person per pair: scan the code with your phone.</p>
        <div className="tag-cloud" style={{ marginTop: '3vh' }}>
          <AnimatePresence>
            {joined.map((p) => (
              <motion.span key={p.id} initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                <PairTag pair={p} />
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
        <p className="counter" style={{ marginTop: '2vh' }}><b>{joined.length}</b> de {live.pairs.length} parejas dentro</p>
      </div>
      <div className="center">
        <div className="qr-card">{qr && <img src={qr} alt="Código QR para unirse al juego" />}</div>
        <p className="muted" style={{ fontSize: '0.7em', marginTop: '2vh', wordBreak: 'break-all' }}>{joinUrl()}</p>
      </div>
    </div>
  );
}

/** The "sorteo": pairs are revealed one by one. */
function Draw({ pairs }: { pairs: Pair[] }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const id = setInterval(() => setShown((s) => {
      if (s < pairs.length) { sfx.bell(); return s + 1; }
      clearInterval(id); return s;
    }), 2200);
    return () => clearInterval(id);
  }, [pairs.length]);
  const cur = pairs[shown - 1];
  return (
    <div className="center fill" style={{ gap: '3vh' }}>
      <h1 className="tv-title" style={{ fontSize: '2.6em' }}>El sorteo de parejas</h1>
      <div style={{ height: '22vh', display: 'grid', placeItems: 'center' }}>
        <AnimatePresence mode="wait">
          {cur ? (
            <motion.div key={cur.id} initial={{ scale: 0.4, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ y: 80, opacity: 0, scale: 0.6 }} transition={{ type: 'spring', stiffness: 180, damping: 12 }}
              className="display" style={{ fontSize: '3.2em', color: 'var(--gold)' }}>
              {cur.members}
            </motion.div>
          ) : (
            <motion.div key="drum" animate={{ rotate: [0, -4, 4, 0] }} transition={{ repeat: Infinity, duration: 0.4 }} style={{ fontSize: '4em' }}>🎁</motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="tag-cloud" style={{ justifyContent: 'center', maxWidth: '86vw' }}>
        {pairs.slice(0, Math.max(0, shown - 1)).map((p) => (
          <motion.span key={p.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <span className="tag" style={{ ['--c' as string]: 'var(--gold)' }}><span className="tname">{p.members}</span></span>
          </motion.span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Tarjeta de ronda ---------------- */
function RoundIntro({ g, live }: { g: Game; live: Live }) {
  const cfg = roundCfg(g.round)!;
  const turrons = live.pairs.filter((p) => p.turron_round === g.round);
  const lead = g.round === 4 ? 'ca' : 'es';
  return (
    <div className="center fill round-card">
      <motion.div className="round-num" initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 140, damping: 12, delay: 0.5 }}>{g.round}</motion.div>
      <h1 className="tv-title" style={{ marginTop: '1vh' }}><Tri t={cfg.name} lead={lead} /></h1>
      <p style={{ fontSize: '1.1em', margin: '1.5vh 0 0' }} className="muted"><Tri t={cfg.tagline} lead={lead} /></p>
      <ul className="rules">
        {cfg.rules.map((r, i) => (
          <motion.li key={i} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1 + i * 0.25 }}>
            {r.es}<span className="sub" style={{ display: 'block', fontSize: '0.75em' }}>{r.en}</span>
          </motion.li>
        ))}
      </ul>
      {g.round <= 6 && (
        <div style={{ marginTop: '3vh', display: 'flex', alignItems: 'center', gap: '0.8em', flexWrap: 'wrap', justifyContent: 'center' }}>
          <span className="gold">🍯 Turrón dorado: activadlo ahora en el móvil para doblar los puntos de esta ronda.</span>
          {turrons.map((p) => (
            <motion.span key={p.id} initial={{ scale: 0 }} animate={{ scale: 1 }}><PairTag pair={p} /></motion.span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Marcador ---------------- */
function Scores({ g, live }: { g: Game; live: Live }) {
  const players = live.pairs.filter((p) => p.joined || live.totals[p.id]);
  if (g.scoreboard_hidden) {
    return (
      <div className="center fill" style={{ gap: '2vh' }}>
        <div style={{ fontSize: '5em' }}>🤫</div>
        <h1 className="tv-title" style={{ fontSize: '2.6em' }}>Marcador secreto</h1>
        <p>Hasta el final no se sabe quién gana.</p>
        <p className="sub">The scoreboard stays secret until the end.</p>
      </div>
    );
  }
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <h1 className="tv-title" style={{ fontSize: '2.6em', textAlign: 'center' }}>Marcador</h1>
      <Scoreboard pairs={players} totals={live.totals} compact={players.length > 6} />
    </div>
  );
}

/* ---------------- Podio ---------------- */
function Podium({ live }: { live: Live }) {
  const players = live.pairs.filter((p) => p.joined || live.totals[p.id]);
  const rows = ranking(players, live.totals);
  const [stage, setStage] = useState(0); // 0..3: reveal 3rd, 2nd, 1st
  useEffect(() => {
    const ids = [setTimeout(() => setStage(1), 1500), setTimeout(() => setStage(2), 4000), setTimeout(() => { sfx.drumroll(2); }, 5200), setTimeout(() => { setStage(3); sfx.fanfare(); }, 7400)];
    return () => ids.forEach(clearTimeout);
  }, []);
  const stats = useMemo(() => {
    const turron = new Map<string, number>();
    let best: { pair: string; round: number; pts: number } | null = null;
    const byRound = new Map<string, number>();
    for (const e of live.scores) {
      if (e.reason?.includes('turrón')) turron.set(e.pair_id, (turron.get(e.pair_id) ?? 0) + e.points / 2);
      const k = `${e.pair_id}|${e.round}`;
      byRound.set(k, (byRound.get(k) ?? 0) + e.points);
    }
    for (const [k, pts] of byRound) {
      const [pair, round] = k.split('|');
      if (!best || pts > best.pts) best = { pair, round: +round, pts };
    }
    const tBest = [...turron.entries()].sort((a, b) => b[1] - a[1])[0];
    return { tBest, best };
  }, [live.scores]);
  const byId = (id: string) => live.pairs.find((p) => p.id === id);
  const order = [rows[1], rows[0], rows[2]];
  const heights = ['22vh', '32vh', '15vh'];
  const revealAt = [2, 3, 1];
  return (
    <div className="center fill">
      {stage >= 3 && <Confetti />}
      <h1 className="tv-title" style={{ fontSize: '2.8em' }}>¡Y los ganadores son…!</h1>
      <div className="podium">
        {order.map((r, i) => r && (
          <div key={r.pair.id} className={'step' + (i === 1 ? ' first' : '')}>
            <AnimatePresence>
              {stage >= revealAt[i] && (
                <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ marginBottom: '1vh' }}>
                  <div style={{ fontSize: i === 1 ? '3em' : '2em' }}>{r.pair.emoji || '🎁'}</div>
                  <div className="display" style={{ fontSize: '1.1em' }}>{r.pair.team_name || r.pair.members}</div>
                  <div className="muted" style={{ fontSize: '0.7em' }}>{r.pair.members}</div>
                  <div className="display gold">{r.total} pts</div>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div className="block" initial={{ height: 0 }} animate={{ height: heights[i] }} transition={{ duration: 1 }}>{[2, 1, 3][i]}</motion.div>
          </div>
        ))}
      </div>
      {stage >= 3 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}
          style={{ display: 'flex', gap: '3vw', marginTop: '3vh', fontSize: '0.8em' }} className="muted">
          {stats.tBest && byId(stats.tBest[0]) && <span>🍯 Mejor turrón: <b className="gold">{byId(stats.tBest[0])!.team_name || byId(stats.tBest[0])!.members}</b> (+{stats.tBest[1]})</span>}
          {stats.best && byId(stats.best.pair) && <span>🚀 Mejor ronda: <b className="gold">{byId(stats.best.pair)!.team_name || byId(stats.best.pair)!.members}</b>, {stats.best.pts} pts en la ronda {stats.best.round}</span>}
        </motion.div>
      )}
    </div>
  );
}
