import { useEffect, useState } from 'react';
import { useLive } from '../../lib/live';
import { phone, reasonText } from '../../lib/api';
import { useCountdown } from '../../lib/clock';
import { voterId } from '../../lib/vote';
import { ROOM } from '../../lib/room';
import { Knit, Snow } from '../../components/common';
import { RoomCode } from '../../components/RoomGate';
import type { Item } from '../../logic/types';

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
  else if (!open || !item) {
    body = (
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '2.4em' }}>🗳️</div>
        <h2>¡Listo! Deja esta página abierta</h2>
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
