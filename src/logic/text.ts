/** Lowercase, strip accents and anything that is not a letter or digit. */
export function normalize(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * True when `guess` matches any accepted answer. Strict = same normalized text.
 * Loose also accepts one containing the other (both ≥ 4 chars), for free-text rounds.
 */
export function matches(guess: string, accepted: string[], loose = false): boolean {
  const g = normalize(guess);
  if (!g) return false;
  return accepted.some((a) => {
    const n = normalize(a);
    if (!n) return false;
    if (n === g) return true;
    return loose && g.length >= 4 && n.length >= 4 && (g.includes(n) || n.includes(g));
  });
}
