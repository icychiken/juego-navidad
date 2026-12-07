import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BRAND, IS_FAMILION } from './config/edition';
import { ROOM, forgetRoom } from './lib/room';
import { rpc } from './lib/supabase';
import './styles.css';
import App from './App';

document.title = BRAND;

// Familion: a room remembered on this device may be gone (rooms are deleted after 30 days); never hang on it.
if (IS_FAMILION && ROOM) {
  rpc<boolean>('room_exists', { p_code: ROOM }).then((ok) => { if (ok === false) forgetRoom(); }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
