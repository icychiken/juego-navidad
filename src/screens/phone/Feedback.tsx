import { useEffect, useState } from 'react';
import { rpc } from '../../lib/supabase';
import { ROOM } from '../../lib/room';
import { respondentFor } from '../../logic/respondent';

type Pay = 'no' | 'quizas' | 'si';
const PAY: [Pay, string][] = [['si', 'Sí · Yes'], ['quizas', 'Quizás · Maybe'], ['no', 'No']];
const PRICES = [['<3', 'Menos de 3 € · Under €3'], ['3-5', '3–5 €'], ['5-10', '5–10 €'], ['>10', 'Más de 10 € · Over €10']];

const reasons: Record<string, string> = {
  email: 'Ese correo no parece válido. · That email doesn\'t look right.',
  consent: 'Marca la casilla para que podamos escribirte. · Tick the box so we can email you.',
  empty: 'Escribe algo o marca una opción antes de enviar. · Write something or pick an option first.',
};

/** Familion only: short opinion form at the end of the game, plus an opt-in email for news. */
export default function Feedback({ onDraft }: { onDraft?: (unsent: boolean) => void }) {
  const [id] = useState(() => respondentFor(ROOM));
  const [liked, setLiked] = useState('');
  const [change, setChange] = useState('');
  const [pay, setPay] = useState<Pay | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [notify, setNotify] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [err, setErr] = useState('');

  useEffect(() => {
    rpc<any>('my_feedback', { p_respondent: id }).then((f) => {
      if (!f) return;
      setLiked(f.liked ?? ''); setChange(f.change ?? ''); setPay(f.would_pay ?? null); setPrice(f.price ?? null);
      setEmail(f.email ?? ''); setNotify(!!f.notify);
    }).catch(() => {});
  }, [id]);

  // Something written and not sent yet: the phone waits before moving on to another game.
  const [touched, setTouched] = useState(false);
  const unsent = touched && state !== 'sent';
  useEffect(() => { onDraft?.(unsent); }, [unsent, onDraft]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('busy'); setErr('');
    try {
      const r = await rpc<{ ok: boolean; reason?: string }>('submit_feedback', {
        p_respondent: id, p_liked: liked, p_change: change, p_would_pay: pay,
        p_price: pay && pay !== 'no' ? price : null, p_email: email.trim() || null, p_notify: notify,
        p_source: `partida-${ROOM}`,
      });
      if (r.ok) setState('sent');
      else { setErr(reasons[r.reason ?? ''] ?? 'No se ha podido enviar. Prueba otra vez. · Couldn\'t send it. Please try again.'); setState('idle'); }
    } catch { setErr('No se ha podido enviar. Prueba otra vez. · Couldn\'t send it. Please try again.'); setState('idle'); }
  };

  if (state === 'sent') return (
    <div className="card" role="status">
      <h2 style={{ margin: 0, fontSize: '1.15em' }}>¡Gracias! 🎁 <span className="sub">Thank you!</span></h2>
      <p style={{ margin: '0.4em 0 0' }}>{email.trim() ? 'Te escribiremos cuando haya novedades. Puedes darte de baja cuando quieras. · We\'ll email you when there\'s news. You can unsubscribe any time.' : 'Lo leeremos todo. · We\'ll read every word.'}</p>
      <button className="btn ghost" style={{ color: 'var(--snow)', marginTop: '0.6em' }} onClick={() => { setTouched(false); setState('idle'); }}>Cambiar mi respuesta · Change my answer</button>
    </div>
  );

  const chip = (on: boolean) => 'pick' + (on ? ' on' : '');
  return (
    <form className="card" onSubmit={send} onInput={() => setTouched(true)} style={{ display: 'flex', flexDirection: 'column', gap: '0.9em', textAlign: 'left' }}>
      <div>
        <h2 style={{ margin: 0, fontSize: '1.15em' }}>¿Qué tal la partida?</h2>
        <p className="muted" style={{ margin: '0.2em 0 0', fontSize: '0.85em' }}>Tres preguntas rápidas. Todo es opcional. · How was the game? Three quick questions, all optional.</p>
      </div>
      <label>
        <b>¿Qué es lo que más te ha gustado?</b> <span className="sub">What did you like most?</span>
        <textarea className="field" rows={2} maxLength={600} style={{ marginTop: '0.4em' }} value={liked} onChange={(e) => setLiked(e.target.value)} />
      </label>
      <label>
        <b>¿Qué cambiarías?</b> <span className="sub">What would you change?</span>
        <textarea className="field" rows={2} maxLength={600} style={{ marginTop: '0.4em' }} value={change} onChange={(e) => setChange(e.target.value)} />
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend><b>¿Pagarías por usarlo en tus fiestas?</b> <span className="sub">Would you pay to use it at your parties?</span></legend>
        <div className="chips" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {PAY.map(([v, l]) => <button type="button" key={v} className={chip(pay === v)} aria-pressed={pay === v} onClick={() => { setTouched(true); setPay(pay === v ? null : v); }}>{l}</button>)}
        </div>
      </fieldset>
      {pay && pay !== 'no' && (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend><b>¿Cuánto por una noche de juego?</b> <span className="sub">How much for one game night?</span></legend>
          <div className="chips" style={{ gridTemplateColumns: '1fr 1fr' }}>
            {PRICES.map(([v, l]) => <button type="button" key={v} className={chip(price === v)} aria-pressed={price === v} onClick={() => { setTouched(true); setPrice(price === v ? null : v); }}>{l}</button>)}
          </div>
        </fieldset>
      )}
      <label>
        <b>Avísame cuando salga Familion</b> <span className="sub">Let me know when Familion comes out</span>
        <input className="field" type="email" inputMode="email" autoComplete="email" maxLength={120} placeholder="tu@correo.com"
          style={{ marginTop: '0.4em' }} value={email} onChange={(e) => { setEmail(e.target.value); if (!e.target.value.trim()) setNotify(false); }} />
      </label>
      {email.trim() && (
        <label style={{ display: 'flex', gap: '0.6em', alignItems: 'flex-start', fontSize: '0.9em' }}>
          <input type="checkbox" checked={notify} onChange={(e) => { setNotify(e.target.checked); setErr(''); }} style={{ marginTop: '0.25em', width: '1.2em', height: '1.2em' }} />
          <span>Acepto que Familion me escriba a este correo con novedades. Solo para eso, y puedo darme de baja cuando quiera. <span className="sub" style={{ display: 'block' }}>I agree that Familion may email me with news. Only for that, and I can unsubscribe any time.</span> <a href="#/privacidad" className="gold">Privacidad · Privacy</a></span>
        </label>
      )}
      {err && <p role="alert" className="gold" style={{ margin: 0 }}>{err}</p>}
      <button className="btn" disabled={state === 'busy'}>{state === 'busy' ? 'Enviando… · Sending…' : 'Enviar opinión · Send'}</button>
    </form>
  );
}
