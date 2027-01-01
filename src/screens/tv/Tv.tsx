import { T } from '../../config/texts';
import { phone } from '../../lib/api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BRAND, IS_FAMILION, SHOW_EN } from '../../config/edition';
import { ROOM, newGame, roomLink } from '../../lib/room';
import { HostGate } from '../../components/RoomGate';
import { MaterialsTv } from '../../components/Materials';
import QRCode from 'qrcode';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useWakeLock } from '../../lib/wakeLock';
import { useLive, type Live } from '../../lib/live';
import { getPin, useRoundData, type RoundData } from '../../lib/hostData';
import { useCountdown } from '../../lib/clock';
import { isMuted, setMuted, sfx } from '../../lib/sound';
import { boost, difficultyName, isFriends } from '../../lib/mode';
import { roundCfg } from '../../config/rounds';
import type { Game, Pair } from '../../logic/types';
import { Curtain, Knit, PairTag, Snow, TimerRing, Tri } from '../../components/common';
import { PinGate } from '../../components/PinGate';
import { R1, R2, R3, R4, R5, R7 } from './rounds';
import { LittleNotice } from './little';
import { LITTLE_STEP } from '../../logic/flow';
import { R6 } from './race';
import { useFollowHost, usePlayAgain } from '../../lib/rematch';
import { gameOver } from '../../logic/rematch';
import { markSeen } from '../../logic/seen';
import { noPresenter } from '../../logic/players';
import { Director, ReadyRow } from './director';
import { Ceremony, ScoresReveal, useThinkingMusic } from './show';

export const joinUrl = () => (IS_FAMILION ? roomLink('jugar') : `${location.origin}${location.pathname}#/jugar`);

/**
 * True when this screen draws at about 30 fps (Chrome's Energy Saver on battery, a 30 Hz output…).
 * Measured briefly, 90 frames, when the page opens and each time it comes back to the front.
 */
function useSlowDisplay() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let raf = 0, last = 0;
    const iv: number[] = [];
    const measure = () => {
      cancelAnimationFrame(raf); iv.length = 0; last = 0;
      const step = (t: number) => {
        if (last) iv.push(t - last);
        last = t;
        if (iv.length < 90) { raf = requestAnimationFrame(step); return; }
        const med = iv.slice(20).sort((a, b) => a - b)[35];
        setSlow(med > 27);
      };
      raf = requestAnimationFrame(step);
    };
    const t0 = setTimeout(measure, 3000);
    const onVis = () => { if (document.visibilityState === 'visible') setTimeout(measure, 1500); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(t0); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  return slow;
}

