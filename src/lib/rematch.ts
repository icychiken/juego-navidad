import { useCallback, useEffect, useState } from 'react';
import { keyForRoom, nextRoom } from '../logic/rematch';
import { readSeen } from '../logic/seen';
import type { Game } from '../logic/types';
import { host, phone } from './api';
import { tokenKey } from './beat';
import { hostKey } from './hostData';
import { broadcastGame } from './live';
import { carryMode } from './mode';
import { goToRoom } from './room';

/** Time to read «vamos a la nueva partida», and for the TV to tell the phones before it reloads. */
const MOVE_MS = 1200;
const RETRY_MS = 3000;

/** TV and panel: ask for the next game. Every screen then follows game.next_room, this one too. */
export async function playAgain(key: string): Promise<boolean> {
  try {
    const r = await host.rematch(key, readSeen(localStorage));
    if (r.ok && r.game) broadcastGame(r.game, true);
    return r.ok;
  } catch { return false; }
}

export function usePlayAgain(key: string) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const again = useCallback(async () => {
    setBusy(true); setErr('');
    if (await playAgain(key)) return; // stays busy until the page moves
    setErr('No se ha podido crear la partida. Comprueba internet y vuelve a probar.'); setBusy(false);
  }, [key]);
  return { again, busy, err };
}

/** TV and panel: move to the next room as soon as there is one. */
export function useFollowHost(g: Game | null, key: string, route: 'tv' | 'panel') {
  const next = nextRoom(g);
  useEffect(() => {
    if (!next || !key) return;
    const id = setTimeout(() => {
      localStorage.setItem(hostKey(next), keyForRoom(key, next));
      carryMode(next);
      goToRoom(next, route);
    }, MOVE_MS);
    return () => clearTimeout(id);
  }, [next, key, route]);
  return !!next;
}

/** Phones: the same player in the next room, without scanning or typing. `hold`: something half-written here. */
export function useFollowPlayer(g: Game | null, token: string, hold: boolean) {
  const next = nextRoom(g);
  useEffect(() => {
    if (!next || hold) return;
    let on = true, id: ReturnType<typeof setTimeout>;
    const go = async () => {
      let mine: string | null = null;
      if (token) try {
        const r = await phone.rematch(token);
        if (!r) return; // that room is gone: nothing to follow
        mine = r.token;
      } catch { if (on) id = setTimeout(go, RETRY_MS); return; }
      if (!on) return;
      if (mine) localStorage.setItem(tokenKey(next), mine);
      carryMode(next);
      goToRoom(next, 'jugar');
    };
    id = setTimeout(go, MOVE_MS);
    return () => { on = false; clearTimeout(id); };
  }, [next, token, hold]);
  return !!next;
}
