import { isFriends } from '../../lib/mode';
import { T } from '../../config/texts';
import { useState } from 'react';
import Guide from './Guide';
import { IS_FAMILION } from '../../config/edition';
import { roomLink } from '../../lib/room';
import { HostGate } from '../../components/RoomGate';
import { useLive, type Live } from '../../lib/live';
import { getPin, setPin, useHostPairs, useRoundData, type RoundData } from '../../lib/hostData';
import { host } from '../../lib/api';
import { ROUNDS, roundCfg } from '../../config/rounds';
import { nextLabel, skipChallenge } from '../../logic/flow';
import { noPresenter } from '../../logic/players';
import { MaterialsChecklist } from '../../components/Materials';
import type { Game, HostPair } from '../../logic/types';
import { Knit, PairTag } from '../../components/common';
import { PinGate } from '../../components/PinGate';
import { useAutoScore } from './autoscore';
import { useBots } from './bots';
import { RoundHelper } from './helpers';
import { SurveyTab } from './survey';
import { useFollowHost, usePlayAgain } from '../../lib/rematch';
import { gameOver } from '../../logic/rematch';
import { useShow } from './useShow';

export default function Panel() {
  const [pin, setPinS] = useState(getPin());
  const live = useLive();
  const g = live.game;
  const data = useRoundData(pin, g?.round ?? 0, live.answersVersion);
  const [hostPairs, reloadPairs] = useHostPairs(pin, live.pairs.map((p) => `${p.id}${p.joined}${p.team_name}${p.turron_round}`).join());
  const [tab, setTab] = useState<'live' | 'pairs' | 'survey' | 'settings' | 'guide'>('live');
  const [bots, setBots] = useState(false);
  useFollowHost(g, pin, 'panel');
  const mine = !noPresenter(g); // without a presenter the TV runs the show, and nobody sees the answers here
  useAutoScore(mine ? pin : '', g, live, data);
  useBots(bots, g, hostPairs, data);

  if (!pin) return IS_FAMILION ? <HostGate route="panel" onOk={setPinS} /> : <PinGate title="Panel del presentador" onOk={setPinS} />;
  if (!mine) return (
    <>
      <Knit thin />
      <div className="home">
        <h1 className="display" style={{ margin: 0 }}>Sin presentador</h1>
        <p style={{ margin: 0 }}>En esta partida jugáis todos: la tele lleva el juego y un jugador tiene el mando en su móvil.</p>
        <a className="btn" href={roomLink('jugar')}>Entrar a jugar</a>
      </div>
    </>
  );
  return (
    <>
      <Knit thin />
      <div className="panel">
        <div className="panel-top">
          <h1 className="display" style={{ margin: 0, fontSize: '1.6em' }}>Panel</h1>
          <nav className="tabs">
            <button className={tab === 'live' ? 'on' : ''} onClick={() => setTab('live')}>Directo</button>
            <button className={tab === 'pairs' ? 'on' : ''} onClick={() => setTab('pairs')}>{T.playersTab}</button>
            <button className={tab === 'survey' ? 'on' : ''} onClick={() => setTab('survey')}>Encuesta</button>
            <button className={tab === 'settings' ? 'on' : ''} onClick={() => setTab('settings')}>Ajustes</button>
            {IS_FAMILION && <button className={tab === 'guide' ? 'on' : ''} onClick={() => setTab('guide')}>Guía</button>}
          </nav>
          <span className="spacer" />
          <span className="muted">{live.online ? '● En directo' : '○ Reconectando…'}</span>
        </div>
        {!g ? <p>Conectando…</p> : tab === 'live' ? (
          <Live_ g={g} live={live} data={data} pin={pin} hostPairs={hostPairs} bots={bots} setBots={setBots} />
        ) : tab === 'pairs' ? (
          <Pairs pin={pin} hostPairs={hostPairs} reload={reloadPairs} g={g} />
        ) : tab === 'survey' ? (
          <SurveyTab pin={pin} g={g} />
        ) : tab === 'guide' ? (
          <Guide />
        ) : (
          <Settings pin={pin} onLogout={() => { setPin(''); setPinS(''); }} />
        )}
      </div>
    </>
  );
}

