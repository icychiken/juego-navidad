import { T } from '../../config/texts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IS_FAMILION, SHOW_EN } from '../../config/edition';
import { ROOM, roomLink } from '../../lib/room';
import { RoomCode } from '../../components/RoomGate';
import { AnimatePresence, motion } from 'motion/react';
import { useLive, type Live } from '../../lib/live';
import { useWakeLock } from '../../lib/wakeLock';
import { phone, reasonText } from '../../lib/api';
import { boost, emojis, isFriends } from '../../lib/mode';
import { roundCfg } from '../../config/rounds';
import { ranking } from '../../logic/scoring';
import type { Game, Item, Pair } from '../../logic/types';
import { Knit, PairTag, Snow } from '../../components/common';
import { PhoneRound } from './rounds';
import Feedback from './Feedback';
import Support from './Support';
import { TOKEN_KEY, useBeat } from '../../lib/beat';
import { useFollowPlayer } from '../../lib/rematch';
import { isPaused, noPresenter } from '../../logic/players';
import { ReadyButton, RemoteBar } from './remote';

// Phones only show the answer counters in the race (who bet on which horse).
const PHONE_LIVE = { countsWhen: (g: Game | null) => g?.round === 6 };

/** True once the live connection has been down for a moment (not on the first load, not for a blink). */
function useReconnecting(online: boolean) {
  const [shown, setShown] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  useEffect(() => {
    if (online) return;
    const t = setTimeout(() => setShown(true), 2500);
    return () => { clearTimeout(t); setShown(false); };
  }, [online]);
  return offline ? 'Sin conexión: revisa el wifi o los datos' : !online && shown ? 'Reconectando…' : '';
}

export interface Status { pair: Pair; score: number; answer: any; vote: number | null }

export interface Ctx {
  g: Game; live: Live; token: string; me: Pair; status: Status | null; item: Item | null;
  refresh: () => void; toast: (s: string) => void;
  /** An opinion half-written: do not leave this page yet. */
  setDraft: (unsent: boolean) => void;
}

