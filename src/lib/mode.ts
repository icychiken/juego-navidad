import { IS_FAMILION } from '../config/edition';
import { FRIEND_HORSES, HORSES } from '../config/horses';
import { ROOM } from './room';

/**
 * Familion: who the room is for, chosen when it is created. 'amigos' is the same game without Christmas:
 * other questions (picked by the database) and another look (here, in the CSS under [data-mode=amigos]
 * and in the race). A page only ever plays one room, so the mode is set once and kept in the module.
 */
export type Mode = 'familia' | 'amigos';
export type Difficulty = 'facil' | 'intermedio' | 'dificil' | 'extremo';

export const DIFFICULTIES: { id: Difficulty; es: string; en: string }[] = [
  { id: 'facil', es: 'Fácil', en: 'Easy' },
  { id: 'intermedio', es: 'Intermedio', en: 'Medium' },
  { id: 'dificil', es: 'Difícil', en: 'Hard' },
  { id: 'extremo', es: 'Extremo', en: 'Extreme' },
];
export const difficultyName = (d?: string) => DIFFICULTIES.find((x) => x.id === d)?.es ?? '';

const modeKey = (room: string) => `familion-modo-${room}`;
const KEY = modeKey(ROOM);
let friends = false;

/** True in a room created for friends: nothing on screen should mention Christmas. */
export const isFriends = () => friends;

/** Called with every game row; only the first one does something. `demo`: no room, nothing remembered. */
export function applyMode(mode?: string, demo = false) {
  if (!IS_FAMILION || (!ROOM && !demo) || !mode || (mode === 'amigos') === friends) return;
  friends = mode === 'amigos';
  if (!demo) try { localStorage.setItem(KEY, mode); } catch { /* private mode */ }
  // The race reads HORSES when it draws, long after the mode is known: swap the riders in place.
  if (friends) for (const h of HORSES) Object.assign(h, FRIEND_HORSES[h.n]);
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.mode = mode;
  if (friends) {
    document.title = 'Familion';
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]');
    if (icon) icon.href = icon.href.replace('🎄', '🎉').replace(encodeURIComponent('🎄'), encodeURIComponent('🎉'));
  }
}

// Reloads and phones that come back start with the right look, before the game row arrives.
try { applyMode(localStorage.getItem(KEY) ?? undefined); } catch { /* private mode */ }

/** The next room has the same mode: it opens with the right look from the first moment. */
export function carryMode(room: string) {
  if (friends) try { localStorage.setItem(modeKey(room), 'amigos'); } catch { /* private mode */ }
}

const XMAS = ['🎅', '🤶', '🦌', '⛄', '🎄', '🎁', '🍪', '🔔', '⭐', '🧦', '🍫', '🐧'];
const PARTY = ['😎', '🦄', '🐸', '🔥', '🍕', '🎸', '⚡', '🦊', '🐼', '🚀', '🌮', '👾'];
/** The emojis a player can pick. */
export const emojis = () => (friends ? PARTY : XMAS);

/** The once-per-game card that doubles a round: golden nougat at Christmas, golden joker with friends. */
export const boost = () => (friends
  ? { icon: '🃏', es: 'Comodín dorado', el: 'el comodín dorado', en: 'Golden joker', award: 'Comodín de oro', thanks: 'gracias al comodín' }
  : { icon: '🍯', es: 'Turrón dorado', el: 'el turrón dorado', en: 'Golden nougat', award: 'Turrón de oro', thanks: 'gracias al turrón' });
