import { useEffect, useRef, useState } from 'react';
import { RACE_SECONDS } from '../../config/horses';
import { phone, reasonText, type RemoteAction } from '../../lib/api';
import { serverNow, useCountdown } from '../../lib/clock';
import { broadcastGame, type Live } from '../../lib/live';
import { ROOM } from '../../lib/room';
import { expectOf, isPaused, isPreparing, readyKey, remoteLabel, screenKey } from '../../logic/players';
import { gameOver } from '../../logic/rematch';
import type { Game, Pair } from '../../logic/types';

interface P { g: Game; live: Live; me: Pair; token: string; toast: (s: string) => void }

/**
 * Familion without a presenter: the remote, at the bottom of the phone of the player who carries it.
 * It only sends orders (the TV carries them out), so this phone never holds an answer the others do not see.
 */
export function RemoteBar({ g, live, me, token, toast }: P) {
  const [more, setMore] = useState<'' | 'menu' | 'give' | 'codes'>('');
  const [sure, setSure] = useState('');
  const [waiting, setWaiting] = useState('');
  const [codes, setCodes] = useState<{ id: string; code: string }[] | null>(null);
  const [voters, setVoters] = useState<number | null>(null);
  const key = screenKey(g);
  const paused = isPaused(g), preparing = isPreparing(g);
  const left = useCountdown(g.timer_ends_at);
  const running = left !== null && left > 0;
  const players = live.pairs.filter((p) => p.joined);
  const others = players.filter((p) => p.id !== me.id);
  const performer = preparing ? players.find((p) => p.id === g.drawer_pair) : undefined;

  useEffect(() => { setSure(''); setMore(''); }, [key]);
  // «next» and «skip» are carried out by the TV: if nothing moves, say so instead of leaving a dead button.
  const stamp = `${key}|${g.timer_ends_at}`;
  const seen = useRef(stamp);
  seen.current = stamp;
  useEffect(() => { setWaiting(''); }, [stamp]);
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => { setWaiting(''); toast('La tele no responde. ¿Sigue abierta?'); }, 6000);
    return () => clearTimeout(id);
  }, [waiting, toast]);

  useEffect(() => {
    if (g.round !== 0) return;
    const tick = () => phone.lobbyVoters().then((n) => setVoters(n ?? 0)).catch(() => {});
    tick();
    const id = setInterval(tick, 4000);
    return () => clearInterval(id);
  }, [g.round]);
  useEffect(() => {
    if (more === 'codes') phone.remoteCodes(token).then(setCodes).catch(() => setCodes([]));
  }, [more, token, players.length]);

  // The race runs on the TV for a minute: its results wait for the finish line.
  const raceStart = g.round === 6 && g.phase === 'play' && g.step === 2 ? g.race?.started_at : undefined;
  const [racing, setRacing] = useState(false);
  useEffect(() => {
    if (!raceStart) { setRacing(false); return; }
    const ms = Date.parse(raceStart) + (RACE_SECONDS + 3) * 1000 - serverNow();
    setRacing(ms > 0);
    const id = setTimeout(() => setRacing(false), Math.max(0, ms));
    return () => clearTimeout(id);
  }, [raceStart]);

  const send = async (action: RemoteAction, to?: string) => {
    const order = action === 'next' || action === 'skip' || action === 'again';
    if (order) setWaiting(seen.current);
    try {
      const r = await phone.remote(token, action, expectOf(g), to);
      if (r.ok && r.game) broadcastGame(r.game, true);
      else { setWaiting(''); toast(reasonText(r.reason)); }
    } catch { setWaiting(''); toast(reasonText()); }
  };
  /** Things that cannot be taken back ask for a second tap. */
  const twice = (action: 'next' | 'skip' | 'again', label: string, size = ' small') => (
    <button className={`btn${size} ` + (sure === action ? 'red' : size ? 'ghost' : '')} disabled={!!waiting}
      onClick={() => { if (sure === action) { setSure(''); void send(action); } else setSure(action); }}>
      {sure === action ? '¿Seguro? Toca otra vez' : label}
    </button>
  );

  const main = remoteLabel(g, players.length);
  const notReady = g.phase === 'intro' && g.round >= 1 && g.round <= 7 ? players.filter((p) => p.ready_key !== readyKey(g)).length : 0;
  const open = g.phase === 'play' && g.round >= 1 && g.round <= 7;
  const clock = open && (paused || running);
  // The drawing pad needs the whole phone (and it does not scroll under the finger): the remote goes after it.
  const drawing = g.round === 4 && g.phase === 'play' && g.drawer_pair === me.id && !paused && !preparing;
  return (
    <aside className={'remote' + (drawing ? ' below' : '')} aria-label="Mando de la partida">
      <div className="remote-head">
        <span aria-hidden>🎮</span>
        {/* While a question is open the clock buttons take the title's place: one row, so it covers as little as possible. */}
        {clock ? (
          <>
            <button className={'btn small' + (paused ? '' : ' ghost')} style={{ flex: 1 }} onClick={() => send(paused ? 'resume' : 'pause')}>{paused ? '▶ Seguir' : '⏸ Parar el reloj'}</button>
            {!paused && <button className="btn ghost small" onClick={() => send('more')}>+15 s</button>}
          </>
        ) : <><b>Llevas el mando</b><span className="spacer" /></>}
        <button className="btn ghost small" aria-expanded={!!more} onClick={() => setMore(more ? '' : 'menu')}>{more ? 'Cerrar' : 'Más'}</button>
      </div>
      {g.round === 0 && (
        <p className="muted">{players.length < 2 ? 'Espera a que entre alguien más.' : voters === null ? `${players.length} jugadores dentro.` : `${players.length} jugadores dentro. ${voters} ${voters === 1 ? 'ha' : 'han'} contestado la encuesta.`}</p>
      )}
      {performer && <p className="muted">El reloj arranca cuando {performer.id === me.id ? 'pulses' : `${performer.team_name ?? performer.members} pulse`} «Estoy listo».</p>}
      {main && !(g.phase === 'intro' && notReady === 0 && g.round >= 1 && g.round <= 7) && (
        <button className={'btn' + (notReady ? ' ghost' : '')} disabled={!!waiting || racing} onClick={() => send('next')}>
          {waiting ? 'Un momento…' : racing ? 'La carrera está en marcha…' : notReady ? `${main} (${notReady === 1 ? 'falta 1' : `faltan ${notReady}`})` : main}
        </button>
      )}
      {/* It takes the place of «Despedida»: a second tap, so a double tap there does not start a game. */}
      {gameOver(g) && !g.next_room && twice('again', waiting ? 'Un momento…' : '🔁 Volver a jugar', '')}
      {more === 'menu' && (
        <div className="remote-menu">
          {open && g.round !== 6 && twice('skip', 'Saltar esta pregunta')}
          {open && !(g.round === 6 && g.step === 2) && !preparing && twice('next', 'Cerrar ya, sin esperar')}
          {others.length > 0 && <button className="btn ghost small" onClick={() => setMore('give')}>Pasar el mando a otro</button>}
          {others.length > 0 && <button className="btn ghost small" onClick={() => setMore('codes')}>Alguien ha cambiado de móvil</button>}
          {!others.length && <p className="muted">Cuando entre más gente, podrás pasarle el mando a otro.</p>}
        </div>
      )}
      {more === 'give' && (
        <div className="pick-list">
          <b>¿Quién lleva el mando?</b>
          {others.map((p) => <button key={p.id} className="pick" onClick={() => { setMore(''); void send('give', p.id); }}>{p.emoji} {p.team_name ?? p.members}</button>)}
        </div>
      )}
      {more === 'codes' && (
        <div>
          <p className="muted">En el móvil nuevo: código {ROOM}, «Ya estaba dentro», su nombre y estas 4 letras.</p>
          <table className="tbl"><tbody>
            {(codes ?? []).map((c) => { const p = live.pairs.find((x) => x.id === c.id); return p && <tr key={c.id}><td>{p.emoji} {p.team_name ?? p.members}</td><td><code style={{ letterSpacing: '0.2em' }}>{c.code}</code></td></tr>; })}
          </tbody></table>
        </div>
      )}
    </aside>
  );
}

/** «Listo» at the start of a round, and for whoever hums or draws. */
export function ReadyButton({ g, me, token, toast, refresh, label, done }: P & { refresh: () => void; label: string; done: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const isReady = me.ready_key === readyKey(g);
  if (isReady) return <p className="ready-done" role="status">{done}</p>;
  return (
    <button className="btn ready" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const r = await phone.ready(token); if (!r.ok) toast(reasonText(r.reason)); else navigator.vibrate?.(40); } catch { toast(reasonText()); }
      setBusy(false); refresh();
    }}>{label}</button>
  );
}