export default function Phone() {
  const live = useLive(PHONE_LIVE);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const [status, setStatus] = useState<Status | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [msg, setMsg] = useState('');
  const [k, setK] = useState(0);
  const g = live.game;
  const reconnecting = useReconnecting(live.online);
  const solo = noPresenter(g); // everyone plays; one of the phones carries the remote
  // Drawing or humming without touching the screen; without presenter, all along (a locked phone loses the remote).
  useWakeLock(!!token && (g?.phase === 'play' || (solo && (g?.round ?? 0) < 8)));
  useBeat(token, solo);

  const toast = useCallback((s: string) => { setMsg(s); setTimeout(() => setMsg(''), 2600); }, []);
  const [draft, setDraft] = useState(false);
  const moving = useFollowPlayer(g, token, draft);
  const refresh = useCallback(() => setK((x) => x + 1), []);

  useEffect(() => {
    if (!token) return;
    phone.status(token).then(setStatus).catch((e: Error) => {
      if (/desconocida/.test(e.message)) { localStorage.removeItem(TOKEN_KEY); setToken(''); setStatus(null); }
    });
  }, [token, g?.round, g?.phase, g?.item, g?.step, live.scores.length, k]); // my status only changes with my own answers (refresh) or new points

  useEffect(() => {
    if (!g || g.round < 1 || g.round > 7 || g.round === 6) { setItem(null); return; } // la carrera no usa preguntas
    if (g.phase !== 'play' && g.phase !== 'reveal') { setItem(null); return; }
    phone.item().then(setItem).catch(() => setItem(null));
    if (g.phase === 'play' && g.step === 0) navigator.vibrate?.(80);
  }, [g?.round, g?.phase, g?.item, g?.step]); // eslint-disable-line react-hooks/exhaustive-deps

  const row = live.pairs.find((p) => p.id === status?.pair?.id);
  // «Listo» travels with the public row, which is refreshed on every change.
  const me = solo && status?.pair && row ? { ...status.pair, ready_key: row.ready_key } : status?.pair ?? row;
  const remote = solo && !!me?.team_name && g?.controller === me.id;
  const had = useRef<boolean | null>(null);
  useEffect(() => {
    if (!solo || !me) return;
    if (remote && had.current === false) { toast('🎮 Ahora llevas tú el mando'); navigator.vibrate?.([80, 60, 80]); }
    had.current = remote;
  }, [remote, solo, !me]); // eslint-disable-line react-hooks/exhaustive-deps
  const paused = !!g && isPaused(g);

  let body: React.ReactNode;
  if (IS_FAMILION && !ROOM) body = <RoomCode />;
  else if (!g) body = <Center big={IS_FAMILION ? '📡' : '🎄'} text="Conectando…" />;
  else if (!token) body = IS_FAMILION
    ? <CreateTeam live={live} onToken={(t) => { localStorage.setItem(TOKEN_KEY, t); setToken(t); }} />
    : <Join live={live} onToken={(t) => { localStorage.setItem(TOKEN_KEY, t); setToken(t); }} />;
  else if (!me) body = <Center big="⏳" text={IS_FAMILION ? 'Cargando…' : 'Cargando vuestra pareja…'} />;
  else if (!me.team_name) body = <TeamSetup token={token} me={me} done={refresh} />;
  else body = <Main ctx={{ g, live, token, me, status, item, refresh, toast, setDraft }} />;

  const hidden = g?.scoreboard_hidden;
  return (
    <div className="phone">
      <Snow count={12} />
      <Knit thin />
      {me?.team_name && (
        <header className="phone-head">
          <PairTag pair={me} />
          <span className="spacer" />
          <span className="pts" aria-label={T.yourPoints}>{hidden ? '🤫' : `${status?.score ?? 0} pts`}</span>
        </header>
      )}
      {reconnecting && g && <div className="net-banner" role="status">{reconnecting}</div>}
      {moving && (
        <div className="next-game" role="status">
          {draft ? <><span><b>Ya empieza otra partida.</b> Envía tu opinión y te llevamos.</span><button className="btn small" onClick={() => setDraft(false)}>Pasar sin enviar</button></>
            : <b>¡Otra partida! Vamos allá… · Next game!</b>}
        </div>
      )}
      <main className="phone-body">
        {paused && me && <Center big="⏸️" text="En pausa" sub="El reloj está parado · The clock is stopped" />}
        {/* Kept mounted while paused, so a half-written answer or a drawing is still there afterwards. */}
        <div style={{ display: paused && me ? 'none' : 'contents' }}>{body}</div>
      </main>
      {remote && <RemoteBar g={g!} live={live} me={me!} token={token} toast={toast} />}
      <AnimatePresence>{msg && <motion.div className={'toast' + (remote ? ' up' : '')} role="status" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>{msg}</motion.div>}</AnimatePresence>
    </div>
  );
}

export function Center({ big, text, sub }: { big: string; text: string; sub?: string }) {
  return (
    <div className="wait">
      <div className="big" aria-hidden>{big}</div>
      <h2 style={{ marginTop: '0.4em' }}>{text}</h2>
      {sub && <p className="sub">{sub}</p>}
    </div>
  );
}

