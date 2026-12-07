import { normalize } from './text';
import type { BoardSlot } from './scoring';

export interface SurveyResp { respondent: string; idx: number; name: string; answer: string }

export interface Group {
  key: string;
  label: string;
  en?: string;
  texts: string[];
  respondents: string[];
  onBoard: boolean;
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** Grouping key: normalized text without a plural ending, so "turrón" and "turrones" land together. */
export function stem(t: string): string {
  const n = normalize(t);
  if (n.length > 5 && /[^aeiou]es$/.test(n)) return n.slice(0, -2);
  if (n.length > 3 && n.endsWith('s') && !n.endsWith('ss')) return n.slice(0, -1);
  return n;
}

/** Most common original spelling of a set of answers. */
function commonest(texts: string[]): string {
  const c = new Map<string, number>();
  for (const t of texts) c.set(t, (c.get(t) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/**
 * Groups the answers to one survey question. Answers already linked to a saved board slot
 * (by its text or aliases) join that slot; the rest are grouped by normalized text.
 * Slots of a saved board start ticked; with no saved board the `max` most repeated start ticked.
 */
export function buildGroups(responses: SurveyResp[], idx: number, board: BoardSlot[] = [], max = 5): Group[] {
  const rs = responses.filter((r) => r.idx === idx && r.answer.trim());
  const slots = board.map((s, i) => ({
    key: `b${i}`, label: s.text.es, en: s.text.en,
    names: new Set([s.text.es, s.text.en ?? '', ...(s.aliases ?? [])].map(stem).filter(Boolean)),
    texts: [] as string[], respondents: [] as string[],
  }));
  const free = new Map<string, { texts: string[]; respondents: string[] }>();
  for (const r of rs) {
    const n = stem(r.answer);
    if (!n) continue;
    const slot = slots.find((s) => s.names.has(n));
    if (slot) { slot.texts.push(r.answer.trim()); slot.respondents.push(r.respondent); continue; }
    const g = free.get(n) ?? { texts: [], respondents: [] };
    g.texts.push(r.answer.trim()); g.respondents.push(r.respondent);
    free.set(n, g);
  }
  const fromBoard: Group[] = slots
    .filter((s) => s.respondents.length > 0 || rs.length === 0)
    .map((s) => ({ key: s.key, label: s.label, en: s.en, texts: uniq(s.texts), respondents: uniq(s.respondents), onBoard: true }));
  const fromFree: Group[] = [...free.entries()].map(([n, g]) => ({
    key: `n:${n}`, label: commonest(g.texts), texts: uniq(g.texts), respondents: uniq(g.respondents), onBoard: false,
  }));
  const all = [...fromBoard, ...fromFree].sort((a, b) => b.respondents.length - a.respondents.length || a.label.localeCompare(b.label));
  if (fromBoard.length === 0) all.slice(0, max).forEach((g) => { if (g.respondents.length > 0) g.onBoard = true; });
  return all;
}

/** Joins several groups into the biggest of them. */
export function mergeGroups(groups: Group[], keys: string[]): Group[] {
  const picked = groups.filter((g) => keys.includes(g.key));
  if (picked.length < 2) return groups;
  const main = [...picked].sort((a, b) => b.respondents.length - a.respondents.length)[0];
  const merged: Group = {
    ...main,
    texts: uniq(picked.flatMap((g) => g.texts)),
    respondents: uniq(picked.flatMap((g) => g.respondents)),
    onBoard: picked.some((g) => g.onBoard),
  };
  return groups
    .filter((g) => !keys.includes(g.key) || g.key === main.key)
    .map((g) => (g.key === main.key ? merged : g))
    .sort((a, b) => b.respondents.length - a.respondents.length);
}

/** The board for round 3: ticked groups, most repeated first; count = people who gave that answer. */
export function toBoard(groups: Group[]): BoardSlot[] {
  return groups
    .filter((g) => g.onBoard)
    .sort((a, b) => b.respondents.length - a.respondents.length)
    .map((g) => ({
      text: { es: g.label.trim(), ...(g.en?.trim() ? { en: g.en.trim() } : {}) },
      count: g.respondents.length,
      aliases: uniq(g.texts.filter((t) => normalize(t) !== normalize(g.label))),
    }));
}

/** Board of a voted question: every option with how many people chose it. */
export function voteBoard(options: { es: string; en?: string }[], votes: { answer: string }[], dropZero = false) {
  const all = options.map((o) => ({
    text: { es: o.es, ...(o.en ? { en: o.en } : {}) },
    count: votes.filter((v) => v.answer === o.es).length,
  }));
  return dropZero ? all.filter((b) => b.count > 0) : all;
}
