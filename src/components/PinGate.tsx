import { useState } from 'react';
import { host } from '../lib/api';
import { setPin } from '../lib/hostData';
import { Knit, Snow } from './common';

/** Asks for the presenter PIN once per device and keeps it in localStorage. */
export function PinGate({ title, onOk }: { title: string; onOk: (pin: string) => void }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      if (await host.check(v.trim())) { setPin(v.trim()); onOk(v.trim()); }
      else setErr('Esa clave no es correcta. Revisa que no haya espacios.');
    } catch {
      setErr('No hay conexión con el juego. Comprueba internet y vuelve a probar.');
    } finally { setBusy(false); }
  };
  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <Snow count={16} />
      <Knit />
      <form onSubmit={go} className="home" style={{ maxWidth: 420, margin: '0 auto', width: '100%' }}>
        <h1 className="display" style={{ fontSize: '2.4em', margin: 0 }}>{title}</h1>
        <p className="muted" style={{ margin: 0 }}>Escribe la clave de presentador.</p>
        <input className="field" type="password" inputMode="numeric" autoComplete="current-password"
          aria-label="Clave de presentador" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
        {err && <p role="alert" style={{ color: 'var(--gold-2)', margin: 0 }}>{err}</p>}
        <button className="btn" disabled={!v || busy}>Entrar</button>
      </form>
    </div>
  );
}
