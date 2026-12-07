/** Opinion form shared by the family game and the public test: options, checks and summary for the panel. */

export type WouldPay = 'no' | 'quizas' | 'si';
export type Price = '<3' | '3-5' | '5-10' | '>10';

export type FeedbackForm = {
  liked: string;
  change: string;
  would_pay: WouldPay | null;
  price: Price | null;
  email: string;
  notify: boolean;
};

export type FeedbackRow = FeedbackForm & { source: string; created_at: string; updated_at: string };

export const PAY_OPTIONS: { v: WouldPay; es: string; en: string }[] = [
  { v: 'no', es: 'No', en: 'No' },
  { v: 'quizas', es: 'Quizás', en: 'Maybe' },
  { v: 'si', es: 'Sí', en: 'Yes' },
];

export const PRICE_OPTIONS: { v: Price; label: string }[] = [
  { v: '<3', label: 'Menos de 3 €' },
  { v: '3-5', label: '3–5 €' },
  { v: '5-10', label: '5–10 €' },
  { v: '>10', label: 'Más de 10 €' },
];

export const EMPTY_FORM: FeedbackForm = { liked: '', change: '', would_pay: null, price: null, email: '', notify: false };

export function isEmail(s: string): boolean {
  const t = s.trim();
  return t.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t);
}

/** What is wrong with the form before sending, or null if it can be sent. Mirrors submit_feedback in Supabase. */
export function formProblem(f: FeedbackForm): 'empty' | 'email' | 'consent' | null {
  const email = f.email.trim();
  if (email && !isEmail(email)) return 'email';
  if (email && !f.notify) return 'consent';
  if (!f.liked.trim() && !f.change.trim() && !f.would_pay && !email) return 'empty';
  return null;
}

/** The price only makes sense if they would (maybe) pay. */
export function cleanForm(f: FeedbackForm): FeedbackForm {
  const email = f.email.trim();
  return {
    ...f,
    liked: f.liked.trim(),
    change: f.change.trim(),
    price: f.would_pay === 'si' || f.would_pay === 'quizas' ? f.price : null,
    email,
    notify: email ? f.notify : false,
  };
}

export type FeedbackSummary = {
  total: number;
  pay: Record<WouldPay, number>;
  price: Record<Price, number>;
  emails: string[];
};

export function summarize(rows: FeedbackRow[]): FeedbackSummary {
  const pay: Record<WouldPay, number> = { no: 0, quizas: 0, si: 0 };
  const price: Record<Price, number> = { '<3': 0, '3-5': 0, '5-10': 0, '>10': 0 };
  const emails = new Set<string>();
  for (const r of rows) {
    if (r.would_pay) pay[r.would_pay]++;
    if (r.price) price[r.price]++;
    if (r.email && r.notify) emails.add(r.email.toLowerCase());
  }
  return { total: rows.length, pay, price, emails: [...emails] };
}
