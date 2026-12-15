// Fails if words from the family game leak into the Familion build (dist/familion).
// Run after `npm run build:familion`. Some text is kept on purpose for the TV, which talks to the
// whole room: add an exception here only with a reason.
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'dist/familion/assets';
const js = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n');

const banned = [
  'Libre · Free', 'Gana · Winner', 'Sin equipo', 'sin equipo', 'Caganers',
  // family names
  'Nana', 'Fiona', 'Sergi', 'Rachel', 'Justine', 'Jordi', 'Nuria', 'Vero',
  // talking to a team (vosotros) on the phone
  'Podéis', 'Tenéis', 'Vuestro', 'vuestro caballo', 'Apostad', 'creáis', 'os quedáis', 'Estáis dentro',
  'Mirad la tele', 'Corréis con', 'Ni ganáis ni perdéis', 'Vuestra respuesta', 'tenéis caballo',
  // the host's panel: Familion has one presenter
  'pulsad el botón',
  // pairs
  'parejas de prueba', 'Sorteo de parejas', 'sorteo de parejas', 'Aún no hay parejas', 'otras parejas',
  // English subtitles of the family game
  'Pick a horse', 'Place your bet', 'Congratulations!', 'Special prizes', 'Watch the TV',
  'Everyone on their own phone', 'Let the game begin', 'scoreboard stays secret', 'Write the funniest answer ·', 'Vote for your favourite',
  'Nobody got it', '`Scoreboard`', '`Ready?`',
  'New leader', 'Final stretch', 'Photo finish', 'Repetición · Replay', '¡A votar! · Vote!',
  'Categoría · Category', 'Dibuja · Drawing', 'No letters or numbers', 'Write just one answer', 'Give the phone to the youngest', 'Merry Christmas', 'Thanks for playing', 'Tap your pair',
  // (English data that Familion keeps but never shows, such as the rounds' and awards' en fields, is not checked here.)
];

// Neither build may point at a local Supabase (VITE_SUPABASE_URL is only for tests on this machine).
for (const d of ['dist/assets', dir]) {
  const all = readdirSync(d).filter((f) => f.endsWith('.js')).map((f) => readFileSync(`${d}/${f}`, 'utf8')).join('\n');
  if (/127\.0\.0\.1:543|localhost:543/.test(all)) {
    console.error(`✗ ${d} apunta a un Supabase local: vuelve a compilar sin VITE_SUPABASE_URL.`);
    process.exit(1);
  }
}

const found = banned.filter((w) => js.includes(w));
if (found.length) {
  for (const w of found) {
    const i = js.indexOf(w);
    console.error(`✗ "${w}": …${js.slice(Math.max(0, i - 80), i + 60).replace(/\s+/g, ' ')}…`);
  }
  console.error(`\nFamilion lleva ${found.length} texto(s) del juego familiar.`);
  process.exit(1);
}
console.log('✓ Familion sin textos del juego familiar');
