import { LittleNotice } from '../tv/little';
import { useEffect, useMemo, useState } from 'react';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { Game, Item, Pair, ScoreEvent } from '../../logic/types';
import { Knit, Snow } from '../../components/common';
import { Ceremony, ScoresReveal } from '../tv/show';
import { R1, R2, R3, R4, R5, R7 } from '../tv/rounds';
import { Lobby, RoundIntro } from '../tv/Tv';
import type { Stroke } from '../../lib/draw';

/**
 * Public preview of the TV show screens with made-up teams and questions (no presenter PIN, no
 * real data): the scoreboard between rounds, the quiz and board reveals, and the final ceremony.
 */
const SCREENS = {
  listos: 'Empieza el juego', peque: 'Aviso: pregunta del peque', vasos: 'Reto: vasos con globo', papel: 'Reto: pies de elfo', caja: 'Reto: sacude la caja', calcetines: 'Reto: canasta de calcetines', galleta: 'Reto: galleta en la frente', intro: 'Presentación de ronda', marcador: 'Marcador entre rondas', r1: 'Revelar respuesta (ronda 1)',
  r2: 'Reto con reloj (ronda 2)', r3: 'Tablero (ronda 3)', r4: 'Dibujo en directo (ronda 4)', r5: 'Votos (ronda 5)',
  r7: 'Apuesta y resultado (ronda 7)', podio: 'Ceremonia final',
} as const;
type Screen = keyof typeof SCREENS;
const STEPS: Record<Screen, number> = { listos: 0, peque: 0, vasos: 0, papel: 0, caja: 0, calcetines: 0, galleta: 0, intro: 6, marcador: 0, r1: 0, r2: 0, r3: 7, r4: 0, r5: 0, r7: 1, podio: 5 };

// A reindeer drawn stroke by stroke for the drawing round (normalised 0..1 canvas coordinates).
const ring = (cx: number, cy: number, rx: number, ry: number, n = 36): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);
const REINDEER: Stroke[] = [
  { id: 'h', color: '#7a4a2a', w: 0.014, pts: ring(0.5, 0.58, 0.17, 0.21) },
  { id: 'al', color: '#7a4a2a', w: 0.012, pts: [[0.42, 0.4], [0.36, 0.26], [0.3, 0.14], [0.24, 0.1]] },
  { id: 'al2', color: '#7a4a2a', w: 0.012, pts: [[0.35, 0.24], [0.42, 0.13]] },
  { id: 'ar', color: '#7a4a2a', w: 0.012, pts: [[0.58, 0.4], [0.64, 0.26], [0.7, 0.14], [0.76, 0.1]] },
  { id: 'ar2', color: '#7a4a2a', w: 0.012, pts: [[0.65, 0.24], [0.58, 0.13]] },
  { id: 'el', color: '#7a4a2a', w: 0.012, pts: [[0.35, 0.47], [0.25, 0.42], [0.33, 0.53]] },
  { id: 'er', color: '#7a4a2a', w: 0.012, pts: [[0.65, 0.47], [0.75, 0.42], [0.67, 0.53]] },
  { id: 'eyl', color: '#102a20', w: 0.03, pts: [[0.44, 0.52], [0.445, 0.525]] },
  { id: 'eyr', color: '#102a20', w: 0.03, pts: [[0.56, 0.52], [0.565, 0.525]] },
  { id: 'n', color: '#c8323b', w: 0.035, pts: ring(0.5, 0.7, 0.04, 0.035, 18) },
];
const partial = (k: number): Stroke[] => {
  let left = Math.floor(k);
  const out: Stroke[] = [];
  for (const s of REINDEER) { if (left <= 0) break; out.push({ ...s, pts: s.pts.slice(0, Math.max(2, Math.min(s.pts.length, left))) }); left -= s.pts.length; }
  return out;
};
const REINDEER_PTS = REINDEER.reduce((a, s) => a + s.pts.length, 0);

