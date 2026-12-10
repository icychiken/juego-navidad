import { IS_FAMILION } from './edition';
import type { Tri } from '../logic/types';
import { FAMILY_FINAL, type FinalRules } from '../logic/scoring';

export interface RoundCfg {
  n: number;
  name: Tri;
  tagline: Tri;
  rules: Tri[];
  /** Seconds for the main play timer (null = the host starts it by hand). */
  seconds: number | null;
  /** Extra timer for step 1 (R5 voting, R7 answering). */
  seconds2?: number;
  /** Max items played (null = all loaded). */
  maxItems?: number;
  usesPhone: boolean;
  color: string;
  icon: string;
}

/** Our family's game: teams, Spanish + English (+ Catalan in round 4). */
const FAMILIA_ROUNDS: RoundCfg[] = [
  {
    n: 1,
    name: { es: 'Quiz familiar', en: 'Family quiz', ca: 'Qüestionari familiar' },
    tagline: { es: '¿Cuánto conocéis a la familia?', en: 'How well do you know the family?' },
    rules: [
      { es: '20 segundos por pregunta. 100 puntos por acertar y hasta 50 más por rapidez.', en: '20 seconds per question. 100 points if right, up to 50 more for speed.' },
      { es: 'En las preguntas del peque contesta el más joven de la pareja.', en: 'On "little one" questions the youngest answers.' },
    ],
    seconds: 20,
    maxItems: 11,
    usesPhone: true,
    color: '#e8b04b',
    icon: '❓',
  },
  {
    n: 2,
    name: { es: 'Tararea y adivina', en: 'Hum and guess', ca: 'Taral·leja i endevina' },
    tagline: { es: 'Una pareja tararea, las demás adivinan', en: 'One pair hums, the rest guess' },
    rules: [
      { es: 'Por turnos, a una pareja le sale una canción en el móvil y uno de los dos la tararea, sin decir la letra. 60 segundos.', en: 'In turns, one pair gets a song and one of them hums it, no lyrics. 60 seconds.' },
      { es: 'Las demás parejas escriben la canción (100), el grupo o artista (50) y el año (50 si lo clavan, 25 a 5 años o menos).', en: 'The other pairs write the song (100), the artist (50) and the year (50 exact, 25 within 5 years).' },
      { es: 'La pareja que tararea gana 25 por cada pareja que acierta la canción.', en: 'The humming pair gets 25 per pair that guesses the song.' },
    ],
    seconds: 60,
    maxItems: 12,
    usesPhone: true,
    color: '#d9483b',
    icon: '🎤',
  },
  {
    n: 3,
    name: { es: 'Lo que dijo la familia', en: 'The family said…', ca: 'El que va dir la família' },
    tagline: { es: 'Adivina lo que más respondió la familia', en: 'Guess the family’s top answers' },
    rules: [
      { es: 'Cada pareja escribe una sola respuesta: la que creáis que más dijo la familia. Cada familiar que dijo lo mismo vale 40 puntos.', en: 'Each pair writes just one answer. Each relative who said the same is worth 40 points.' },
    ],
    seconds: 60,
    maxItems: 7,
    usesPhone: true,
    color: '#3f9b6b',
    icon: '👨‍👩‍👧‍👦',
  },
  {
    n: 4,
    name: { es: '¡Dibújalo!', en: 'Draw it!', ca: 'Dibuixa-ho!' },
    tagline: { es: 'La ronda en catalán', en: 'The Catalan round', ca: 'La ronda en català' },
    rules: [
      { es: 'Una pareja dibuja en su móvil y el resto adivina. 1.º 150, resto 75.', en: 'One pair draws on their phone, the rest guess. 1st 150, others 75.' },
      { es: 'Escribirlo en catalán: +25. Quien dibuja gana 25 por cada pareja que acierta.', en: 'Written in Catalan: +25. The drawers get 25 per pair that guesses.', ca: 'Escriure-ho en català: +25 punts!' },
    ],
    seconds: 60,
    usesPhone: true,
    color: '#f2c14e',
    icon: '🎨',
  },
  {
    n: 5,
    name: { es: 'Respuestas locas', en: 'Crazy answers', ca: 'Respostes boges' },
    tagline: { es: 'La más votada se lleva el premio', en: 'Most votes wins' },
    rules: [
      { es: 'Escribid la respuesta más graciosa. Luego votad la mejor (no la vuestra).', en: 'Write the funniest answer, then vote for the best (not yours).' },
      { es: '30 puntos por voto y 100 extra a la más votada.', en: '30 points per vote, 100 extra for the top answer.' },
    ],
    seconds: 60,
    seconds2: 30,
    maxItems: 4,
    usesPhone: true,
    color: '#b05cc4',
    icon: '😂',
  },
  {
    n: 6,
    name: { es: 'La gran carrera', en: 'The big race', ca: 'La gran cursa' },
    tagline: { es: 'Elegid caballo, apostad y que gane el mejor', en: 'Pick a horse, place your bet' },
    rules: [
      { es: 'Cada equipo elige un caballo en el móvil. El que lo coge primero se lo queda.', en: 'Each team picks a horse on the phone. First come, first served.' },
      { es: 'Apuesta mínima de 200 puntos. 1.º ×3, 2.º ×1, 3.º recupera, del 4.º al 6.º se pierde.', en: 'Minimum bet 200. 1st ×3, 2nd ×1, 3rd breaks even, 4th–6th lose the bet.' },
    ],
    seconds: 45,
    seconds2: 30,
    usesPhone: true,
    color: '#3b8fd9',
    icon: '🏇',
  },
  {
    n: 7,
    name: { es: 'La gran final', en: 'The grand final', ca: 'La gran final' },
    tagline: { es: '6 preguntas, 6 apuestas', en: '6 questions, 6 bets' },
    rules: [
      { es: 'En cada pregunta primero veis el tema y apostáis de 0 a 300 puntos. Luego sale la pregunta.', en: 'For each question you first see the topic and bet 0–300 points. Then the question appears.' },
      { es: 'Aciertas: ganas lo apostado. Fallas: lo pierdes.', en: 'Right: win your bet. Wrong: lose it.' },
      { es: 'En las de años gana quien más se acerque. Clavarlo vale el doble.', en: 'In year questions the closest wins. Exact year pays double.' },
    ],
    seconds: 30,
    seconds2: 45,
    maxItems: 6,
    usesPhone: true,
    color: '#e8b04b',
    icon: '🎲',
  },
];