/** Familion: one person per phone. Each player writes their name (it shows up in the votes) and picks an emoji. */
function CreateTeam({ live, onToken }: { live: Live; onToken: (t: string) => void }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(emojis()[live.pairs.length % emojis().length]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [back, setBack] = useState(false);
  const taken = live.pairs.some((p) => p.members.trim().toLowerCase() === name.trim().toLowerCase());
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const { token } = await phone.createPair(name.trim());
      await phone.setTeam(token, name.trim(), emoji).catch(() => {});
      onToken(token);
    } catch (x) { setErr(/llena/.test((x as Error).message) ? 'Ya hay 12 jugadores en esta partida.' : 'No se ha podido entrar. Prueba otra vez.'); setBusy(false); }
  };
  if (back) return <Join live={live} onToken={onToken} />;
  return (
    <>
      <h1>¿Cómo te llamas?</h1>
      <p className="sub" style={{ margin: 0 }}>Cada uno juega con su móvil. What’s your name? Everyone plays on their own phone.</p>
      <form className="card" onSubmit={create} style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
        <label>
          <b>Tu nombre <span className="sub" style={{ fontWeight: 400 }}>· Your name</span></b>
          <input className="field" style={{ marginTop: '0.4em' }} value={name} onChange={(e) => setName(e.target.value)}
            maxLength={20} placeholder="Por ejemplo: Ana" autoComplete="given-name" required />
        </label>
        <p className="muted" style={{ margin: 0, fontSize: '0.85em' }}>Saldrá en las votaciones de la encuesta. Si hay dos con el mismo nombre, añade la inicial del apellido.</p>
        {taken && <p className="gold" style={{ margin: 0 }}>Ya hay alguien con ese nombre. ¿Eres tú en otro móvil? Usa el botón de abajo.</p>}
        <div>
          <b>Tu emoji <span className="sub" style={{ fontWeight: 400 }}>· Your emoji</span></b>
          <div className="emoji-grid" style={{ marginTop: '0.5em' }}>
            {emojis().map((x) => (
              <button type="button" key={x} className={x === emoji ? 'on' : ''} onClick={() => setEmoji(x)} aria-pressed={x === emoji}>{x}</button>
            ))}
          </div>
        </div>
        <button className="btn" disabled={busy || !name.trim() || taken}>{busy ? 'Entrando…' : 'Entrar a jugar · Join'}</button>
      </form>
      {err && <p role="alert" className="gold">{err}</p>}
      {live.pairs.length > 0 && <button className="btn ghost" style={{ color: 'var(--snow)' }} onClick={() => setBack(true)}>Ya estaba dentro (cambio de móvil)</button>}
    </>
  );
}

function Join({ live, onToken }: { live: Live; onToken: (t: string) => void }) {
  const [pick, setPick] = useState<Pair | null>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const go = async (p: Pair, c?: string) => {
    setErr('');
    try { onToken(await phone.join(p.id, c)); }
    catch (e) { setErr(/codigo/.test((e as Error).message) ? (noPresenter(live.game) ? 'Ese código no es. Pídeselo a quien lleva el mando.' : 'Ese código no es. Pedídselo a los presentadores.') : 'No se ha podido entrar. Probad otra vez.'); }
  };
  if (!live.pairs.length) return <Center big="🎁" text={T.noPairsYet} sub={T.noPairsYetSub} />;
  return (
    <>
      <h1>¿Quiénes sois?</h1>
      {SHOW_EN && <p className="sub" style={{ margin: 0 }}>{IS_FAMILION ? 'Who are you? Tap your name.' : 'Who are you? Tap your pair.'}</p>}
      <div className="pick-list">
        {live.pairs.map((p) => (
          <button key={p.id} className={'pick' + (pick?.id === p.id ? ' on' : '')}
            onClick={() => { setPick(p); setErr(''); if (!p.joined) go(p); }}>
            {p.members} {p.joined && <span className="muted" style={{ fontSize: '0.8em' }}>· ya dentro</span>}
          </button>
        ))}
      </div>
      {pick?.joined && (
        <div className="card">
          <p style={{ marginTop: 0 }}>{IS_FAMILION ? (noPresenter(live.game) ? 'Ya entraste desde otro móvil. Pide tu código de 4 letras a quien lleva el mando: lo ve en «Más», «Alguien ha cambiado de móvil».' : 'Ya entraste desde otro móvil. Pide tu código de 4 letras al presentador (lo ve en su mando).') : 'Esta pareja ya entró desde otro móvil. Escribid el código de 4 letras que os den los presentadores.'}</p>
          <form onSubmit={(e) => { e.preventDefault(); go(pick, code); }} className="rowx">
            <input className="field" style={{ flex: 1, textTransform: 'uppercase', letterSpacing: '0.3em' }} maxLength={4}
              aria-label="Código de 4 letras" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn" disabled={code.length !== 4}>Entrar</button>
          </form>
        </div>
      )}
      {err && <p role="alert" className="gold">{err}</p>}
    </>
  );
}

