/**
 * Familion: the bank questions this TV has already shown ('round:number', oldest first), so that the next
 * room gets others. The database deals first what is not on the list, then what was shown longest ago.
 */
export const SEEN_KEY = 'familion-vistas';
/** More than the whole bank: nothing is forgotten before every question has been shown. */
const MAX = 1000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function readSeen(store: Store): string[] {
  try {
    const x: unknown = JSON.parse(store.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(x) ? x.filter((r): r is string => typeof r === 'string') : [];
  } catch { return []; }
}

export function markSeen(store: Store, ref: string | undefined): void {
  if (!ref) return;
  const list = readSeen(store);
  if (list.at(-1) === ref) return;
  try { store.setItem(SEEN_KEY, JSON.stringify([...list.filter((r) => r !== ref), ref].slice(-MAX))); } catch { /* private mode */ }
}
