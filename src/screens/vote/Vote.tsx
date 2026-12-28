import { useEffect, useState } from 'react';
import { useLive } from '../../lib/live';
import { phone, reasonText } from '../../lib/api';
import { useCountdown } from '../../lib/clock';
import { voterId } from '../../lib/vote';
import { ROOM, roomLink } from '../../lib/room';
import { Knit, Snow } from '../../components/common';
import { RoomCode } from '../../components/RoomGate';
import { TOKEN_KEY, useBeat } from '../../lib/beat';
import { noPresenter } from '../../logic/players';
import type { Item } from '../../logic/types';

/** Before round 3 (best in the welcome): every question of the survey, one after another. */
function LobbyVote() {
  const [qs, setQs] = useState<{ idx: number; prompt: { es: string; en?: string }; options: { es: string }[] }[] | null>(null);
  const [i, setI] = useState(0);
  const [msg, setMsg] = useState('');
  const key = `familion-encuesta-hecha-${ROOM}`;
  const [done, setDone] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  const load = () => phone.lobbyQuestions().then((x) => setQs(x ?? [])).catch(() => setQs([]));
  useEffect(() => { load(); }, []);
  if (!qs) return <p className="muted">Cargando preguntas…</p>;
  if (!qs.length) return <p>No hay encuesta en esta partida.</p>;
  if (done || i >= qs.length) {
    return (
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '2.4em' }}>✅</div>
        <h2>¡Encuesta hecha!</h2>
        <p>Tus votos son secretos. Saldrán en la ronda 3.<span className="sub" style={{ display: 'block', fontSize: '0.85em' }}>Survey done! Your votes are secret and will show up in round 3.</span></p>
        <a className="btn" href={roomLink('jugar')} style={{ marginBottom: '0.6em' }}>Volver al juego</a>
        <button className="btn ghost" onClick={() => { setDone(false); setI(0); try { localStorage.removeItem(key); } catch { /* */ } load(); }}>Cambiar mis respuestas</button>
      </div>
    );
  }
  const q = qs[i];
  const tap = async (choice: number) => {
    setMsg('');
    try {
      const r = await phone.lobbyVote(voterId(), q.idx, choice);
      if (!r.ok) { setMsg(reasonText(r.reason)); return; }
      if (i + 1 >= qs.length) { setDone(true); try { localStorage.setItem(key, '1'); } catch { /* */ } } else setI(i + 1);
    } catch { setMsg(reasonText()); }
  };
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">Encuesta secreta · Secret survey · {i + 1} / {qs.length}</span>
        <button className="btn ghost small" onClick={load}>Actualizar nombres</button>
      </div>
      <h2 style={{ margin: 0 }}>{q.prompt?.es}</h2>
      {q.prompt?.en && <p className="sub" style={{ margin: 0 }}>{q.prompt.en}</p>}
      <div className="pick-list">
        {q.options.map((o, k) => <button key={k} className="pick" onClick={() => tap(k)}>{o.es}</button>)}
      </div>
      {i > 0 && <button className="btn ghost small" onClick={() => setI(i - 1)}>← Anterior</button>}
      {msg && <p role="status" className="gold" style={{ margin: 0 }}>{msg}</p>}
    </>
  );
}

/**
 * Familion, round 3: anyone at the table opens this from the TV's QR and votes in secret.
 * No team, no name; the page waits for each question and shows its options.
 */
export default function Vote() {
  const live = useLive();
  const g = live.game;
  const [item, setItem] = useState<Item | null>(null);
  const [mine, setMine] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const left = useCountdown(g?.timer_ends_at ?? null);
  // Without presenter everyone plays: this page keeps the player present, and hands over when the game starts.
  const [token] = useState(() => { try { return localStorage.getItem(TOKEN_KEY) ?? ''; } catch { return ''; } });
  const solo = noPresenter(g) && !!token;
  useBeat(token, solo);
  const back = solo && (g?.round ?? 0) > 0;
  useEffect(() => { if (back) location.replace(roomLink('jugar')); }, [back]);
  const open = !!g && g.round === 3 && g.phase === 'play' && g.step === 0;

  useEffect(() => {
    setMine(null); setMsg('');
    if (!open) { setItem(null); return; }
    phone.item().then(setItem).catch(() => setItem(null));
    navigator.vibrate?.(80);
  }, [open, g?.item]); // eslint-disable-line react-hooks/exhaustive-deps

  const opts = (item?.options ?? []) as { es: string }[];
  const tap = async (i: number) => {
    try {
      const r = await phone.tableVote(voterId(), i);
      if (r.ok) { setMine(i); setMsg('Voto guardado. Puedes cambiarlo mientras dure el tiempo.'); } else setMsg(reasonText(r.reason));
    } catch { setMsg(reasonText()); }
  };

  let body: React.ReactNode;
  if (!ROOM) body = <RoomCode />;
  else if (!g) body = <p className="muted">Conectando…</p>;
  else if (g.round < 3) body = <LobbyVote />;
  else if (!open || !item) {
    body = (
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '2.4em' }}>🗳️</div>
        <h2>¡Listo! Deja esta página abierta</h2>
        <p className="sub" style={{ marginTop: 0 }}>Done! Keep this page open.</p>
        <p style={{ marginBottom: 0 }}>En la ronda 3, cuando salga una votación en la tele, aquí aparecerán las opciones para votar en secreto.</p>
      </div>
    );
  } else {
    body = (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}>
          <span className="muted">Pregunta {g.item + 1} · en secreto</span>
          {left !== null && <b className="gold" style={{ fontSize: '1.4em' }}>{Math.ceil(left)}s</b>}
        </div>
        <h2 style={{ margin: 0 }}>{item.prompt?.es}</h2>
        {item.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
        <div className="pick-list">
          {opts.map((o, i) => (
            <button key={i} className={'pick' + (mine === i ? ' on' : '')} disabled={left !== null && left <= 0} onClick={() => tap(i)}>{o.es}</button>
          ))}
        </div>
        {msg && <p role="status" className="gold" style={{ margin: 0 }}>{msg}</p>}
      </>
    );
  }
  return (
    <div className="phone">
      <Snow count={12} />
      <Knit thin />
      <main className="phone-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9em' }}>
        <h1 style={{ marginBottom: 0 }}>Vota</h1>
        {body}
      </main>
    </div>
  );
}
