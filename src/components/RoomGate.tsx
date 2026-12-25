import { useEffect, useState } from 'react';
import { rpc } from '../lib/supabase';
import { host } from '../lib/api';
import { setPin } from '../lib/hostData';
import { KEY_IN_URL, ROOM, goToRoom } from '../lib/room';
import { BRAND, SLOGAN } from '../config/edition';
import { Knit, Snow } from './common';

/** Familion, phones: type the 4-letter code shown on the TV. */
export function RoomCode() {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = v.trim().toUpperCase();
    try {
      if (await rpc<boolean>('room_exists', { p_code: c })) goToRoom(c, 'jugar');
      else setErr('No hay ninguna partida con ese código. Míralo en la tele.');
    } catch { setErr('No hay conexión. Comprueba internet y vuelve a probar.'); }
  };
  return (
    <form onSubmit={go} className="home" style={{ maxWidth: 420, margin: '0 auto', width: '100%' }}>
      <h1 className="display" style={{ fontSize: '2.2em', margin: 0 }}>{BRAND}</h1>
      <p className="muted" style={{ margin: 0 }}>Escribe el código de 4 letras que sale en la tele, o escanea su código QR.</p>
      <input className="field" value={v} maxLength={4} autoCapitalize="characters" autoComplete="off" aria-label="Código de la partida"
        style={{ fontSize: '2em', letterSpacing: '0.3em', textAlign: 'center', textTransform: 'uppercase' }}
        onChange={(e) => { setV(e.target.value.replace(/[^a-zA-Z]/g, '')); setErr(''); }} autoFocus />
      {err && <p role="alert" style={{ color: 'var(--gold-2)', margin: 0 }}>{err}</p>}
      <button className="btn" disabled={v.length !== 4}>Entrar en la partida</button>
    </form>
  );
}

/** The +18 mode is closed for now (Lucas, 25 Dec 2026). Set to true to offer it again. */
const ADULTS_OPEN: boolean = false;

/**
 * Familion, TV and presenter panel: the room's key instead of a PIN. The TV creates the game;
 * the presenter's phone receives the key through the QR that the TV shows (…&k=ABCD:secret).
 */
export function HostGate({ route, onOk }: { route: 'tv' | 'panel'; onOk: (key: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!KEY_IN_URL) return;
    host.check(KEY_IN_URL).then((ok) => {
      if (ok) { setPin(KEY_IN_URL); history.replaceState(null, '', `#/${route}?sala=${ROOM}`); onOk(KEY_IN_URL); }
      else setErr('Este enlace de presentador ya no vale. Crea una partida nueva desde la tele.');
    }).catch(() => setErr('No hay conexión. Comprueba internet y vuelve a probar.'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const create = async (level: 'familia' | 'adultos') => {
    setBusy(true); setErr('');
    try {
      const r = await rpc<{ code: string; key: string }>('create_room', { p_level: level });
      localStorage.setItem(`familion-key-${r.code}`, r.key);
      goToRoom(r.code, 'tv');
    } catch { setErr('No se ha podido crear la partida. Comprueba internet y vuelve a probar.'); setBusy(false); }
  };
  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <Snow count={16} />
      <Knit />
      <div className="home" style={{ maxWidth: 520, margin: '0 auto', width: '100%' }}>
        <h1 className="display" style={{ fontSize: '2.6em', margin: 0 }}>{BRAND}</h1>
        <p className="muted" style={{ margin: 0 }}>{SLOGAN}</p>
        {route === 'tv' ? (
          <>
            <p style={{ margin: 0 }}>Abre esta página en el ordenador conectado a la tele y crea la partida. Luego, cada jugador se une con su móvil.</p>
            <p style={{ margin: 0 }}><b>¿Quién juega?</b></p>
            <button className="btn" onClick={() => create('familia')} disabled={busy}>{busy ? 'Creando…' : 'Para toda la familia'}</button>
            <button className="btn red" onClick={() => create('adultos')} disabled={busy || !ADULTS_OPEN}>
              {!ADULTS_OPEN ? '🔒 Solo adultos (+18) · En desarrollo' : busy ? 'Creando…' : 'Solo adultos (+18)'}
            </button>
            <p className="muted" style={{ margin: 0, fontSize: '0.85em' }}>
              {ADULTS_OPEN
                ? 'Solo cambian las preguntas de «¿Quién es más probable que…?». El resto del juego es igual.'
                : 'El modo +18 estará disponible más adelante.'}
            </p>
          </>
        ) : (
          <p style={{ margin: 0 }}>Para llevar la partida desde el móvil, escanea el código «Mando del presentador» que sale en la tele.</p>
        )}
        {err && <p role="alert" style={{ color: 'var(--gold-2)', margin: 0 }}>{err}</p>}
      </div>
    </div>
  );
}
