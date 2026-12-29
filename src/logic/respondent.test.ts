import { describe, expect, it } from 'vitest';
import { allRespondents, respondentFor } from './respondent';

const phone = () => {
  const m = new Map<string, string>();
  const s = {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
  };
  return () => s;
};

describe('opiniones: una por móvil y partida', () => {
  it('el mismo móvil en otra partida tiene otro id, así no pisa la opinión anterior', () => {
    const s = phone();
    expect(respondentFor('ABCD', s)).not.toBe(respondentFor('WXYZ', s));
  });
  it('en la misma partida conserva el id, para poder cambiar la respuesta', () => {
    const s = phone();
    expect(respondentFor('ABCD', s)).toBe(respondentFor('ABCD', s));
  });
  it('«Borrar mis datos» encuentra todas las opiniones del móvil, también la guardada con la clave antigua', () => {
    const s = phone();
    s().setItem('familion-respondent', 'antigua');
    s().setItem('familion-voto-ABCD', 'otra-cosa');
    const a = respondentFor('ABCD', s), b = respondentFor('WXYZ', s);
    expect(allRespondents(s).sort()).toEqual(['antigua', a, b].sort());
  });
  it('sin almacenamiento sigue dando un id', () => {
    const broken = () => { throw new Error('bloqueado'); };
    expect(respondentFor('ABCD', broken)).toMatch(/^[0-9a-f-]{36}$/);
    expect(allRespondents(broken)).toEqual([]);
  });
});
