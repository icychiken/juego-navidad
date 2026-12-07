import { useCallback, useEffect, useState } from 'react';
import { IS_FAMILION } from '../../config/edition';
import { ROOM, roomLink } from '../../lib/room';
import { RoomCode } from '../../components/RoomGate';
import { AnimatePresence, motion } from 'motion/react';
import { useLive, type Live } from '../../lib/live';
import { phone, reasonText } from '../../lib/api';
import { EMOJIS, roundCfg } from '../../config/rounds';
import { ranking } from '../../logic/scoring';
import type { Game, Item, Pair } from '../../logic/types';
import { Knit, PairTag, Snow } from '../../components/common';
import { PhoneRound } from './rounds';

const TOKEN_KEY = IS_FAMILION ? `familion-token-${ROOM}` : 'jn-token';

export interface Status { pair: Pair; score: number; answer: any; vote: number | null }

export interface Ctx {
  g: Game; live: Live; token: string; me: Pair; status: Status | null; item: Item | null;
  refresh: () => void; toast: (s: string) => void;
}

export default function Phone() {
  const live = useLive();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const [status, setStatus] = useState<Status | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [msg, setMsg] = useState('');
  const [k, setK] = useState(0);
  const g = live.game;

  const toast = useCallback((s: string) => { setMsg(s); setTimeout(() => setMsg(''), 2600); }, []);
  const refresh = useCallback(() => setK((x) => x + 1), []);

  useEffect(() => {
    if (!token) return;
    phone.status(token).then(setStatus).catch((e: Error) => {
      if (/desconocida/.test(e.message)) { localStorage.removeItem(TOKEN_KEY); setToken(''); setStatus(null); }
    });
  }, [token, g?.round, g?.phase, g?.item, g?.step, live.scores.length, live.answersVersion, k]);

  useEffect(() => {
    if (!g || g.round < 1 || g.round > 7 || g.round === 6) { setItem(null); return; } // la carrera no usa preguntas
    if (g.phase !== 'play' && g.phase !== 'reveal') { setItem(null); return; }
    phone.item().then(setItem).catch(() => setItem(null));
    if (g.phase === 'play' && g.step === 0) navigator.vibrate?.(80);
  }, [g?.round, g?.phase, g?.item, g?.step]); // eslint-disable-line react-hooks/exhaustive-deps

  const me = status?.pair ?? live.pairs.find((p) => p.id === status?.pair?.id);

  let body: React.ReactNode;
  if (IS_FAMILION && !ROOM) body = <RoomCode />;
  else if (!g) body = <Center big="🎄" text="Conectando…" />;
  else if (!token) body = IS_FAMILION
    ? <CreateTeam live={live} onToken={(t) => { localStorage.setItem(TOKEN_KEY, t); setToken(t); }} />
    : <Join live={live} onToken={(t) => { localStorage.setItem(TOKEN_KEY, t); setToken(t); }} />;
  else if (!me) body = <Center big="⏳" text={IS_FAMILION ? 'Cargando vuestro equipo…' : 'Cargando vuestra pareja…'} />;
  else if (!me.team_name) body = <TeamSetup token={token} me={me} done={refresh} />;
  else body = <Main ctx={{ g, live, token, me, status, item, refresh, toast }} />;

  const hidden = g?.scoreboard_hidden;
  return (
    <div className="phone">
      <Snow count={12} />
      <Knit thin />
      {me?.team_name && (
        <header className="phone-head">
          <PairTag pair={me} />
          <span className="spacer" />
          <span className="pts" aria-label="Vuestros puntos">{hidden ? '🤫' : `${status?.score ?? 0} pts`}</span>
        </header>
      )}
      <main className="phone-body">{body}</main>
      <AnimatePresence>{msg && <motion.div className="toast" role="status" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>{msg}</motion.div>}</AnimatePresence>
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

/** Familion: each group makes its own team on its phone; a team that is already in can come back with its code. */
function CreateTeam({ live, onToken }: { live: Live; onToken: (t: string) => void }) {
  const [names, setNames] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [back, setBack] = useState(false);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { onToken((await phone.createPair(names)).token); }
    catch (x) { setErr(/llena/.test((x as Error).message) ? 'Ya hay 12 equipos en esta partida.' : 'No se ha podido crear. Probad otra vez.'); setBusy(false); }
  };
  if (back) return <Join live={live} onToken={onToken} />;
  return (
    <>
      <h1>Cread vuestro equipo</h1>
      <p className="sub" style={{ margin: 0 }}>Un móvil por equipo. Lo ideal: equipos de 2 o 3.</p>
      <form className="card" onSubmit={create} style={{ display: 'flex', flexDirection: 'column', gap: '0.7em' }}>
        <label>
          <b>¿Quiénes sois?</b>
          <input className="field" style={{ marginTop: '0.4em' }} value={names} onChange={(e) => setNames(e.target.value)}
            maxLength={40} placeholder="Por ejemplo: Ana y Marc" required />
        </label>
        <button className="btn" disabled={busy || !names.trim()}>{busy ? 'Creando…' : 'Crear equipo'}</button>
      </form>
      {err && <p role="alert" className="gold">{err}</p>}
      {live.pairs.length > 0 && <button className="btn ghost" style={{ color: 'var(--snow)' }} onClick={() => setBack(true)}>Ya tenemos equipo (cambio de móvil)</button>}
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
    catch (e) { setErr(/codigo/.test((e as Error).message) ? 'Ese código no es. Pedídselo a los presentadores.' : 'No se ha podido entrar. Probad otra vez.'); }
  };
  if (!live.pairs.length) return <Center big="🎁" text="Aún no hay parejas" sub="Los presentadores las están preparando. No pairs yet." />;
  return (
    <>
      <h1>¿Quiénes sois?</h1>
      <p className="sub" style={{ margin: 0 }}>Who are you? Tap your pair.</p>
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
          <p style={{ marginTop: 0 }}>{IS_FAMILION ? 'Este equipo ya entró desde otro móvil. Pedid su código de 4 letras al presentador (lo ve en su mando).' : 'Esta pareja ya entró desde otro móvil. Escribid el código de 4 letras que os den los presentadores.'}</p>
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
  const [emoji, setEmoji] = useState(EMOJIS[me.slot % EMOJIS.length]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await phone.setTeam(token, name.trim(), emoji);
    done();
  };
  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '1em' }}>
      <h1>¡Hola, {me.members}!</h1>
      <label>
        <h2 style={{ fontSize: '1.15em' }}>Nombre de vuestro equipo</h2>
        <span className="sub" style={{ fontSize: '0.85em' }}>Your team name</span>
        <input className="field" style={{ marginTop: '0.5em' }} maxLength={28} value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Los Turrones Locos" autoFocus />
      </label>
      <div>
        <h2 style={{ fontSize: '1.15em' }}>Elegid un emoji</h2>
        <div className="emoji-grid" style={{ marginTop: '0.5em' }}>
          {EMOJIS.map((x) => (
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
    if (IS_FAMILION) return <LobbySurvey me={me} />;
    return <Center big={me.emoji || '🎁'} text="¡Estáis dentro! Mirad la tele." sub="You're in! Watch the TV." />;
  }
  if (g.round === 8) {
    const r = ranking(live.pairs.filter((p) => p.joined), live.totals).find((x) => x.pair.id === me.id);
    return <Center big={r?.place === 1 ? '🏆' : '🎄'} text={r ? `Habéis quedado ${r.place}.º con ${r.total} puntos` : 'Fin del juego'} sub="¡Gracias por jugar! Feliz Navidad · Merry Christmas" />;
  }
  if (g.phase === 'intro') return <Intro ctx={ctx} />;
  if (g.phase === 'scores') {
    if (g.scoreboard_hidden) return <Center big="🤫" text="Marcador secreto" sub="Hasta el final no se sabe nada." />;
    const r = ranking(live.pairs.filter((p) => p.joined), live.totals).find((x) => x.pair.id === me.id);
    return <Center big="📊" text={r ? `Vais ${r.place}.º` : 'Marcador'} sub={r ? `${r.total} puntos · mirad la tele` : ''} />;
  }
  return <PhoneRound ctx={ctx} />;
}

/** Familion lobby: while the others join, everyone answers the round 3 survey on their own phone. */
function LobbySurvey({ me }: { me: Pair }) {
  const link = roomLink('encuesta');
  const text = `Encuesta secreta del juego (2 minutos): ${link}`;
  return (
    <>
      <Center big={me.emoji || '🎁'} text="¡Estáis dentro! Mirad la tele." />
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6em' }}>
        <b>Mientras esperáis: encuesta de 2 minutos</b>
        <p style={{ margin: 0 }}>Cada persona contesta desde su propio móvil, en secreto. Saldrá en la ronda 3.</p>
        <a className="btn" href={link}>Contestar yo</a>
        <a className="btn ghost" style={{ color: 'var(--snow)' }} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>Pasar el enlace por WhatsApp</a>
      </div>
    </>
  );
}

function Intro({ ctx }: { ctx: Ctx }) {
  const { g, me, token, refresh, toast } = ctx;
  const cfg = roundCfg(g.round)!;
  const lead = g.round === 4;
  const used = me.turron_round;
  const use = async () => {
    const r = await phone.turron(token);
    if (r.ok) { toast('¡Turrón dorado activado! ×2'); navigator.vibrate?.([60, 40, 60]); }
    else toast(reasonText(r.reason));
    refresh();
  };
  return (
    <>
      <div className="muted">Ronda {g.round}</div>
      <h1>{lead ? cfg.name.ca : cfg.name.es}</h1>
      <p className="sub" style={{ margin: 0 }}>{lead && !IS_FAMILION ? `${cfg.name.es} · ${cfg.name.en}` : cfg.name.en}</p>
      <div className="card">
        {cfg.rules.map((r, i) => <p key={i} style={{ margin: i ? '0.6em 0 0' : 0 }}>{r.es}</p>)}
      </div>
      {g.round <= 6 && (
        used === g.round ? (
          <div className="turron" role="status"><span className="ico">🍯</span><span>¡Turrón dorado activado! Esta ronda vale el doble.</span></div>
        ) : used ? (
          <p className="muted">Ya usasteis el turrón dorado en la ronda {used}.</p>
        ) : (
          <button className="turron" onClick={use}>
            <span className="ico">🍯</span>
            <span>Usar el turrón dorado en esta ronda<br /><span style={{ fontWeight: 400, fontSize: '0.85em' }}>Doble de puntos. Solo una vez en todo el juego.</span></span>
          </button>
        )
      )}
      <p className="muted" style={{ textAlign: 'center' }}>Mirad la tele 👀</p>
    </>
  );
}
