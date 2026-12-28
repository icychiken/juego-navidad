import { isFriends } from '../../lib/mode';
import { T } from '../../config/texts';
import { phone } from '../../lib/api';
import { voteBoard } from '../../logic/survey';
import { useEffect, useMemo, useState } from 'react';
import Guide from './Guide';
import { IS_FAMILION } from '../../config/edition';
import { roomLink } from '../../lib/room';
import { HostGate } from '../../components/RoomGate';
import { broadcastGame, useLive, type Live } from '../../lib/live';
import { getPin, setPin, useHostPairs, useRoundData, type RoundData } from '../../lib/hostData';
import { host } from '../../lib/api';
import { useCountdown } from '../../lib/clock';
import { ROUNDS, roundCfg } from '../../config/rounds';
import { LITTLE_STEP, nextLabel, nextPatch, skipChallenge, type FlowCtx } from '../../logic/flow';
import { MaterialsChecklist } from '../../components/Materials';
import type { Game, HostPair } from '../../logic/types';
import { Knit, PairTag } from '../../components/common';
import { PinGate } from '../../components/PinGate';
import { useAutoScore } from './autoscore';
import { useBots } from './bots';
import { RoundHelper } from './helpers';
import { freeHorses, raceEntries } from '../../logic/derive';
import { HORSES, RACE_MIN_BET, RIDERS_PER_HORSE } from '../../config/horses';
import { SurveyTab, autoBoards } from './survey';

export default function Panel() {
  const [pin, setPinS] = useState(getPin());
  const live = useLive();
  const g = live.game;
  const data = useRoundData(pin, g?.round ?? 0, live.answersVersion);
  const [hostPairs, reloadPairs] = useHostPairs(pin, live.pairs.map((p) => `${p.id}${p.joined}${p.team_name}${p.turron_round}`).join());
  const [tab, setTab] = useState<'live' | 'pairs' | 'survey' | 'settings' | 'guide'>('live');
  const [bots, setBots] = useState(false);
  useAutoScore(pin, g, live, data);
  useBots(bots, g, hostPairs, data);

  if (!pin) return IS_FAMILION ? <HostGate route="panel" onOk={setPinS} /> : <PinGate title="Panel del presentador" onOk={setPinS} />;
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

function useFlowCtx(g: Game, live: Live, data: RoundData, pin: string): FlowCtx {
  // R3: questions everybody already voted in the welcome skip the live vote.
  const [voted, setVoted] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (g.round !== 3 || !pin) return;
    host.survey(pin).then((r) => setVoted(new Set((r ?? []).map((x) => x.idx)))).catch(() => {});
  }, [g.round, g.phase, g.item, pin]);
  return useMemo(() => {
    const joined = live.pairs.filter((p) => p.joined).sort((a, b) => a.slot - b.slot);
    return {
      pairIds: joined.map((p) => p.id),
      isLittle: (idx) => !!data.items.find((i) => i.idx === idx)?.meta?.little,
      isVote: (idx) => !!data.items.find((i) => i.idx === idx)?.meta?.vote,
      preVoted: (idx) => voted.has(idx),
      isHum: (idx) => data.items.find((i) => i.idx === idx)?.kind === 'hum',
      boardSize: (idx) => data.items.find((i) => i.idx === idx)?.solution?.board?.length ?? 0,
      itemsCount: (r) => {
        if (r !== g.round) return 1;
        const n = data.items.length;
        if (r === 4) return Math.min(n, Math.max(1, joined.length));
        // Humming: everybody hums once (if there are songs enough).
        if (r === 2 && data.items.some((i) => i.kind === 'hum')) return Math.min(n, Math.max(1, joined.length));
        if (r === 6) return 1;
        return Math.min(n, roundCfg(r)?.maxItems ?? n);
      },
    };
  }, [g.round, live.pairs, data.items, voted]);
}