function Live_({ g, live, data, pin, hostPairs, bots, setBots }: {
  g: Game; live: Live; data: RoundData; pin: string; hostPairs: HostPair[]; bots: boolean; setBots: (b: boolean) => void;
}) {
  const { ctx, set, next, busy, err, left, needsItems, joined } = useShow(g, live, data, pin);
  const rematch = usePlayAgain(pin);
  const cfg = roundCfg(g.round);
  const phaseName = { intro: 'presentación', play: 'jugando', reveal: 'revelando', scores: 'marcador' }[g.phase];

  return (
    <div className="grid2">
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9em' }}>
        <div className="state-line">
          {g.round === 0 ? <b>Bienvenida</b> : g.round === 8 ? <b>Podio final</b> : <b>Ronda {g.round}: {cfg?.name.es}</b>}
          {g.round >= 1 && g.round <= 7 && <span className="muted"> · {phaseName}{g.phase === 'play' || g.phase === 'reveal' ? ` · ${g.item + 1}/${ctx.itemsCount(g.round)}` : ''}{g.step ? ` · paso ${g.step}` : ''}</span>}
          {left !== null && <span className="gold"> · {Math.ceil(left)} s</span>}
        </div>
        {g.round === 0 && (
          <div className="rowx">
            <span className="muted">Pantalla de la TV:</span>
            {(['qr', 'draw', 'ready'] as const).map((s) => (
              <button key={s} className={'chip' + (g.lobby_stage === s ? ' on' : '')} onClick={() => set({ lobby_stage: s })}>
                {{ qr: 'QR para unirse', draw: T.lobbyDraw, ready: '¡Listos!' }[s]}
              </button>
            ))}
          </div>
        )}
        <button className="btn next-btn" disabled={!next || busy || needsItems} onClick={() => next && set(next)}>
          {needsItems ? 'Cargando preguntas…' : nextLabel(g, ctx)}
        </button>
        {IS_FAMILION && gameOver(g) && (
          <>
            <button className="btn" disabled={rematch.busy || !!g.next_room} onClick={rematch.again}>{rematch.busy || g.next_room ? 'Preparando la partida…' : '🔁 Volver a jugar'}</button>
            <p className="muted" style={{ margin: 0 }}>Los mismos jugadores, modo y nivel, con otras preguntas. Para cambiar algo, pulsa «Nueva partida» en la tele.</p>
            {rematch.err && <p role="alert" className="gold" style={{ margin: 0 }}>{rematch.err}</p>}
          </>
        )}
        {err && <p role="alert" className="gold" style={{ margin: 0 }}>{err}</p>}
        {g.round >= 1 && g.round <= 7 && g.phase === 'play' && (
          <div className="rowx">
            {g.round === 2 && !ctx.isHum?.(g.item) && <button className="btn red" onClick={() => set({ timer_seconds: 60 })}>Arrancar 60 s</button>}
            {g.round === 2 && !ctx.isHum?.(g.item) && left === null && <button className="btn ghost small" onClick={() => { const p = skipChallenge(g, ctx); if (p && confirm('¿Saltar este reto? No da puntos a nadie.')) set(p); }}>Saltar reto (falta material)</button>}
            <button className="btn ghost small" disabled={left === null} onClick={() => set({ timer_add: 15 })}>+15 s</button>
            <button className="btn ghost small" disabled={left === null} onClick={() => set({ timer_stop: true })}>Parar reloj</button>
          </div>
        )}
        <div className="rowx">
          <button className="btn ghost small" onClick={() => set({ scoreboard_hidden: !g.scoreboard_hidden })}>
            {g.scoreboard_hidden ? 'Enseñar marcador' : 'Ocultar marcador'}
          </button>
          <button className="btn ghost small" onClick={() => host.undo(pin)}>Deshacer último punto</button>
        </div>
        <div>
          <div className="muted" style={{ fontSize: '0.9em', marginBottom: '0.3em' }}>Saltar rondas (versión corta):</div>
          <div className="rowx">
            {ROUNDS.map((r) => {
              const on = g.skipped.includes(r.n);
              return (
                <button key={r.n} className={'chip' + (on ? ' on' : '')} aria-pressed={on} title={r.name.es}
                  onClick={() => set({ skipped: on ? g.skipped.filter((x) => x !== r.n) : [...g.skipped, r.n] })}>
                  {r.n} {on ? 'saltada' : ''}
                </button>
              );
            })}
          </div>
        </div>
        <label className="rowx" style={{ fontSize: '0.9em' }}>
          <input type="checkbox" checked={bots} onChange={(e) => setBots(e.target.checked)} />
          {T.botsPlayAlone}
        </label>
        <div>
          <div className="muted" style={{ fontSize: '0.9em', marginBottom: '0.3em' }}>Puntos del jurado:</div>
          <table className="tbl"><tbody>
            {joined.map((p) => (
              <tr key={p.id}>
                <td><PairTag pair={p} /></td>
                <td style={{ textAlign: 'right' }}><b>{live.totals[p.id] ?? 0}</b></td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <button className="btn ghost small" onClick={() => host.setScores(pin, `jury:${Date.now()}`, [{ pair_id: p.id, round: Math.max(0, g.round), points: -100, reason: 'Jurado' }])}>−100</button>{' '}
                  <button className="btn small" onClick={() => host.setScores(pin, `jury:${Date.now()}`, [{ pair_id: p.id, round: Math.max(0, g.round), points: 100, reason: 'Jurado' }])}>+100</button>
                </td>
              </tr>
            ))}
          </tbody></table>
        </div>
      </section>
      <section className="card">
        {g.round === 0 ? <><LobbyHelp live={live} hostPairs={hostPairs} /><MaterialsChecklist pin={pin} /></> :
          g.round === 8 ? <p>{g.step < 5 ? (IS_FAMILION ? 'Ceremonia final: pulsa el botón para desvelar cada puesto. Deja unos segundos de redoble antes de cada uno.' : 'Ceremonia final: pulsad el botón para desvelar cada puesto. Dejad unos segundos de redoble antes de cada uno.') : isFriends() ? 'Fin del juego. ¡Gracias por jugar!' : 'Fin del juego. ¡Feliz Navidad!'}</p> :
            <RoundHelper g={g} live={live} data={data} pin={pin} ctx={ctx} />}
      </section>
    </div>
  );
}

