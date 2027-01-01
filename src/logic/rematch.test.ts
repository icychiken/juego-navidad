import { describe, expect, it } from 'vitest';
import { gameOver, keyForRoom, nextRoom } from './rematch';
import type { Game } from './types';

const game = (p: Partial<Game>) => ({ round: 8, phase: 'intro', item: 0, step: 5, ...p }) as Game;

describe('volver a jugar', () => {
  it('offers another game only on the goodbye screen', () => {
    expect(gameOver(game({}))).toBe(true);
    expect(gameOver(game({ step: 4 }))).toBe(false);
    expect(gameOver(game({ round: 3, step: 5 }))).toBe(false);
  });
  it('follows the next room only from a finished game', () => {
    expect(nextRoom(game({ next_room: 'ABCD' }))).toBe('ABCD');
    expect(nextRoom(game({ next_room: null }))).toBe('');
    expect(nextRoom(game({}))).toBe('');
    expect(nextRoom(null)).toBe('');
    // A room that was reset and is being played again keeps its players.
    expect(nextRoom(game({ round: 2, next_room: 'ABCD' }))).toBe('');
  });
  it('keeps the secret of the host key for the new room', () => {
    expect(keyForRoom('WXYZ:s3cret', 'ABCD')).toBe('ABCD:s3cret');
  });
});
