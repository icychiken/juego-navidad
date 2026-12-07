import { IS_FAMILION } from '../../config/edition';
import { ROOM, roomLink } from '../../lib/room';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { survey } from '../../lib/api';
import { Knit, Snow } from '../../components/common';

const ID_KEY = IS_FAMILION ? `familion-encuesta-${ROOM}` : 'jn-survey-id';
function myId() {
  let id = localStorage.getItem(ID_KEY);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(ID_KEY, id); }
  return id;
}

type Q = { idx: number; prompt: { es: string; en?: string; ca?: string } };

/** Family survey for round 3: one quick answer per question, editable until the hosts close it. */
export default function Survey() {
  const [id] = useState(myId);
  const [qs, setQs] = useState<Q[] | null>(null);
  const [open, setOpen] = useState(true);
  const [name, setName] = useState('');
  const [ans, setAns] = useState<Record<number, string>>({});
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [hadSaved, setHadSaved] = useState(false);

  useEffect(() => {
    survey.questions().then((r) => { setQs(r.questions); setOpen(r.open); }).catch(() => setErr('No hay conexión. Comprueba internet y recarga la página.'));
    survey.mine(id).then((m) => {
      if (m.name) { setName(m.name); setHadSaved(true); }
      setAns(Object.fromEntries(m.answers.map((a) => [a.idx, a.answer])));
    }).catch(() => {});
  }, [id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('saving'); setErr('');
    try {
      const r = await survey.submit(id, name, (qs ?? []).map((q) => ({ idx: q.idx, answer: ans[q.idx] ?? '' })));
      if (r.ok) { setState('saved'); setHadSaved(true); scrollTo({ top: 0, behavior: 'smooth' }); }
      else { setState('error'); setErr(r.reason === 'closed' ? 'La encuesta ya está cerrada.' : 'Escribe tu nombre para poder guardar.'); }
    } catch { setState('error'); setErr('No se ha podido guardar. Comprueba internet y vuelve a pulsar Guardar.'); }
  };

  const answered = (qs ?? []).filter((q) => (ans[q.idx] ?? '').trim()).length;

  return (
    <div className="phone">
      <Snow count={12} />
      <Knit thin />
      <main className="phone-body">
        <h1>Encuesta de Navidad</h1>
        <p className="sub" style={{ margin: 0 }}>Christmas survey</p>

        {state === 'saved' ? (
          <motion.div className="card" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} role="status">
            <div style={{ fontSize: '2.4em' }}>🎁</div>
            <h2>¡Gracias, {name.trim()}!</h2>
            <p style={{ marginBottom: 0 }}>Tus respuestas están guardadas. No se las cuentes a nadie: se usarán en el juego. Puedes volver a esta página y cambiarlas mientras la encuesta siga abierta.</p>
            <p className="sub" style={{ marginBottom: 0 }}>Thank you! Your answers are saved. Keep them secret, they are part of the game.</p>
            <button className="btn ghost" style={{ marginTop: '1em' }} onClick={() => setState('idle')}>Cambiar mis respuestas</button>
            {IS_FAMILION && (
              <div className="rowx" style={{ marginTop: '0.8em', justifyContent: 'center' }}>
                <button className="btn ghost" onClick={() => { localStorage.removeItem(ID_KEY); location.reload(); }}>Ahora contesta otra persona</button>
                <a className="btn" href={roomLink('jugar')}>Volver al juego</a>
              </div>
            )}
          </motion.div>
        ) : !open ? (
          <div className="card"><h2>La encuesta está cerrada</h2><p className="sub" style={{ margin: 0 }}>The survey is closed. Thanks!</p></div>
        ) : (
          <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '1em' }}>
            <div className="card">
              <p style={{ margin: 0 }}>Contesta lo primero que se te ocurra, con pocas palabras. No hay respuestas buenas ni malas. No hace falta contestarlas todas.</p>
              <p className="sub" style={{ margin: '0.5em 0 0' }}>Write the first thing that comes to mind, in a few words. There are no right or wrong answers.</p>
            </div>
            <label>
              <h2 style={{ fontSize: '1.15em' }}>Tu nombre <span className="sub" style={{ fontSize: '0.75em' }}>Your name</span></h2>
              <input className="field" style={{ marginTop: '0.4em' }} value={name} onChange={(e) => setName(e.target.value)} maxLength={40}
                autoComplete="given-name" required />
            </label>
            {qs === null && !err && <p className="muted">Cargando preguntas…</p>}
            {qs?.length === 0 && <p className="muted">Todavía no hay preguntas. Vuelve a abrir el enlace más tarde.</p>}
            {qs?.map((q, i) => (
              <label key={q.idx} className="card" style={{ display: 'block' }}>
                <div className="muted" style={{ fontSize: '0.85em' }}>{i + 1} de {qs.length}</div>
                <h2 style={{ fontSize: '1.2em', marginTop: '0.2em' }}>{q.prompt.es}</h2>
                {q.prompt.en && <div className="sub" style={{ fontSize: '0.9em' }}>{q.prompt.en}</div>}
                <input className="field" style={{ marginTop: '0.6em' }} value={ans[q.idx] ?? ''} maxLength={80}
                  onChange={(e) => setAns((a) => ({ ...a, [q.idx]: e.target.value }))} />
              </label>
            ))}
            {err && <p role="alert" className="gold" style={{ margin: 0 }}>{err}</p>}
            {qs && qs.length > 0 && (
              <button className="btn" disabled={state === 'saving' || !name.trim() || answered === 0}>
                {state === 'saving' ? 'Guardando…' : hadSaved ? 'Guardar cambios' : 'Guardar respuestas'}
              </button>
            )}
          </form>
        )}
      </main>
    </div>
  );
}
