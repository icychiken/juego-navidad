import { useEffect } from 'react';
import { IS_FAMILION } from '../config/edition';
import { phone } from './api';
import { ROOM } from './room';

/** The player's token on this device (and room). */
export const tokenKey = (room: string) => (IS_FAMILION ? `familion-token-${room}` : 'jn-token');
export const TOKEN_KEY = tokenKey(ROOM);

const BEAT_MS = 10_000;

/**
 * Familion without presenter: this phone tells the room it is still here while it is on screen.
 * The remote moves to another player when its phone goes quiet, and nobody waits for a quiet phone.
 */
export function useBeat(token: string, active: boolean) {
  useEffect(() => {
    if (!token || !active) return;
    const beat = () => { if (document.visibilityState === 'visible') phone.beat(token).catch(() => {}); };
    beat();
    const id = setInterval(beat, BEAT_MS);
    document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', beat); };
  }, [token, active]);
}
