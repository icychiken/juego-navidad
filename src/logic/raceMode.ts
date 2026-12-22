/** The three ways the TV can draw the race, from the most to the least demanding. Same race in all. */
export type RaceMode = '3d' | '2d' | 'classic';
export const RACE_MODES: RaceMode[] = ['3d', '2d', 'classic'];

/** What to show when a drawing fails or this screen is too slow for it. */
export const simplerMode = (m: RaceMode): RaceMode => RACE_MODES[Math.min(RACE_MODES.length - 1, RACE_MODES.indexOf(m) + 1)];
/** The C key goes round the three. */
export const nextMode = (m: RaceMode): RaceMode => RACE_MODES[(RACE_MODES.indexOf(m) + 1) % RACE_MODES.length];
/**
 * The drawing remembered on this screen. `legacy` is the switch from before the 3D race: a screen
 * that had already fallen back to the classic race stays there, because it could not even do 2D.
 */
export const savedMode = (saved: string | null, legacy: string | null): RaceMode =>
  RACE_MODES.includes(saved as RaceMode) ? (saved as RaceMode) : legacy === '1' ? 'classic' : '3d';
