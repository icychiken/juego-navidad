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
export const ROOM = IS_FAMILION ? (/^[A-Z]{4}$/.test(fromUrl) ? fromUrl : stored) : '';
if (IS_FAMILION && fromUrl && fromUrl === ROOM) { try { localStorage.setItem(ROOM_KEY, ROOM); } catch { /* ignore */ } }
/** A host key passed in the link (the TV's QR for the presenter's phone). */
export const KEY_IN_URL = IS_FAMILION ? (q.get('k') ?? '') : '';

export function goToRoom(code: string, route: string) {
  try { localStorage.setItem(ROOM_KEY, code); } catch { /* ignore */ }
  location.hash = `#/${route}?sala=${code}`;
  location.reload();
}
export const roomLink = (route: string, extra = '') =>
  `${location.origin}${location.pathname}#/${route}?sala=${ROOM}${extra}`;