export default function Tv() {
  const [pin, setPinS] = useState(getPin());
  const live = useLive();
  useWakeLock(true); // a laptop on the TV must not dim or sleep mid-game
  const g = live.game;
  const data = useRoundData(pin, g?.round ?? 0, live.answersVersion);
  const [muted, setM] = useState(isMuted());
  const slowTv = useSlowDisplay();
  const moving = useFollowHost(g, pin, 'tv');
  useTvSounds(g);
  useThinkingMusic(g);
  // Familion: remember what has been on screen, so the next game on this TV gets other questions.
  const shown = g && (g.phase === 'play' || g.phase === 'reveal') ? data.items.find((i) => i.round === g.round && i.idx === g.item)?.meta?.ref : undefined;
  useEffect(() => { if (IS_FAMILION) markSeen(localStorage, shown); }, [shown]);

  if (!pin) return IS_FAMILION ? <HostGate route="tv" onOk={setPinS} /> : <PinGate title="Pantalla de la TV" onOk={setPinS} />;
  if (!g) return <div className="tv center"><Snow /><p className="display" style={{ fontSize: '2em' }}>Conectando…</p></div>;

  const cfg = roundCfg(g.round);
  const players = live.pairs.filter((p) => p.joined);
  const boss = noPresenter(g) ? players.find((p) => p.id === g.controller) : undefined;

  return (
    <MotionConfig reducedMotion="user">
    <div className="tv">
      <Snow />
      <Knit />
      <Curtain k={`${g.round}`} />
      {noPresenter(g) && <Director g={g} live={live} data={data} pin={pin} />}
      <main className="tv-stage">
        <AnimatePresence mode="wait">
          <motion.div key={`${g.round}-${g.phase}-${g.round === 3 || g.round === 7 ? 'x' : g.item}-${g.round === 5 || g.round === 1 ? g.step : ''}`}
            // Quick exit (opacity only), then the new screen eases in: ~0.45 s in total instead of 0.7 s.
            initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <Stage g={g} live={live} data={data} />
          </motion.div>
        </AnimatePresence>
      </main>
      {IS_FAMILION && gameOver(g) && <EndButtons pin={pin} moving={moving} boss={boss} />}
      <footer className="tv-foot">
        {cfg && <span className="round-name">Ronda {g.round} · {cfg.name.es}</span>}
        {g.round === 0 && <span className="round-name">{BRAND}{ROOM ? ` · Código ${ROOM}` : ''}{IS_FAMILION && g.mode ? ` · ${isFriends() ? 'Amigos' : 'Familia'} · ${difficultyName(g.difficulty)}` : ''}</span>}
        {g.round === 8 && <span className="round-name">¡Final!</span>}
        <span>{players.length} {IS_FAMILION ? 'jugadores' : 'parejas'} conectad{IS_FAMILION ? 'os' : 'as'}</span>
        {boss && g.round > 0 && <span>🎮 {boss.team_name ?? boss.members}</span>}
        {!live.online && <span style={{ color: 'var(--gold-2)' }}>Reconectando…</span>}
        {slowTv && g.round !== 6 && <span className="gold" role="status">⚠️ La tele va a unos 30 fps: enchufa el cargador y quita el Ahorro de energía de Chrome</span>}
        <span className="spacer" />
        <button className="btn ghost small" onClick={() => { setMuted(!muted); setM(!muted); }}>
          {muted ? 'Activar sonido' : 'Silenciar'}
        </button>
        <button className="btn ghost small" onClick={() => document.documentElement.requestFullscreen?.()}>Pantalla completa</button>
      </footer>
      <Knit />
    </div>
    </MotionConfig>
  );
}

/** After the goodbye: another game with the same people, or back to the start. */
function EndButtons({ pin, moving, boss }: { pin: string; moving: boolean; boss?: Pair }) {
  const { again, busy, err } = usePlayAgain(pin);
  const wait = busy || moving;
  return (
    <div className="end-buttons">
      <div className="rowx">
        <button className="btn" onClick={again} disabled={wait}>{wait ? 'Preparando la partida…' : '🔁 Volver a jugar'}</button>
        <button className="btn ghost" onClick={newGame} disabled={wait}>✨ Nueva partida</button>
      </div>
      <p className="muted" role="status">
        {err || (moving ? 'Los móviles pasan solos a la nueva partida.'
          : `«Volver a jugar»: los mismos jugadores, modo y nivel, con otras preguntas.${boss ? ` También desde el móvil de ${boss.team_name ?? boss.members}.` : ''}`)}
      </p>
    </div>
  );
}

