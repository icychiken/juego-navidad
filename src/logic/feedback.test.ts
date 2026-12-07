import { describe, expect, it } from 'vitest';
import { cleanForm, EMPTY_FORM, formProblem, isEmail, summarize, type FeedbackRow } from './feedback';

describe('formulario de opinión', () => {
  it('reconoce emails válidos e inválidos', () => {
    expect(isEmail('ana@gmail.com')).toBe(true);
    expect(isEmail(' ana@gmail.com ')).toBe(true);
    expect(isEmail('ana@gmail')).toBe(false);
    expect(isEmail('ana gmail.com')).toBe(false);
  });

  it('no deja enviar un formulario vacío', () => {
    expect(formProblem(EMPTY_FORM)).toBe('empty');
    expect(formProblem({ ...EMPTY_FORM, liked: 'el dibujo' })).toBeNull();
    expect(formProblem({ ...EMPTY_FORM, would_pay: 'no' })).toBeNull();
  });

  it('pide permiso para guardar el email', () => {
    expect(formProblem({ ...EMPTY_FORM, email: 'ana@gmail.com' })).toBe('consent');
    expect(formProblem({ ...EMPTY_FORM, email: 'ana@gmail.com', notify: true })).toBeNull();
    expect(formProblem({ ...EMPTY_FORM, email: 'ana@', notify: true })).toBe('email');
  });

  it('quita el precio si no pagarían', () => {
    expect(cleanForm({ ...EMPTY_FORM, would_pay: 'no', price: '3-5' }).price).toBeNull();
    expect(cleanForm({ ...EMPTY_FORM, would_pay: 'quizas', price: '3-5' }).price).toBe('3-5');
    expect(cleanForm({ ...EMPTY_FORM, notify: true }).notify).toBe(false);
  });

  it('resume las respuestas para el panel', () => {
    const row = (p: Partial<FeedbackRow>): FeedbackRow => ({ ...EMPTY_FORM, source: '', created_at: '', updated_at: '', ...p });
    const s = summarize([
      row({ would_pay: 'si', price: '3-5', email: 'Ana@gmail.com', notify: true }),
      row({ would_pay: 'si', price: '3-5', email: 'ana@gmail.com', notify: true }),
      row({ would_pay: 'no' }),
    ]);
    expect(s.total).toBe(3);
    expect(s.pay).toEqual({ no: 1, quizas: 0, si: 2 });
    expect(s.price['3-5']).toBe(2);
    expect(s.emails).toEqual(['ana@gmail.com']);
  });
});