function TeamSetup({ token, me, done }: { token: string; me: Pair; done: () => void }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(emojis()[me.slot % emojis().length]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await phone.setTeam(token, name.trim(), emoji);
    done();
  };
  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '1em' }}>
      <h1>¡Hola, {me.members}!</h1>
      <label>
        <h2 style={{ fontSize: '1.15em' }}>{T.teamNameTitle}</h2>
        <span className="sub" style={{ fontSize: '0.85em' }}>Your team name</span>
        <input className="field" style={{ marginTop: '0.5em' }} maxLength={28} value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Los Turrones Locos" autoFocus />
      </label>
      <div>
        <h2 style={{ fontSize: '1.15em' }}>{T.pickEmoji}</h2>
        <div className="emoji-grid" style={{ marginTop: '0.5em' }}>
          {emojis().map((x) => (
            <button type="button" key={x} className={x === emoji ? 'on' : ''} onClick={() => setEmoji(x)} aria-pressed={x === emoji}>{x}</button>
          ))}
        </div>
      </div>
      <button className="btn" disabled={!name.trim()}>Guardar equipo</button>
    </form>
  );
}

function Main({ ctx }: { ctx: Ctx }) {
  const { g, live, me } = ctx;
  if (g.round === 0) {
    if (IS_FAMILION) {
      let surveyDone = false;
      try { surveyDone = localStorage.getItem(`familion-encuesta-hecha-${ROOM}`) === '1'; } catch { /* private mode */ }
      return surveyDone ? (
        <>
          <Center big={me.emoji || '🎁'} text={`¡Ya estás dentro, ${me.team_name ?? me.members}!`} sub="Encuesta hecha ✓ Mira la tele: empezamos enseguida. Survey done! Watch the TV." />
          <a className="btn ghost" href={roomLink('votar')}>Cambiar mis respuestas</a>
        </>
      ) : (
        <>
          <Center big={me.emoji || '🎁'} text={`¡Ya estás dentro, ${me.team_name ?? me.members}!`} sub="Ahora contesta la encuesta secreta · Now answer the secret survey" />
          <a className="btn" href={roomLink('votar')}>Contestar la encuesta · Answer the survey</a>
          <p className="muted" style={{ textAlign: 'center', margin: 0 }}>Espera a que entren todos: votarás entre sus nombres.<br /><span className="sub">Wait until everyone has joined: you’ll vote for one of them.</span></p>
        </>
      );
    }
    return <Center big={me.emoji || '🎁'} text={T.youreIn} sub={T.youreInSub} />;
  }
  if (g.round === 8) {
    // The TV reveals 3rd, 2nd and 1st one by one (winner at step 3, after a drumroll): show results on the phone from step 4.
    const drum = <Center big="🥁" text="Mira la tele" sub={SHOW_EN ? 'Se está desvelando el podio… · Watch the TV: the podium is being revealed' : 'Se está desvelando el podio…'} />;
    // Families only see the podium. In Familion the opinion form is there from the first screen of the podium,
    // so it is not lost if the game stops before the prizes; same place in the tree, so what is typed stays.
    if (g.step < 4 && !IS_FAMILION) return drum;
    const r = ranking(live.pairs.filter((p) => p.joined), live.totals).find((x) => x.pair.id === me.id);
    const end = <Center big={r?.place === 1 ? '🏆' : isFriends() ? '🎉' : '🎄'} text={r ? (IS_FAMILION ? `Has quedado ${r.place}.º con ${r.total} puntos` : `Habéis quedado ${r.place}.º con ${r.total} puntos`) : 'Fin del juego'} sub={isFriends() ? '¡Gracias por jugar! · Thanks for playing!' : IS_FAMILION ? '¡Gracias por jugar! Feliz Navidad · Thanks for playing! Merry Christmas' : '¡Gracias por jugar! Feliz Navidad · Merry Christmas'} />;
    return IS_FAMILION ? <>{g.step < 4 ? drum : end}<Feedback onDraft={ctx.setDraft} />{g.step >= 4 && <Support />}</> : end;
  }
  if (g.phase === 'intro') return <Intro ctx={ctx} />;
  if (g.phase === 'scores') {
    if (g.scoreboard_hidden) return <Center big="🤫" text="Marcador secreto" sub="Hasta el final no se sabe nada." />;
    const r = ranking(live.pairs.filter((p) => p.joined), live.totals).find((x) => x.pair.id === me.id);
    return <Center big="📊" text={r ? (IS_FAMILION ? `Vas ${r.place}.º` : `Vais ${r.place}.º`) : 'Marcador'} sub={r ? `${r.total} puntos · mira la tele` : ''} />;
  }
  return <PhoneRound ctx={ctx} />;
}