function LobbyHelp({ live, hostPairs }: { live: Live; hostPairs: HostPair[] }) {
  return (
    <>
      <h2 className="display" style={{ marginTop: 0 }}>{IS_FAMILION ? 'Jugadores' : 'Parejas'}</h2>
      <p className="muted">{IS_FAMILION ? 'Si alguien cambia de móvil, dale su código de 4 letras.' : 'Si una pareja cambia de móvil, dadle su código de 4 letras.'}</p>
      <table className="tbl"><tbody>
        {hostPairs.map((p) => {
          const lp = live.pairs.find((x) => x.id === p.id) ?? p;
          return (
            <tr key={p.id}>
              <td>{lp.team_name ? <PairTag pair={lp} /> : p.members}</td>
              <td className="muted">{p.members}</td>
              <td>{lp.joined ? '✓ dentro' : 'esperando'}</td>
              <td><code style={{ letterSpacing: '0.2em' }}>{p.join_code}</code></td>
            </tr>
          );
        })}
      </tbody></table>
    </>
  );
}

function Pairs({ pin, hostPairs, reload, g }: { pin: string; hostPairs: HostPair[]; reload: () => void; g: Game }) {
  const [rows, setRows] = useState<{ id?: string; members: string; is_bot?: boolean }[] | null>(null);
  const list = rows ?? hostPairs.map((p) => ({ id: p.id, members: p.members, is_bot: p.is_bot }));
  const [msg, setMsg] = useState('');
  const save = async (l = list) => {
    const clean = l.filter((r) => r.members.trim()).map((r, i) => ({ ...r, members: r.members.trim(), slot: i }));
    await host.savePairs(pin, clean);
    setRows(null); reload(); setMsg(T.playersSaved); setTimeout(() => setMsg(''), 2000);
  };
  const edit = (i: number, v: string) => setRows(list.map((r, j) => (j === i ? { ...r, members: v } : r)));
  const move = (i: number, d: number) => {
    const l = [...list]; const j = i + d; if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; setRows(l);
  };
  const started = g.round > 0;
  return (
    <section className="card">
      <h2 className="display" style={{ marginTop: 0 }}>{T.playersTitle} ({list.length})</h2>
      <p className="muted">{T.playersHelp}</p>
      {started && <p className="gold">{T.playersStarted}</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5em' }}>
        {list.map((r, i) => (
          <div key={r.id ?? `n${i}`} className="rowx">
            <span className="order-badge">{i + 1}</span>
            <input className="field" style={{ flex: 1 }} value={r.members} onChange={(e) => edit(i, e.target.value)} aria-label={T.playerLabel(i + 1)} />
            {r.is_bot && <span className="chip">prueba</span>}
            <button className="btn ghost small" onClick={() => move(i, -1)} aria-label="Subir">↑</button>
            <button className="btn ghost small" onClick={() => move(i, 1)} aria-label="Bajar">↓</button>
            <button className="btn ghost small" onClick={() => setRows(list.filter((_, j) => j !== i))} aria-label="Quitar">✕</button>
          </div>
        ))}
      </div>
      <div className="rowx" style={{ marginTop: '1em' }}>
        <button className="btn ghost" disabled={list.length >= 8} onClick={() => setRows([...list, { members: '' }])}>{T.addPlayer}</button>
        <button className="btn" onClick={() => save()}>{T.savePlayers}</button>
        {msg && <span className="gold">{msg}</span>}
      </div>
      <hr style={{ borderColor: 'var(--line)', margin: '1.5em 0' }} />
      <h3>{T.botsTitle}</h3>
      <p className="muted">{T.botsHelp}</p>
      <div className="rowx">
        <button className="btn ghost" disabled={list.length >= 8} onClick={() => {
          const bots = list.filter((r) => r.is_bot).length;
          const add = Math.min(3, 8 - list.length);
          save([...list, ...Array.from({ length: add }, (_, i) => ({ members: `Prueba ${bots + i + 1}`, is_bot: true }))]);
        }}>
          {T.addBots}
        </button>
        <button className="btn ghost" onClick={() => save(list.filter((r) => !r.is_bot))}>{T.removeBots}</button>
      </div>
    </section>
  );
}

function Settings({ pin, onLogout }: { pin: string; onLogout: () => void }) {
  const [np, setNp] = useState('');
  const [msg, setMsg] = useState('');
  const base = `${location.origin}${location.pathname}`;
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1em' }}>
      <div>
        <h3 style={{ marginTop: 0 }}>Enlaces</h3>
        {IS_FAMILION ? (
          // The TV needs the room's key: this link carries it, so the TV can be opened on another computer.
          <p>Tele: <a className="gold" href={roomLink('tv', `&k=${encodeURIComponent(pin)}`)} target="_blank">abrir la tele en este u otro ordenador</a><br />
            <span className="muted" style={{ fontSize: '0.85em' }}>Este enlace da el control de la partida: no lo mandes a los jugadores.</span></p>
        ) : (
          <p>TV: <a className="gold" href={`${base}#/tv`} target="_blank">{base}#/tv</a></p>
        )}
        <p>Jugadores: <a className="gold" href={IS_FAMILION ? roomLink('jugar') : `${base}#/jugar`} target="_blank">{IS_FAMILION ? roomLink('jugar') : `${base}#/jugar`}</a></p>
        <p>Encuesta: <a className="gold" href={IS_FAMILION ? roomLink('encuesta') : `${base}#/encuesta`} target="_blank">{IS_FAMILION ? roomLink('encuesta') : `${base}#/encuesta`}</a></p>
      </div>
      {/* Familion has no key to type: the TV and the panels get it by link or QR, so a new key would lock everyone out. */}
      {!IS_FAMILION && <form className="rowx" onSubmit={async (e) => {
        e.preventDefault();
        try { await host.changePin(pin, np); setPin(np); setMsg('Clave cambiada. Los demás dispositivos tendrán que escribirla de nuevo.'); setNp(''); }
        catch (er) { setMsg((er as Error).message); }
      }}>
        <input className="field" style={{ flex: 1 }} type="password" autoComplete="new-password" value={np} onChange={(e) => setNp(e.target.value)} placeholder="Nueva clave (mínimo 4 caracteres)" aria-label="Nueva clave" />
        <button className="btn" disabled={np.length < 4}>Cambiar clave</button>
      </form>}
      {msg && <p className="gold">{msg}</p>}
      <div>
        <h3>Empezar de cero</h3>
        <p className="muted">{T.resetHelp}</p>
        <button className="btn red" onClick={async () => {
          if (confirm('¿Seguro? Se borran todas las respuestas y los puntos. No se puede deshacer.')) { await host.reset(pin); setMsg('Partida reiniciada'); }
        }}>Reiniciar partida</button>
      </div>
      <button className="btn ghost" onClick={onLogout}>Cerrar sesión en este dispositivo</button>
    </section>
  );
}
