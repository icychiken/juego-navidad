import { ROOM } from './room';

/** One id per person's phone and room: their vote in the on-the-spot survey (round 3). */
export function voterId(): string {
  const k = `familion-voto-${ROOM}`;
  let id = '';
  try { id = localStorage.getItem(k) ?? ''; } catch { /* private mode */ }
  if (!id) { id = crypto.randomUUID(); try { localStorage.setItem(k, id); } catch { /* ignore */ } }
  return id;
}