function ReadyWait({ g, live }: { g: Game; live: Live }) {
  const missing = live.pairs.filter((p) => p.joined && p.ready_key !== `${g.round}`);
  return <>✓ {missing.length ? `Listo. Falta${missing.length === 1 ? '' : 'n'}: ${missing.map((p) => p.team_name ?? p.members).join(', ')}` : '¡Todos listos! Empezamos'}</>;
}

function Intro({ ctx }: { ctx: Ctx }) {
  const { g, me, token, refresh, toast } = ctx;
  const cfg = roundCfg(g.round)!;
  const lead = g.round === 4;
  const used = me.turron_round;
  const use = async () => {
    const r = await phone.turron(token);
    if (r.ok) { toast(`¡${boost().es} activado! ×2`); navigator.vibrate?.([60, 40, 60]); }
    else toast(reasonText(r.reason));
    refresh();
  };
  return (
    <>
      <div className="muted">Ronda {g.round}</div>
      <h1>{lead && !IS_FAMILION ? cfg.name.ca ?? cfg.name.es : cfg.name.es}</h1>
      <p className="sub" style={{ margin: 0 }}>{lead && !IS_FAMILION ? `${cfg.name.es} · ${cfg.name.en}` : SHOW_EN ? cfg.name.en : ''}</p>
      <div className="card">
        {cfg.rules.map((r, i) => <p key={i} style={{ margin: i ? '0.6em 0 0' : 0 }}>{r.es}</p>)}
      </div>
      {g.round <= 6 && (
        used === g.round ? (
          <div className="turron" role="status"><span className="ico">{boost().icon}</span><span>¡{boost().es} activado! Esta ronda vale el doble.</span></div>
        ) : used ? (
          <p className="muted">{IS_FAMILION ? 'Ya usaste' : 'Ya usasteis'} {boost().el} en la ronda {used}.</p>
        ) : (
          <button className="turron" onClick={use}>
            <span className="ico">{boost().icon}</span>
            <span>Usar {boost().el} en esta ronda<br /><span style={{ fontWeight: 400, fontSize: '0.85em' }}>Doble de puntos. Solo una vez en todo el juego.{SHOW_EN && <><br /><i>{boost().en}: double points this round. Once per game.</i></>}</span></span>
          </button>
        )
      )}
      {noPresenter(g) && <ReadyButton g={g} live={ctx.live} me={me} token={token} toast={toast} refresh={refresh} label="¡Listo! · Ready" done={<ReadyWait g={g} live={ctx.live} />} />}
      <p className="muted" style={{ textAlign: 'center' }}>{T.watchTv} 👀</p>
    </>
  );
}