function Stage({ g, live, data }: { g: Game; live: Live; data: RoundData }) {
  if (g.round === 0) return <Lobby g={g} live={live} />;
  if (g.round === 8) return <Ceremony g={g} live={live} />;
  if (g.phase === 'intro') return <RoundIntro g={g} live={live} />;
  if (g.phase === 'scores') return <Scores g={g} live={live} />;
  const props = { g, live, data };
  switch (g.round) {
    case 1: return g.phase === 'play' && g.step === LITTLE_STEP ? <LittleNotice g={g} /> : <R1 {...props} />;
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
    if (g.round !== p.round) { if (g.round !== 8) sfx.whoosh(); return; }
    if (g.phase !== p.phase) {
      if (g.phase === 'reveal') sfx.bell();
      if (g.phase === 'play') sfx.pop();
      if (g.phase === 'scores') sfx.drumroll(1.4);
      return;
    }
    if (g.lobby_stage !== p.lobby_stage && g.lobby_stage === 'draw') sfx.drumroll(1.4);
    if (g.step !== p.step && g.phase === 'reveal' && g.round !== 3) sfx.pop();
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

/** Familion lobby: everyone opens the voting page now, so round 3 starts with it ready on every phone. */
function VoteQr() {
  const [qr, setQr] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    const tick = () => phone.lobbyVoters().then((x) => setN(x ?? 0)).catch(() => {});
    tick();
    const t = setInterval(tick, 3000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    QRCode.toDataURL(roomLink('votar'), { margin: 0, width: 360, color: { dark: '#0e3a2c', light: '#fbf6ec' } }).then(setQr);
  }, []);
  return (
    <div className="rowx" style={{ marginTop: '3vh', gap: '1.2em', alignItems: 'center', flexWrap: 'nowrap' }}>
      {qr && <img src={qr} alt="Código QR para votar" style={{ width: '15vh', height: '15vh', borderRadius: 10, background: '#fbf6ec', padding: 8, flexShrink: 0 }} />}
      <div style={{ fontSize: '0.95em' }}>
        <b className="gold">Encuesta secreta, antes de empezar:</b><br />
        desde el botón de tu móvil (o escaneando este código) contesta las preguntas.<br />
        <span className="sub" style={{ fontSize: '0.85em' }}>Secret survey before we start: answer it from your phone or scan this code.</span><br />
        <span className="counter"><b>{n}</b> {n === 1 ? 'persona ha' : 'personas han'} contestado</span>
      </div>
    </div>
  );
}

/** Familion: small QR that gives the presenter's phone the room key (the remote control). */
function PresenterQr() {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(roomLink('panel', `&k=${encodeURIComponent(getPin())}`), { margin: 0, width: 300, color: { dark: '#0e3a2c', light: '#fbf6ec' } }).then(setQr);
  }, []);
  return (
    <div className="rowx" style={{ marginTop: '2vh', gap: '1em', alignItems: 'center', fontSize: '0.8em' }}>
      {qr && <img src={qr} alt="Código QR del mando del presentador" style={{ width: '9vh', height: '9vh', borderRadius: 8, background: '#fbf6ec', padding: 6 }} />}
      <span className="muted" style={{ textAlign: 'left' }}>Mando del presentador:<br />escanéalo solo tú</span>
    </div>
  );
}

/** Without a presenter: who carries the remote (the first to join, until they pass it on). */
function RemoteNote({ g, joined }: { g: Game; joined: Pair[] }) {
  const boss = joined.find((p) => p.id === g.controller);
  return (
    <p style={{ margin: '2vh 0 0', fontSize: '0.85em', maxWidth: '26em' }}>
      {boss ? <>🎮 <PairTag pair={boss} /> lleva el mando.<br /><span className="muted">Cuando estéis todos, empieza la partida desde su móvil.</span></>
        : <>🎮 Jugáis todos, sin presentador.<br /><span className="muted">El primero que entre lleva el mando. Luego puede pasárselo a otro.</span></>}
    </p>
  );
}

