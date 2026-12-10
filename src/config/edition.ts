/**
 * Two builds of the same game:
 *  - familia  (default): our family's Christmas game, one game at a time, presenter PIN.
 *  - familion (VITE_EDITION=familion): the public version, one room per game with a 4-letter code,
 *    no family names or questions, a separate database.
 */
export const EDITION: 'familia' | 'familion' = import.meta.env.VITE_EDITION === 'familion' ? 'familion' : 'familia';
export const IS_FAMILION = EDITION === 'familion';
export const BRAND = IS_FAMILION ? 'Familion' : 'Juego de Navidad';
export const SLOGAN = 'Toda la familia en la misma partida';
/** English subtitles (the family has English speakers). Familion is Spanish only for now: flip this to show them. */
export const SHOW_EN = !IS_FAMILION;
