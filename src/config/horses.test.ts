import { describe, expect, it } from 'vitest';
import { HEADS } from '../components/heads';
import { FRIEND_HORSES, HORSES } from './horses';

describe('Familion con amigos: jinetes', () => {
  it('hay uno por caballo, todos distintos y con dibujo', () => {
    expect(FRIEND_HORSES).toHaveLength(HORSES.length);
    expect(new Set(FRIEND_HORSES.map((h) => h.head)).size).toBe(HORSES.length);
    for (const h of FRIEND_HORSES) expect(HEADS[h.head]).toBeTruthy();
  });
  it('ninguno es navideño', () => {
    for (const h of FRIEND_HORSES) expect(['reindeer', 'elf', 'snowman', 'caganer', 'ginger']).not.toContain(h.head);
  });
});
