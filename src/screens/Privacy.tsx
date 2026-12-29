import { useState } from 'react';
import { Knit, Snow } from '../components/common';
import { rpc } from '../lib/supabase';
import { allRespondents } from '../logic/respondent';

/** Familion: what we keep, why, for how long, and how to delete it. */
export default function Privacy() {
  const [done, setDone] = useState('');
  const [ids] = useState(() => allRespondents());
  const forget = async () => {
    try { await Promise.all(ids.map((id) => rpc('forget_feedback', { p_respondent: id }))); setDone('Hecho: tus opiniones y tu correo se han borrado.'); }
    catch { setDone('No se ha podido borrar. Prueba otra vez.'); }
  };
  return (
    <>
      <Snow count={8} />
      <Knit thin />
      <main className="phone-body" style={{ maxWidth: '36em', margin: '0 auto', textAlign: 'left' }}>
        <h1>Privacidad</h1>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
          <p style={{ margin: 0 }}><b>Durante la partida</b> guardamos tu nombre, tu emoji, tus respuestas y tus puntos para que el juego funcione. Las partidas se borran solas 30 días después de la última vez que se usaron.</p>
          <p style={{ margin: 0 }}><b>Si contestas la opinión del final</b>, guardamos lo que escribas, sin tu nombre, para mejorar el juego.</p>
          <p style={{ margin: 0 }}><b>Si dejas tu correo</b> y marcas la casilla, lo usamos solo para avisarte de novedades de Familion. No lo compartimos con nadie ni lo vendemos. Cada correo que te enviemos tendrá un enlace para darte de baja.</p>
          <p style={{ margin: 0 }}>No usamos cookies de publicidad ni de seguimiento. Los datos se guardan en Supabase, dentro de la Unión Europea.</p>
          <p style={{ margin: 0 }}><b>Responsable:</b> Lucas Gimenez, creador de Familion. Para ver, corregir o borrar tus datos, o retirar tu permiso, escribe a <a className="gold" href="mailto:lucasgimeneztorrecillas@gmail.com">lucasgimeneztorrecillas@gmail.com</a>. Si no te respondemos bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>
        </div>
        <div className="card">
          <p style={{ marginTop: 0 }}>Para borrar tus opiniones y tu correo, pulsa aquí desde el mismo móvil con el que las enviaste.</p>
          <button className="btn" disabled={!ids.length || !!done} onClick={forget}>Borrar mis datos</button>
          {!ids.length && <p className="muted" style={{ marginBottom: 0 }}>Desde este móvil no se ha enviado ninguna opinión.</p>}
          {done && <p role="status" className="gold" style={{ marginBottom: 0 }}>{done}</p>}
        </div>
        <button className="btn ghost" style={{ color: 'var(--snow)' }} onClick={() => history.back()}>Volver</button>
      </main>
    </>
  );
}
