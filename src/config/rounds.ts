import { IS_FAMILION } from './edition';
import type { Tri } from '../logic/types';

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

export const ROUNDS: RoundCfg[] = [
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
    name: { es: 'Minuto para ganar', en: 'Minute to win it', ca: 'Un minut per guanyar' },
    tagline: { es: 'Todas las parejas a la vez', en: 'All pairs at once' },
    rules: [
      { es: '1 minuto por reto. 1.º 300, 2.º 200, 3.º 150 y 100 si lo completas.', en: '1 minute each. 1st 300, 2nd 200, 3rd 150, 100 if you finish.' },
      { es: 'Cada reto lo hace un miembro del equipo. Las abuelas pueden descansar.', en: 'One team member per challenge. Grandmas may sit this one out.' },
      { es: 'Si nadie termina, gana quien haya llegado más lejos.', en: 'If nobody finishes, whoever got furthest wins.' },
    ],
    seconds: null,
    maxItems: 3,
    usesPhone: false,
    color: '#d9483b',
    icon: '⏱️',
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

export const roundCfg = (n: number) => ROUNDS.find((r) => r.n === n);

export const PAIR_COLORS = ['#e5484d', '#30a46c', '#3e8ef7', '#f5b83d', '#a06cd5', '#f76b15', '#e93d82', '#12a594'];
export const pairColor = (slot: number) => PAIR_COLORS[((slot % PAIR_COLORS.length) + PAIR_COLORS.length) % PAIR_COLORS.length];

export const EMOJIS = ['🎅', '🤶', '🦌', '⛄', '🎄', '🎁', '🍪', '🔔', '⭐', '🧦', '🍫', '🐧'];

// Familion: no family-specific or Catalan-only wording.
if (IS_FAMILION) {
  const r2 = ROUNDS.find((r) => r.n === 2)!;
  r2.rules[1] = { es: 'Cada reto lo hace un miembro de la pareja: elegid quién sale.', en: 'One member of each pair does each challenge.' };
  const r4 = ROUNDS.find((r) => r.n === 4)!;
  r4.tagline = { es: 'Uno dibuja, los demás adivinan', en: 'One draws, the rest guess' };
  r4.rules[1] = { es: 'Quien dibuja gana 25 por cada pareja que acierta.', en: 'The drawers get 25 per pair that guesses.' };
  ROUNDS.find((r) => r.n === 1)!.name = { es: 'Quiz navideño', en: 'Christmas quiz' };
  const r3 = ROUNDS.find((r) => r.n === 3)!;
  r3.name = { es: 'Lo que votó la mesa', en: 'What the table voted' };
  ROUNDS.find((r) => r.n === 1)!.tagline = { es: '¿Cuánto sabéis de la Navidad?', en: 'How much do you know about Christmas?' };
  r3.tagline = { es: 'Votad en secreto y adivinad qué piensa la mesa', en: 'Vote in secret, then guess what the table thinks' };
  r3.rules = [
    { es: 'Cada persona vota en secreto desde su móvil con el QR de la tele.', en: 'Everyone votes in secret on their phone with the QR on the TV.' },
    { es: 'Luego cada equipo adivina qué opción ha votado más gente: 40 puntos por cada voto de la opción elegida.', en: 'Then each team guesses the most voted option: 40 points per vote it got.' },
  ];
  // Teams, not pairs: groups of friends can be 2 or 3.
  const team = (t: string) => t
    .replace(/Todas las parejas/g, 'Todos los equipos').replace(/todas las parejas/g, 'todos los equipos')
    .replace(/\bde la pareja\b/g, 'del equipo').replace(/\bla pareja\b/g, 'el equipo').replace(/\bLa pareja\b/g, 'El equipo')
    .replace(/\bUna pareja\b/g, 'Un equipo').replace(/\buna pareja\b/g, 'un equipo')
    .replace(/\bparejas\b/g, 'equipos').replace(/\bpareja\b/g, 'equipo');
  for (const r of ROUNDS) {
    r.tagline = { ...r.tagline, es: team(r.tagline.es) };
    r.rules = r.rules.map((x) => ({ ...x, es: team(x.es) }));
  }
  // No Catalan round here: wherever the game shows the Catalan name, show the Spanish one.
  for (const r of ROUNDS) r.name = { ...r.name, ca: r.name.es };
}
