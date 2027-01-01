import { IS_FAMILION } from '../config/edition';

/**
 * Familion: the room this page plays in. It comes from the link (#/tv?sala=ABCD, #/jugar?sala=ABCD,
 * #/panel?sala=ABCD&k=ABCD:secret) and is remembered on the device. Read once when the page loads:
 * moving to another room reloads the page (goToRoom).
 */
const ROOM_KEY = 'familion-sala';
const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
const fromUrl = (q.get('sala') ?? '').trim().toUpperCase();
let stored = '';
try { stored = localStorage.getItem(ROOM_KEY) ?? ''; } catch { /* private mode */ }
// The TV and the panel only play the room in their link: opening a plain #/tv always offers a new game.
const route = location.hash.split('?')[0];
const hostRoute = /^#\/(tv|panel)\b/.test(route);
export const ROOM = IS_FAMILION ? (/^[A-Z]{4}$/.test(fromUrl) ? fromUrl : hostRoute ? '' : stored) : '';
if (IS_FAMILION && fromUrl && fromUrl === ROOM) { try { localStorage.setItem(ROOM_KEY, ROOM); } catch { /* ignore */ } }
/** A host key passed in the link (the TV's QR for the presenter's phone). */
export const KEY_IN_URL = IS_FAMILION ? (q.get('k') ?? '') : '';

/** The room in the link or on the device no longer exists (finished long ago, or deleted): start clean. */
export function forgetRoom() {
  try { localStorage.removeItem(ROOM_KEY); } catch { /* ignore */ }
  location.hash = route || '#/';
  location.reload();
}

export function goToRoom(code: string, route: string) {
  try { localStorage.setItem(ROOM_KEY, code); } catch { /* ignore */ }
  location.hash = `#/${route}?sala=${code}`;
  location.reload();
}
/** The TV, back to the start: choose mode and level for a new game. */
export function newGame() {
  location.hash = '#/tv';
  location.reload();
}
export const roomLink = (route: string, extra = '') =>
  `${location.origin}${location.pathname}#/${route}?sala=${ROOM}${extra}`;
