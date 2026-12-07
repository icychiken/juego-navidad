import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { feedback } from '../../lib/api';
import { Knit, Snow } from '../../components/common';
import { cleanForm, EMPTY_FORM, formProblem, PAY_OPTIONS, PRICE_OPTIONS, type FeedbackForm } from '../../logic/feedback';

const ID_KEY = 'jn-feedback-id';
function myId() {
  let id: string | null = null;
  try { id = localStorage.getItem(ID_KEY); } catch { /* private mode */ }
  if (!id) { id = crypto.randomUUID(); try { localStorage.setItem(ID_KEY, id); } catch { /* private mode */ } }
  return id;
}

/** Where the link came from (#/opinion?de=familia), so the panel can tell the groups apart. */
function source() {
  const q = location.hash.split('?')[1] ?? '';
  return (new URLSearchParams(q).get('de') ?? 'web').slice(0, 40);
}

const PROBLEM: Record<string, string> = {
  empty: 'Contesta al menos una pregunta.',
  email: 'Ese email no parece correcto.',
  consent: 'Marca la casilla para que podamos guardar tu email, o déjalo vacío.',
};

/** Three quick questions after playing + an optional email to hear when the app is out. Editable from the same device. */
export default function Opinion() {
  const [id] = useState(myId);
  const [f, setF] = useState<FeedbackForm>(EMPTY_FORM);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [hadSaved, setHadSaved] = useState(false);

  useEffect(() => {
    feedback.mine(id).then((m) => {
      if (m) { setF({ ...EMPTY_FORM, ...m, email: m.email ?? '' }); setHadSaved(true); }
    }).catch(() => {});
  }, [id]);

  const set = <K extends keyof FeedbackForm>(k: K, v: FeedbackForm[K]) => { setF((x) => ({ ...x, [k]: v })); setErr(''); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = formProblem(f);
    if (problem) { setErr(PROBLEM[problem]); return; }
    setState('saving'); setErr('');
    try {
      const r = await feedback.submit(id, cleanForm(f), source());
      if (r.ok) { setState('saved'); setHadSaved(true); scrollTo({ top: 0, behavior: 'smooth' }); }
      else { setState('error'); setErr(PROBLEM[r.reason ?? ''] ?? 'No se ha podido guardar. Prueba otra vez.'); }
    } catch { setState('error'); setErr('No se ha podido guardar. Comprueba internet y vuelve a pulsar Enviar.'); }
  };

  const pays = f.would_pay === 'si' || f.would_pay === 'quizas';

  return (
    <div className="phone">
      <Snow count={12} />
      <Knit thin />
      <main className="phone-body">
        <h1>¿Qué os ha parecido?</h1>
        <p className="sub" style={{ margin: 0 }}>What did you think of the game?</p>

        {state === 'saved' ? (
          <motion.div className="card" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} role="status">
            <div style={{ fontSize: '2.4em' }} aria-hidden>🎁</div>
            <h2>¡Gracias!</h2>
            <p style={{ marginBottom: 0 }}>
              Tu opinión nos ayuda a mejorar el juego.{f.email.trim() ? ' Te avisaremos cuando salga la app.' : ''}
            </p>
            <p className="sub" style={{ marginBottom: 0 }}>Thank you! Your feedback helps us make the game better.</p>
            <button className="btn ghost" style={{ marginTop: '1em' }} onClick={() => setState('idle')}>Cambiar mis respuestas</button>
          </motion.div>
        ) : (
          <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '1em' }} noValidate>
            <p className="muted" style={{ margin: 0 }}>Un minuto, 3 preguntas. Todas son opcionales.</p>

            <label className="card" style={{ display: 'block' }}>
              <h2 style={{ fontSize: '1.15em', margin: 0 }}>¿Qué es lo que más os ha gustado?</h2>
              <div className="sub" style={{ fontSize: '0.9em' }}>What did you like most?</div>
              <textarea className="field" rows={3} maxLength={600} style={{ marginTop: '0.6em', resize: 'vertical' }}
                value={f.liked} onChange={(e) => set('liked', e.target.value)} />
            </label>

            <label className="card" style={{ display: 'block' }}>
              <h2 style={{ fontSize: '1.15em', margin: 0 }}>¿Qué cambiaríais o añadiríais?</h2>
              <div className="sub" style={{ fontSize: '0.9em' }}>What would you change or add?</div>
              <textarea className="field" rows={3} maxLength={600} style={{ marginTop: '0.6em', resize: 'vertical' }}
                value={f.change} onChange={(e) => set('change', e.target.value)} />
            </label>

            <fieldset className="card" style={{ margin: 0 }}>
              <legend className="sr-only">Pagaríais por una app</legend>
              <h2 style={{ fontSize: '1.15em', margin: 0 }}>Si fuera una app para jugar en familia todo el año, ¿pagaríais por ella?</h2>
              <div className="sub" style={{ fontSize: '0.9em' }}>Would you pay for it as a family game app?</div>
              <div className="seg" style={{ marginTop: '0.6em' }}>
                {PAY_OPTIONS.map((o) => (
                  <button type="button" key={o.v} className={f.would_pay === o.v ? 'on' : ''} aria-pressed={f.would_pay === o.v}
                    onClick={() => set('would_pay', f.would_pay === o.v ? null : o.v)}>{o.es}</button>
                ))}
              </div>
              {pays && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                  <p style={{ margin: '0.9em 0 0' }}>¿Cuánto pagaríais como mucho, una sola vez?</p>
                  <div className="sub" style={{ fontSize: '0.9em' }}>The most you'd pay, once</div>
                  <div className="seg" style={{ marginTop: '0.5em' }}>
                    {PRICE_OPTIONS.map((o) => (
                      <button type="button" key={o.v} className={f.price === o.v ? 'on' : ''} aria-pressed={f.price === o.v}
                        onClick={() => set('price', f.price === o.v ? null : o.v)}>{o.label}</button>
                    ))}
                  </div>
                </motion.div>
              )}
            </fieldset>

            <div className="card">
              <h2 style={{ fontSize: '1.15em', margin: 0 }}>¿Te avisamos cuando salga la app?</h2>
              <div className="sub" style={{ fontSize: '0.9em' }}>Want us to tell you when the app is out?</div>
              <input className="field" type="email" inputMode="email" autoComplete="email" maxLength={120} placeholder="tu@email.com"
                aria-label="Tu email" style={{ marginTop: '0.6em' }} value={f.email} onChange={(e) => set('email', e.target.value)} />
              {f.email.trim() && (
                <label className="check" style={{ marginTop: '0.7em' }}>
                  <input type="checkbox" checked={f.notify} onChange={(e) => set('notify', e.target.checked)} />
                  <span>Sí, avisadme por email cuando salga la app. Solo lo usaremos para eso, y lo borraremos si nos lo pides.</span>
                </label>
              )}
            </div>

            {err && <p role="alert" className="gold" style={{ margin: 0 }}>{err}</p>}
            <button className="btn" disabled={state === 'saving'}>
              {state === 'saving' ? 'Enviando…' : hadSaved ? 'Guardar cambios' : 'Enviar'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
