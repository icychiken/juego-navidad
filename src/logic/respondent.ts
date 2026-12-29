type Store = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem'>;

/** Phones that sent an opinion before 29 Dec 2026 kept a single id under this bare key. */
const PREFIX = 'familion-respondent';

/**
 * One id per phone and room for the opinion at the end of the game. The database keeps one opinion per
 * id, so a second game on the same phone adds its own instead of replacing the previous one.
 */
export function respondentFor(room: string, store: () => Store = () => localStorage): string {
  const k = `${PREFIX}-${room}`;
  let id = '';
  try { id = store().getItem(k) ?? ''; } catch { /* private mode */ }
  if (!id) { id = crypto.randomUUID(); try { store().setItem(k, id); } catch { /* ignore */ } }
  return id;
}

/** Every opinion id of this phone, to delete them all from the privacy page. */
export function allRespondents(store: () => Store = () => localStorage): string[] {
  const ids: string[] = [];
  try {
    const st = store(); // reading localStorage itself can throw when the browser blocks it
    for (let i = 0; i < st.length; i++) {
      const k = st.key(i);
      const id = k === PREFIX || k?.startsWith(`${PREFIX}-`) ? st.getItem(k!) : '';
      if (id) ids.push(id);
    }
  } catch { /* private mode */ }
  return ids;
}