const reto = (anim: string, es: string, materials: string): Item => ({ round: 2, idx: 0, kind: 'challenge', prompt: { es }, options: null, solution: null, meta: { anim, materials } } as unknown as Item);
const RETOS: Record<'vasos' | 'papel' | 'caja' | 'calcetines' | 'galleta', Item> = {
  calcetines: reto('calcetines', 'Canasta de calcetines: haced 5 bolas con calcetines y encestadlas en un cesto a tres pasos', '5 pares de calcetines y 1 cesto u olla por equipo'),
  galleta: reto('galleta', 'Galleta en la frente: llevadla hasta la boca sin manos, solo moviendo la cara', '1 galleta por jugador'),
  vasos: reto('vasos', 'Pirámide de vasos con globo: montad una pirámide de 5 vasos (3 abajo y 2 arriba) sin tocarlos', '6 vasos y 3 globos por equipo'),
  papel: reto('papel', 'Pies de elfo: sentados y en calcetines, arrastrad el papel de regalo con los pies hasta dejarlo debajo de la silla', '1 silla y 1 tira de papel de regalo por equipo'),
  caja: reto('caja', 'Sacude la caja: con la caja atada a la cintura, sacad las 10 pelotas sin usar las manos', '1 caja de pañuelos, 1 cinturón y 10 pelotas por equipo'),
};

