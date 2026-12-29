// Convierte scripts/banco/preguntas.txt en supabase/familion/017_mas_preguntas.sql.
// Uso: node scripts/banco/generar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const LEVELS = ['facil', 'intermedio', 'dificil', 'extremo'];
const tri = (s) => { const [es, en] = s.split('~').map((x) => x.trim()); return en && en !== es ? { es, en } : { es }; };
const list = (s) => (s ?? '').split(';').map((x) => x.trim()).filter(Boolean);
/** Baraja siempre igual para el mismo texto, así regenerar el SQL no cambia el orden. */
const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; };
const shuffle = (a, rnd) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const numeric = (o) => /^[\d.,]+( km\/s)?$/.test(o.es);
const value = (o) => (o.es.includes('km/s') ? Number(o.es.replace(/\D/g, '')) : Number(o.es.replace(',', '.')));

export function leer(texto = readFileSync(here('preguntas.txt'), 'utf8')) {
  const out = [];
  let sec = '', sub = '', n = 0;
  for (const raw of texto.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) { [sec, sub = ''] = line.slice(1).split(' '); n = 0; continue; }
    const f = line.split('|').map((x) => x.trim());
    const lv = LEVELS.indexOf(sub);
    const meta = lv > 0 ? { difficulty: sub } : {};
    if (sec === 'quiz') {
      const opts = f.slice(1).map(tri);
      const order = opts.every(numeric) ? [...opts].sort((a, b) => value(a) - value(b)) : shuffle(opts, seed(f[0]));
      out.push({ round: 1, idx: lv * 100 + 10 + n, kind: 'choice', prompt: tri(f[0]), options: order, solution: { index: order.indexOf(opts[0]) }, meta });
    } else if (sec === 'final') {
      const year = /^\d{4}$/.test(f[2]) ? Number(f[2]) : null;
      out.push({ round: 7, idx: lv * 100 + 6 + n, kind: year ? 'final_year' : 'final', prompt: { category: tri(f[0]), question: tri(f[1]) }, options: null,
        solution: { ...(year ? { year } : {}), accept: year ? [f[2]] : list(f[3]), display: tri(f[2]) }, meta });
    } else if (sec === 'encuesta') {
      out.push({ round: 3, idx: (sub === 'amigos' ? 106 : 20) + n, kind: 'survey', prompt: tri(line), options: null, solution: null, meta: { vote: 'people', level: sub } });
    } else if (sec === 'locas') {
      out.push({ round: 5, idx: (sub === 'amigos' ? 104 : 4) + n, kind: 'quip', prompt: tri(line), options: null, solution: null, meta: sub === 'amigos' ? { level: sub } : {} });
    } else if (sec === 'canciones') {
      out.push({ round: 2, idx: 14 + n, kind: 'hum', prompt: {}, options: null, solution: { song: { title: f[0], artist: f[1], year: Number(f[2]) }, accept_title: list(f[3]), accept_artist: list(f[4]) }, meta: {} });
    } else if (sec === 'dibujos') {
      const word = tri(f[0]);
      out.push({ round: 4, idx: 12 + n, kind: 'draw', prompt: {}, options: null, solution: { word: { en: word.es, ...word }, accept: list(f[1]) }, meta: { pista: { es: f[2] } } });
    } else throw new Error(`Sección desconocida: ${sec}`);
    n++;
  }
  return out;
}

export function sql(items) {
  const q = (v) => (v === null ? 'null' : `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb`);
  const rows = items.map((i) => `('BANK',${i.round},${i.idx},'${i.kind}',${q(i.prompt)},${q(i.options)},${q(i.solution)},${q(i.meta)})`);
  return `-- Generado por scripts/banco/generar.mjs a partir de scripts/banco/preguntas.txt: no editar a mano.
-- Familion: ${items.length} preguntas más en el banco. Las salas ya creadas no cambian. Se puede ejecutar más de una vez.
-- Ejecutar DESPUÉS de 016: sin el sorteo, cada sala copiaría el banco entero.
insert into public.items(room, round, idx, kind, prompt, options, solution, meta) values
${rows.join(',\n')}
on conflict (room, round, idx) do update
  set kind = excluded.kind, prompt = excluded.prompt, options = excluded.options, solution = excluded.solution, meta = excluded.meta;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const items = leer();
  writeFileSync(here('../../supabase/familion/017_mas_preguntas.sql'), sql(items));
  console.log(`${items.length} preguntas`);
}