function Live_({ g, live, data, pin, hostPairs, bots, setBots }: {
  g: Game; live: Live; data: RoundData; pin: string; hostPairs: HostPair[]; bots: boolean; setBots: (b: boolean) => void;
}) {
  const ctx = useFlowCtx(g, live, data, pin);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const left = useCountdown(g.timer_ends_at);
  const cfg = roundCfg(g.round);
  const set = async (patch: Parameters<typeof host.setGame>[1]) => {
    setBusy(true); setErr('');
    try {
      // Carrera: al cerrar la elección, los equipos sin caballo reciben uno libre al azar.
      if (g.round === 6 && g.phase === 'play' && g.step === 0 && patch.step === 1) await assignFreeHorses();
      const row = await host.setGame(pin, patch);
      if (row && !row.stale) broadcastGame(row);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const assignFreeHorses = async () => {
    const entries = raceEntries(data.answers, live.scores, RACE_MIN_BET);
    const taken = entries.map((e) => e.horse);
    const withHorse = new Set(entries.map((e) => e.pair_id));
    const shuffled = HORSES.map((h) => h.n).sort(() => Math.random() - 0.5);
    for (const p of live.pairs.filter((x) => x.joined && !withHorse.has(x.id))) {
      // Emptiest horse first (random among equals); in Familion up to two players share a horse.
      const h = freeHorses(taken, shuffled, RIDERS_PER_HORSE)[0];
      if (h === undefined) break;
      taken.push(h);
      await host.setAnswer(pin, p.id, 6, 0, { horse: h });
    }
  };
  const next = nextPatch(g, ctx);
  // Pregunta del peque: el aviso se queda 6 s en la tele y luego sale la pregunta sola.
  const littleNotice = g.round === 1 && g.phase === 'play' && g.step === LITTLE_STEP;
  useEffect(() => {
    if (!littleNotice || !next) return;
    const id = setTimeout(() => set(next), 6000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [littleNotice, g.item]);
  const needsItems = g.round >= 1 && g.round <= 7 && g.round !== 6 && !data.loaded;
  const joined = live.pairs.filter((p) => p.joined);
  // Todos han contestado (o votado): el reloj se acorta a 3 s para no esperar en balde.
  // Los puntos por rapidez no cambian (no se toca la hora de inicio) y "+15 s" lo vuelve a alargar.
  const waitingOn = g.phase !== 'play' ? null
    : (g.round === 1 && g.step === 0) || g.round === 3 || (g.round === 5 && g.step === 0) ? live.answered
    : g.round === 5 && g.step === 1 ? live.votes : null;
  const allIn = waitingOn !== null && joined.length > 0 && waitingOn >= joined.length && left !== null && left > 4;
  useEffect(() => {
    if (!allIn || left === null) return;
    void set({ timer_add: -Math.floor(left - 3) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allIn, g.item, g.step]);
  // Voted on the spot: when the vote closes (step 1), the votes become the board the teams are scored against.
  useEffect(() => {
    if (g.round !== 3 || g.phase !== 'play' || g.step !== 1 || !ctx.isVote?.(g.item)) return;
    const people = data.items.find((i) => i.idx === g.item)?.meta?.vote === 'people';
    Promise.all([phone.item(), host.survey(pin)]).then(([cur, r]) => {
      const opts = (cur?.options ?? []) as { es: string; en?: string }[];
      if (!opts.length) return;
      return host.setBoard(pin, g.item, voteBoard(opts, (r ?? []).filter((x) => x.idx === g.item), people));
    }).then(() => data.reload?.()).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.round, g.phase, g.step, g.item]);
  // Familion: nobody prepares the survey boards by hand; they are made from the answers when round 3 starts.
  useEffect(() => {
    if (!IS_FAMILION || g.round !== 3 || g.phase !== 'intro' || data.items.some((i) => i.meta?.vote)) return;
    autoBoards(pin).then((n) => { if (n) data.reload?.(); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.round, g.phase]);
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
