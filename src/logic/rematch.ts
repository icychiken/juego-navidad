import { CEREMONY_STEPS } from './flow';
import type { Game } from './types';

/** Familion, «Volver a jugar»: a new room with the same players, mode and level (host_rematch in the database). */

/** The goodbye screen, after the podium and the prizes: the place to offer another game. */
export const gameOver = (g: Game) => g.round === 8 && g.step >= CEREMONY_STEPS;

/** The room every screen of a finished game moves to, once somebody asked to play again. '' while there is none. */
export const nextRoom = (g: Game | null | undefined) => (g?.round === 8 ? g.next_room ?? '' : '');

/** The new room keeps the secret of the old one, so whoever has the host key already has the new key. */
export const keyForRoom = (key: string, room: string) => `${room}:${key.split(':')[1] ?? ''}`;