export default function TvDemo() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [screen, setScreen] = useState<Screen>((q.get('pantalla') as Screen) in SCREENS ? (q.get('pantalla') as Screen) : 'marcador');
  const [step, setStep] = useState(Number(q.get('paso') ?? 0));
  const [k, setK] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => { setTick(0); const id = setInterval(() => setTick((x) => x + 1), 50); return () => clearInterval(id); }, [screen, k]);
  const [timerEnd] = useState(() => new Date(Date.now() + 47_000).toISOString());

  const { live, data } = useMemo(() => {
    const now = new Date().toISOString();
    const pairs: Pair[] = ['Los Polvorones', 'Renos Locos', 'Turrón Duro', 'Las Zambombas', 'Elfos Cansados'].map((n, i) => ({
      id: `d${i}`, slot: i, members: ['Abuela y nieto', 'Tío y sobrina', 'Hermanas', 'Primos', 'Padre e hija'][i], team_name: n,
      emoji: ['🎅', '🦌', '🍪', '🔔', '⭐'][i], joined: true, turron_round: null, is_bot: true,
    }));
    const pts: [number, number, number][] = [
      [0, 1, 300], [1, 1, 500], [2, 1, 200], [3, 1, 400], [4, 1, 100],
      [0, 3, 240], [1, 3, 60], [2, 3, 400], [3, 3, 120], [4, 3, 300],
      [0, 4, 200], [2, 4, 100], [4, 4, 300],
      [0, 5, 300], [1, 5, 100], [2, 5, 200], [3, 5, 300], [4, 5, 400],
      [0, 6, 600], [1, 6, -200], [2, 6, 200], [3, 6, -200], [4, 6, 0],
      [0, 7, 250], [1, 7, -300], [2, 7, 150], [3, 7, 200], [4, 7, -100],
    ];
    const scores: ScoreEvent[] = [...pts.map(([p, round, points], i) => ({ id: i, pair_id: `d${p}`, round, points, reason: round === 5 && p === 4 ? 'Votos + turrón' : 'Demo', tag: `demo:${i}` })),
      { id: 900, pair_id: 'd2', round: 2, points: 300, reason: 'Demo', tag: 'r2:0' }, { id: 901, pair_id: 'd0', round: 2, points: 200, reason: 'Demo', tag: 'r2:0' }];
    const totals: Record<string, number> = {};
    for (const s of scores) totals[s.pair_id] = (totals[s.pair_id] ?? 0) + s.points;
    const items: Item[] = [
      { round: 1, idx: 0, kind: 'choice', prompt: { es: '¿Cuál es la capital de Australia?', en: 'What is the capital of Australia?' },
        options: [{ es: 'Sídney', en: 'Sydney' }, { es: 'Canberra' }, { es: 'Melbourne' }, { es: 'Perth' }], solution: { index: 1 }, meta: {} },
      { round: 3, idx: 0, kind: 'survey', prompt: { es: '¿Cuál es la mejor comida de Navidad? Un solo producto, no vale una combinación.', en: 'What is the best Christmas food? One single item, no combinations.' }, options: null,
        solution: { board: [{ text: { es: 'El pavo', en: 'The turkey' }, count: 5 }, { text: { es: 'Los canelones', en: 'Cannelloni' }, count: 3 }, { text: { es: 'El turrón', en: 'Nougat' }, count: 2 }, { text: { es: 'Las gambas', en: 'Prawns' }, count: 1 }, { text: { es: 'El roscón', en: 'King cake' }, count: 1 }, { text: { es: 'El cava', en: 'Cava' }, count: 1 }, { text: { es: 'El relleno', en: 'Stuffing' }, count: 1 }] }, meta: {} },
      { round: 2, idx: 0, kind: 'challenge', prompt: { es: 'Apilad 10 polvorones en una torre', en: 'Stack 10 polvorones into a tower' }, options: null, solution: null, meta: {} },
      { round: 4, idx: 0, kind: 'draw', prompt: { es: 'Dibuja la palabra secreta', en: 'Draw the secret word' }, options: null, solution: { word: { ca: 'Ren', es: 'Reno', en: 'Reindeer' }, accept: ['reno', 'ren', 'reindeer'], accept_ca: ['ren'] }, meta: {} },
      { round: 5, idx: 0, kind: 'quip', prompt: { es: '¿Qué le pide el abuelo a los Reyes Magos?', en: 'What does grandpa ask the Three Kings for?' }, options: null, solution: null, meta: {} },
      { round: 7, idx: 0, kind: 'final', prompt: { category: { es: 'Navidad por el mundo', en: 'Christmas around the world' }, question: { es: '¿Cuántos renos tiran del trineo, sin contar a Rudolph?', en: 'How many reindeer pull the sleigh, not counting Rudolph?' } }, options: null, solution: { display: { es: '8' }, accept: ['8', 'ocho', 'eight'] }, meta: {} },
      { round: 7, idx: 1, kind: 'final', prompt: { category: { es: 'Cine' }, question: { es: '…' } }, options: null, solution: null, meta: {} },
    ] as Item[];
    const answers = [
      ...pairs.map((p, i) => ({ id: 20 + i, pair_id: p.id, round: 4, idx: 0, payload: { guesses: [[{ text: 'perro', at: '1' }, { text: 'reno', at: '3' }], [{ text: 'ren', at: '2' }], [{ text: 'vaca', at: '4' }], [], [{ text: 'alce', at: '6' }]][i] }, created_at: now, updated_at: now })),
      ...pairs.map((p, i) => ({ id: 30 + i, pair_id: p.id, round: 5, idx: 0, payload: { text: ['Un mando que funcione', 'No sentarse al lado del cuñado', 'Silencio en el telediario', 'Unas zapatillas… otra vez', 'WiFi en el pueblo'][i] }, created_at: now, updated_at: now })),
      ...pairs.map((p, i) => ({ id: 40 + i, pair_id: p.id, round: 7, idx: 0, payload: { bet: [300, 150, 250, 100, 200][i], text: ['8', '9', 'ocho', '12', '8'][i] }, created_at: now, updated_at: now })),
      ...pairs.map((p, i) => ({ id: i, pair_id: p.id, round: 1, idx: 0, payload: { choice: [1, 0, 1, 2, 1][i] }, created_at: now, updated_at: now })),
      ...pairs.map((p, i) => ({ id: 10 + i, pair_id: p.id, round: 3, idx: 0, payload: { answers: [['pavo'], ['canelones'], ['gambas'], ['jamón'], ['relleno']][i] }, created_at: now, updated_at: now })),
    ];
    const live = { game: null, pairs, scores, counts: [], online: true, totals, answered: 5, votes: 0, answersVersion: 0 } as Live;
    const votes = [0, 1, 1, 1, 4, 4, 3].map((a, i) => ({ id: i, pair_id: `d${i % 5}`, round: 5, idx: 0, answer_id: 30 + a, created_at: now }));
    const data: RoundData = { items, answers: answers as RoundData['answers'], votes: votes as unknown as RoundData['votes'], loaded: true };
    return { live, data };
  }, []);

  const base: Game = { id: 1, round: 1, phase: 'reveal', item: 0, step, item_started_at: null, timer_ends_at: null, scoreboard_hidden: false, drawer_pair: null, skipped: [], lobby_stage: 'ready', survey_open: false, race: null, updated_at: '' };
  const scored = (r: number) => ({ ...live, scores: live.scores.filter((s) => s.round <= r), totals: Object.fromEntries(live.pairs.map((p) => [p.id, live.scores.filter((s) => s.round <= r && s.pair_id === p.id).reduce((a, s) => a + s.points, 0)])) });
  const max = STEPS[screen];
  return (
    <div className="tv">
      <Snow />
      <Knit />
      <main className="tv-stage" key={`${screen}${k}${screen === 'r1' || screen === 'r2' || screen === 'r4' ? '' : step}`} style={{ display: 'flex', flexDirection: 'column' }}>
        {screen === 'marcador' && <ScoresReveal g={{ ...base, round: 5, phase: 'scores' }} live={scored(5)} />}
        {screen === 'r1' && <R1 g={{ ...base, round: 1 }} live={live} data={{ ...data, items: data.items.filter((i) => i.round === 1), answers: data.answers.filter((a) => a.round === 1) }} />}
        {screen === 'r3' && <R3 g={{ ...base, round: 3, step }} live={live} data={{ ...data, items: data.items.filter((i) => i.round === 3), answers: data.answers.filter((a) => a.round === 3) }} />}
        {screen === 'peque' && <LittleNotice g={{ ...base, round: 1, phase: 'play', step: 1 }} />}
        {screen === 'podio' && <Ceremony g={{ ...base, round: 8, phase: 'intro', step }} live={live} />}
        {screen === 'listos' && <Lobby g={{ ...base, round: 0, lobby_stage: 'ready' }} live={live} />}
        {screen === 'intro' && <RoundIntro g={{ ...base, round: Math.min(7, Math.max(1, Number(q.get('ronda') ?? step + 1))), phase: 'intro' }} live={live} />}
        {(screen === 'vasos' || screen === 'papel' || screen === 'caja' || screen === 'calcetines' || screen === 'galleta') && (
          <R2 g={{ ...base, round: 2, phase: 'play', item: 0, timer_ends_at: null }} live={{ ...live, scores: [] }}
            data={{ ...data, items: [RETOS[screen]] }} />
        )}
        {screen === 'r2' && <R2 g={{ ...base, round: 2, phase: 'play', timer_ends_at: timerEnd }} live={{ ...live, scores: tick > 40 ? live.scores : live.scores.filter((x) => x.tag !== 'r2:0') }} data={{ ...data, items: data.items.filter((i) => i.round === 2) }} />}
        {screen === 'r4' && <R4 g={{ ...base, round: 4, phase: 'play', timer_ends_at: timerEnd, drawer_pair: 'd3' }} live={live}
          data={{ ...data, items: data.items.filter((i) => i.round === 4), answers: data.answers.filter((a) => a.round === 4 && (tick > 50 + (a.id - 20) * 8)) }} demoStrokes={partial(tick * (REINDEER_PTS / 50))} />}
        {screen === 'r5' && <R5 g={{ ...base, round: 5, phase: 'reveal' }} live={live} data={{ ...data, items: data.items.filter((i) => i.round === 5), answers: data.answers.filter((a) => a.round === 5) }} />}
        {screen === 'r7' && <R7 g={{ ...base, round: 7, item: 0, phase: step === 0 ? 'play' : 'reveal', step: 0, timer_ends_at: timerEnd }} live={{ ...live, answered: 4 }} data={{ ...data, items: data.items.filter((i) => i.round === 7), answers: data.answers.filter((a) => a.round === 7) }} />}
      </main>
      <footer className="tv-foot">
        <span className="round-name">Demostración</span>
        <select value={screen} onChange={(e) => { setScreen(e.target.value as Screen); setStep(0); }} aria-label="Pantalla">
          {Object.entries(SCREENS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <span className="spacer" />
        {max > 0 && <span>Paso {step} de {max}</span>}
        {max > 0 && <button className="btn ghost small" disabled={step === 0} onClick={() => setStep(step - 1)}>Atrás</button>}
        {max > 0 && <button className="btn small" disabled={step >= max} onClick={() => setStep(step + 1)}>Siguiente</button>}
        <button className="btn ghost small" onClick={() => setK(k + 1)}>Repetir</button>
      </footer>
      <Knit />
    </div>
  );
}
