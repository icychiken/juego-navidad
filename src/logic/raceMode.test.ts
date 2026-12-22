import { describe, expect, it } from 'vitest';
import { nextMode, savedMode, simplerMode } from './raceMode';

describe('modo de la carrera', () => {
  it('baja de 3D a la 2D y de ahí a la clásica, y no pasa de ahí', () => {
    expect(simplerMode('3d')).toBe('2d');
    expect(simplerMode('2d')).toBe('classic');
    expect(simplerMode('classic')).toBe('classic');
  });
  it('la tecla C da la vuelta a las tres', () => {
    expect(['3d', '2d', 'classic'].map((m) => nextMode(m as '3d'))).toEqual(['2d', 'classic', '3d']);
  });
  it('sale en 3D salvo que esta pantalla recuerde otra cosa', () => {
    expect(savedMode(null, null)).toBe('3d');
    expect(savedMode(null, '0')).toBe('3d');
    expect(savedMode(null, '1')).toBe('classic');
    expect(savedMode('2d', '1')).toBe('2d');
    expect(savedMode('basura', null)).toBe('3d');
  });
});
