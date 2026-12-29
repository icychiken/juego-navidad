import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: script sin tipos
import { leer, sql } from '../../scripts/banco/generar.mjs';
import { matches, normalize } from './text';
import { markSeen, readSeen } from './seen';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const items: any[] = leer();
const of = (r: number) => items.filter((i) => i.round === r);
const level = (i: { meta: { difficulty?: string; level?: string } }) => i.meta.difficulty ?? i.meta.level ?? '';
const count = (xs: { meta: object }[]) => xs.reduce<Record<string, number>>((m, i) => ({ ...m, [level(i)]: (m[level(i)] ?? 0) + 1 }), {});

describe('banco de preguntas nuevas', () => {
  it('hay las previstas de cada tipo', () => {
    expect(count(of(1))).toEqual({ '': 30, intermedio: 30, dificil: 30, extremo: 30 });
    expect(count(items.filter((i) => i.kind === 'final'))).toEqual({ '': 12, intermedio: 12, dificil: 12, extremo: 12 });
    expect(count(items.filter((i) => i.kind === 'final_year'))).toEqual({ '': 6, intermedio: 6, dificil: 6, extremo: 6 });
    expect(count(of(3))).toEqual({ familia: 18, amigos: 18 });
    expect(count(of(5))).toEqual({ '': 12, amigos: 12 });
    expect([of(2).length, of(4).length]).toEqual([36, 38]);
  });
  it('no se pisa ningún número ni se repite ningún enunciado', () => {
    expect(new Set(items.map((i) => `${i.round}:${i.idx}`)).size).toBe(items.length);
    const text = items.map((i) => normalize(i.prompt.es ?? i.prompt.question?.es ?? i.solution.song?.title ?? i.solution.word.es));
    expect(new Set(text).size).toBe(items.length);
  });
  it('cultura general: cuatro opciones distintas y una correcta', () => {
    for (const i of of(1)) {
      expect(new Set(i.options.map((o: { es: string }) => normalize(o.es))).size, i.prompt.es).toBe(4);
      expect(i.options[i.solution.index], i.prompt.es).toBeTruthy();
      expect(i.prompt.en, i.prompt.es).toBeTruthy();
    }
    const where = [0, 1, 2, 3].map((k) => of(1).filter((i) => i.solution.index === k).length);
    expect(Math.min(...where)).toBeGreaterThan(15);
  });
  it('la respuesta que sale en pantalla se da por buena, en los dos idiomas', () => {
    for (const i of of(7)) for (const a of [i.solution.display.es, i.solution.display.en]) if (a) expect(matches(a, i.solution.accept, true), a).toBe(true);
    for (const i of of(4)) for (const a of [i.solution.word.es, i.solution.word.en]) expect(matches(a, i.solution.accept, true), a).toBe(true);
  });
  it('los dibujos no llevan pista', () => {
    for (const i of of(4)) expect(i.meta).toEqual({});
  });
  it('en Amigos no hay Navidad', () => {
    for (const i of items.filter((x) => x.meta.level === 'amigos' || x.round === 2 || x.round === 4)) {
      expect(JSON.stringify(i)).not.toMatch(/navid|villancic|reyes magos|nochevieja|nochebuena|turr[oó]n|pavo|christmas/i);
    }
  });
  it('el SQL del repositorio está al día', () => {
    expect(readFileSync('supabase/familion/017_mas_preguntas.sql', 'utf8')).toBe(sql(items));
  });
});

describe('preguntas ya vistas en esta tele', () => {
  it('las guarda de más antigua a más reciente, sin repetir', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    for (const r of ['1:3', '1:4', undefined, '1:3', '1:3']) markSeen(store, r);
    expect(readSeen(store)).toEqual(['1:4', '1:3']);
  });
  it('si lo guardado está roto, empieza de cero', () => {
    expect(readSeen({ getItem: () => '{oops', setItem: () => {} })).toEqual([]);
    expect(readSeen({ getItem: () => '{"a":1}', setItem: () => {} })).toEqual([]);
  });
});
