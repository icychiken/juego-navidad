import { useCallback, useEffect, useMemo, useState } from 'react';
import { host } from '../../lib/api';
import { PAY_OPTIONS, PRICE_OPTIONS, summarize, type FeedbackRow } from '../../logic/feedback';

const PAY_LABEL = Object.fromEntries(PAY_OPTIONS.map((o) => [o.v, o.es]));
const PRICE_LABEL = Object.fromEntries(PRICE_OPTIONS.map((o) => [o.v, o.label]));
const fmt = (s: string) => new Date(s).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Panel tab: share the opinion link, read the answers and copy the app waitlist. */
export function OpinionsTab({ pin }: { pin: string }) {
  const [rows, setRows] = useState<FeedbackRow[] | null>(null);
  const [msg, setMsg] = useState('');
  const base = `${location.origin}${location.pathname}#/opinion`;
  const [tag, setTag] = useState('amigos');
  const link = tag.trim() ? `${base}?de=${encodeURIComponent(tag.trim())}` : base;

  const load = useCallback(() => host.feedback(pin).then((r) => setRows(r ?? [])).catch(() => setRows([])), [pin]);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const s = useMemo(() => summarize(rows ?? []), [rows]);
  const flash = (x: string) => { setMsg(x); setTimeout(() => setMsg(''), 2500); };
  const share = `¡Gracias por jugar! ¿Nos dices en 1 minuto qué te ha parecido? Nos ayuda mucho a mejorarlo 🎄 ${link}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1em' }}>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.7em' }}>
        <h2 className="display" style={{ margin: 0 }}>Opiniones y lista de espera</h2>
        <p className="muted" style={{ margin: 0 }}>
          Al acabar la partida, los móviles ya muestran el botón “¿Qué os ha parecido?”. Para mandarlo a otros grupos, pon una etiqueta
          (por ejemplo, el nombre de la familia o “amigos”) y así sabrás de dónde viene cada respuesta.
        </p>
        <label className="rowx">
          <span>Etiqueta</span>
          <input className="field" style={{ maxWidth: '14em', padding: '0.45em 0.7em' }} value={tag} maxLength={30} onChange={(e) => setTag(e.target.value)} />
        </label>
        <code style={{ wordBreak: 'break-all' }}>{link}</code>
        <div className="rowx">
          <button className="btn" onClick={() => navigator.clipboard.writeText(share).then(() => flash('Mensaje copiado'))}>Copiar mensaje para WhatsApp</button>
          <a className="btn ghost" style={{ color: 'var(--snow)', textDecoration: 'none' }} href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
          <button className="btn ghost small" onClick={load}>Recargar</button>
          {msg && <span className="gold">{msg}</span>}
        </div>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5em' }}>
        <div><b>{s.total}</b> {s.total === 1 ? 'respuesta' : 'respuestas'} · <b>{s.emails.length}</b> en la lista de espera</div>
        <div className="muted">
          ¿Pagarían? Sí {s.pay.si} · Quizás {s.pay.quizas} · No {s.pay.no}
          {' — '}Precio máximo: {PRICE_OPTIONS.map((o) => `${o.label} ${s.price[o.v]}`).join(' · ')}
        </div>
        <div className="rowx">
          <button className="btn ghost small" disabled={!s.emails.length}
            onClick={() => navigator.clipboard.writeText(s.emails.join(', ')).then(() => flash('Emails copiados'))}>Copiar emails</button>
        </div>
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        <table className="tbl">
          <thead><tr><th>Cuándo</th><th>De</th><th>Lo que más gustó</th><th>Qué cambiarían</th><th>¿Pagaría?</th><th>Email</th></tr></thead>
          <tbody>
            {rows === null && <tr><td colSpan={6} className="muted">Cargando…</td></tr>}
            {rows?.length === 0 && <tr><td colSpan={6} className="muted">Todavía no hay opiniones.</td></tr>}
            {rows?.map((r, i) => (
              <tr key={i}>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmt(r.created_at)}</td>
                <td>{r.source}</td>
                <td style={{ minWidth: '12em' }}>{r.liked || <span className="muted">—</span>}</td>
                <td style={{ minWidth: '12em' }}>{r.change || <span className="muted">—</span>}</td>
                <td>{r.would_pay ? PAY_LABEL[r.would_pay] : '—'}{r.price ? ` · ${PRICE_LABEL[r.price]}` : ''}</td>
                <td>{r.notify && r.email ? r.email : <span className="muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