/** Familion: one player per phone, Spanish only, no family names or Catalan. */
const FAMILION_ROUNDS: RoundCfg[] = [
  {
    n: 1,
    name: { es: 'Cultura general', en: 'General knowledge' },
    tagline: { es: '¿Cuánto sabes?', en: 'How much do you know?' },
    rules: [{ es: '20 segundos por pregunta. 100 puntos por acertar y hasta 50 más por rapidez.', en: '20 seconds per question. 100 points if right, up to 50 more for speed.' }],
    seconds: 20, maxItems: 11, usesPhone: true, color: '#e8b04b', icon: '❓',
  },
  {
    n: 2,
    name: { es: 'Tararea y adivina', en: 'Hum and guess' },
    tagline: { es: 'Uno tararea, el resto adivina', en: 'One hums, the rest guess' },
    rules: [
      { es: 'Por turnos, a uno le sale una canción en el móvil y la tararea sin decir la letra. 60 segundos.', en: 'In turns, one player gets a song and hums it, no lyrics. 60 seconds.' },
      { es: 'Los demás escriben la canción (100), el grupo o artista (50) y el año (50 si lo clavas, 25 si fallas por 5 años o menos).', en: 'The rest write the song (100), the artist (50) and the year (50 exact, 25 within 5 years).' },
      { es: 'Quien tararea gana 25 por cada uno que acierta la canción.', en: 'The hummer gets 25 per player who guesses the song.' },
    ],
    seconds: 60, maxItems: 12, usesPhone: true, color: '#d9483b', icon: '🎤',
  },
  {
    n: 3,
    name: { es: 'Lo que votó la mesa', en: 'What the table voted' },
    tagline: { es: '¿Quién es más probable que…?', en: 'Who is most likely to…?' },
    rules: [
      { es: '¿Quién es más probable que…? Todos votasteis en secreto en la encuesta del principio.', en: 'Who is most likely to…? Everyone voted in secret at the start.' },
      { es: 'Ahora adivina quién salió más votado: 40 puntos por cada voto que recibió.', en: 'Now guess who got the most votes: 40 points per vote that person got.' },
    ],
    seconds: 60, maxItems: 7, usesPhone: true, color: '#3f9b6b', icon: '👨‍👩‍👧‍👦',
  },
  {
    n: 4,
    name: { es: '¡Dibújalo!', en: 'Draw it!' },
    tagline: { es: 'Uno dibuja, los demás adivinan', en: 'One draws, the rest guess' },
    rules: [
      { es: 'Por turnos, uno dibuja en su móvil y el resto adivina. 1.º 150, los demás 75.', en: 'In turns, one draws on the phone, the rest guess. 1st 150, others 75.' },
      { es: 'A mitad de tiempo sale una pista. Quien dibuja gana 25 por cada uno que acierta.', en: 'Halfway through a hint appears. The drawer gets 25 per right guess.' },
    ],
    seconds: 60, usesPhone: true, color: '#f2c14e', icon: '🎨',
  },
  {
    n: 5,
    name: { es: 'Respuestas locas', en: 'Crazy answers' },
    tagline: { es: 'La más votada se lleva el premio', en: 'Most votes wins' },
    rules: [
      { es: 'Escribe la respuesta más graciosa. Luego vota la mejor (no la tuya).', en: 'Write the funniest answer, then vote for the best (not yours).' },
      { es: '30 puntos por voto y 100 extra a la más votada.', en: '30 points per vote, 100 extra for the top answer.' },
    ],
    seconds: 60, seconds2: 30, maxItems: 4, usesPhone: true, color: '#b05cc4', icon: '😂',
  },
  {
    n: 6,
    name: { es: 'La gran carrera', en: 'The big race' },
    tagline: { es: 'Elige caballo, apuesta y que gane el mejor', en: 'Pick your horse and bet' },
    rules: [
      { es: 'Cada uno elige un caballo en el móvil. El que lo coge primero se lo queda.', en: 'Each player picks a horse. First come, first served.' },
      { es: 'Apuesta mínima de 100 puntos. 1.º ×3, 2.º ×1, 3.º recupera, del 4.º al 6.º se pierde.', en: 'Minimum bet 100. 1st ×3, 2nd ×1, 3rd breaks even, 4th–6th lose the bet.' },
    ],
    seconds: 45, seconds2: 30, usesPhone: true, color: '#3b8fd9', icon: '🏇',
  },
  {
    n: 7,
    name: { es: 'La gran final', en: 'The grand final' },
    tagline: { es: '6 preguntas, 6 apuestas', en: '6 questions, 6 bets' },
    rules: [
      { es: 'Primero ves el tema y apuestas desde 100 hasta todos tus puntos. Luego sale la pregunta.', en: 'First you see the topic and bet from 100 up to all your points. Then the question appears.' },
      { es: 'Aciertas: ganas lo apostado. Fallas: lo pierdes. En las de años: exacto, todo; a 5 años o menos, la mitad.', en: 'Right: win your bet. Wrong: lose it. Years: exact wins all, within 5 years half.' },
      { es: '¿Te quedan menos de 100 puntos? No apuestas: cada acierto te da 200.', en: 'Under 100 points? No bet: each right answer gives you 200.' },
    ],
    seconds: 30, seconds2: 45, maxItems: 6, usesPhone: true, color: '#e8b04b', icon: '🎲',
  },
];

export const ROUNDS: RoundCfg[] = IS_FAMILION ? FAMILION_ROUNDS : FAMILIA_ROUNDS;

export const roundCfg = (n: number) => ROUNDS.find((r) => r.n === n);

export const PAIR_COLORS = ['#e5484d', '#30a46c', '#3e8ef7', '#f5b83d', '#a06cd5', '#f76b15', '#e93d82', '#12a594'];
export const pairColor = (slot: number) => PAIR_COLORS[((slot % PAIR_COLORS.length) + PAIR_COLORS.length) % PAIR_COLORS.length];

export const EMOJIS = ['🎅', '🤶', '🦌', '⛄', '🎄', '🎁', '🍪', '🔔', '⭐', '🧦', '🍫', '🐧'];

/** Final bets. Familion: from 100 to everything you have; under 100 you do not bet and each right answer gives 200. */
export const FINAL_RULES: FinalRules = IS_FAMILION
  ? { minBet: 100, maxBet: Infinity, rescueBelow: 100, rescuePoints: 200, yearBands: true }
  : FAMILY_FINAL;

/** Familion is played one person per phone. */
export const SOLO = IS_FAMILION;