/* ---------------- Bienvenida ---------------- */
export function Lobby({ g, live }: { g: Game; live: Live }) {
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
        {SHOW_EN && <p className="muted">Let the game begin!</p>}
      </div>
    );
  }

  return (
    <div className="lobby-grid">
      <div>
        <h1 className="tv-title">{IS_FAMILION ? BRAND : <>Juego de<br />Navidad</>}</h1>
        <p style={{ fontSize: '1.2em', marginTop: '3vh' }}>{IS_FAMILION ? 'Cada uno con su móvil: escanea el código y escribe tu nombre.' : 'Una persona de cada pareja: escanead el código con el móvil.'}</p>
        {SHOW_EN && <p className="sub">{IS_FAMILION ? 'Everyone on their own phone: scan the code and type your name.' : 'One person per pair: scan the code with your phone.'}</p>}
        {IS_FAMILION && <VoteQr />}
        <p className="counter" style={{ marginTop: '2vh' }}><b>{joined.length}</b> de {live.pairs.length} {IS_FAMILION ? 'jugadores' : 'parejas'} dentro</p>
        <div className="tag-cloud" style={{ marginTop: '1.5vh', ...(IS_FAMILION && joined.length > 4 ? { fontSize: '0.75em' } : {}) }}>
          <AnimatePresence>
            {joined.map((p) => (
              <motion.span key={p.id} initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                <PairTag pair={p} />
              </motion.span>
            ))}
          </AnimatePresence>
        </div>

      </div>
      <div className="center">
        <div className="qr-card">{qr && <img src={qr} alt="Código QR para unirse al juego" />}</div>
        {IS_FAMILION ? (
          <>
            <p style={{ fontSize: '1.4em', margin: '2vh 0 0' }}>Código: <b className="gold" style={{ letterSpacing: '0.2em' }}>{ROOM}</b></p>
            {noPresenter(g) ? <RemoteNote g={g} joined={joined} /> : <PresenterQr />}
            <MaterialsTv pin={getPin()} />
          </>
        ) : <p className="muted" style={{ fontSize: '0.7em', marginTop: '2vh', wordBreak: 'break-all' }}>{joinUrl()}</p>}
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
      <h1 className="tv-title" style={{ fontSize: '2.6em' }}>{T.tvDrawTitle}</h1>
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
export function RoundIntro({ g, live }: { g: Game; live: Live }) {
  const cfg = roundCfg(g.round)!;
  const turrons = live.pairs.filter((p) => p.turron_round === g.round);
  const lead = g.round === 4 ? 'ca' : 'es';
  return (
    <div className={'center fill round-card' + (noPresenter(g) ? ' with-ready' : '')}>
      <motion.div className="round-num" initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 140, damping: 12, delay: 0.5 }}>{g.round}</motion.div>
      <h1 className="tv-title" style={{ marginTop: '1vh' }}><Tri t={cfg.name} lead={lead} /></h1>
      <p style={{ fontSize: '1.1em', margin: '1.5vh 0 0' }} className="muted"><Tri t={cfg.tagline} lead={lead} /></p>
      <ul className="rules">
        {cfg.rules.map((r, i) => (
          <motion.li key={i} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1 + i * 0.25 }}>
            {r.es}{SHOW_EN && <span className="sub" style={{ display: 'block', fontSize: '0.75em' }}>{r.en}</span>}
          </motion.li>
        ))}
      </ul>
      {g.round <= 6 && (
        <div style={{ marginTop: '3vh', display: 'flex', alignItems: 'center', gap: '0.8em', flexWrap: 'wrap', justifyContent: 'center' }}>
          <span className="gold">{boost().icon} {boost().es}: {IS_FAMILION ? 'actívalo' : 'activadlo'} ahora en el móvil para doblar los puntos de esta ronda.<span className="sub" style={{ display: 'block', fontSize: '0.8em', textAlign: 'center' }}>{boost().en}: use it now on your phone to double this round’s points.</span></span>
          {turrons.map((p) => (
            <motion.span key={p.id} initial={{ scale: 0 }} animate={{ scale: 1 }}><PairTag pair={p} /></motion.span>
          ))}
        </div>
      )}
      {noPresenter(g) && <ReadyRow g={g} live={live} />}
    </div>
  );
}

/* ---------------- Marcador ---------------- */
function Scores({ g, live }: { g: Game; live: Live }) {
  if (g.scoreboard_hidden) {
    return (
      <div className="center fill" style={{ gap: '2vh' }}>
        <div style={{ fontSize: '5em' }}>🤫</div>
        <h1 className="tv-title" style={{ fontSize: '2.6em' }}>Marcador secreto</h1>
        <p>Hasta el final no se sabe quién gana.</p>
        {SHOW_EN && <p className="sub">The scoreboard stays secret until the end.</p>}
      </div>
    );
  }
  return <ScoresReveal g={g} live={live} />;
}

