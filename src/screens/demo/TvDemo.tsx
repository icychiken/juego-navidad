import { useMemo, useState } from 'react';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { Game, Item, Pair, ScoreEvent } from '../../logic/types';
import { Knit, Snow } from '../../components/common';
import { Ceremony, ScoresReveal } from '../tv/show';
import { R1, R3 } from '../tv/rounds';

/**
 * Public preview of the TV show screens with made-up teams and questions (no presenter PIN, no
 * real data): the scoreboard between rounds, the quiz and board reveals, and the final ceremony.
 */
const SCREENS = { marcador: 'Marcador entre rondas', r1: 'Revelar respuesta (ronda 1)', r3: 'Tablero (ronda 3)', podio: 'Ceremonia final' } as const;
type Screen = keyof typeof SCREENS;
const STEPS: Record<Screen, number> = { marcador: 0, r1: 0, r3: 6, podio: 5 };

export default function TvDemo() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [screen, setScreen] = useState<Screen>((q.get('pantalla') as Screen) in SCREENS ? (q.get('pantalla') as Screen) : 'marcador');
  const [step, setStep] = useState(Number(q.get('paso') ?? 0));
  const [k, setK] = useState(0);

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
    const scores: ScoreEvent[] = pts.map(([p, round, points], i) => ({ id: i, pair_id: `d${p}`, round, points, reason: round === 5 && p === 4 ? 'Votos + turrón' : 'Demo', tag: `demo:${i}` }));
    const totals: Record<string, number> = {};
    for (const s of scores) totals[s.pair_id] = (totals[s.pair_id] ?? 0) + s.points;
    const items: Item[] = [
      { round: 1, idx: 0, kind: 'choice', prompt: { es: '¿Cuál es la capital de Australia?', en: 'What is the capital of Australia?' },
        options: [{ es: 'Sídney', en: 'Sydney' }, { es: 'Canberra' }, { es: 'Melbourne' }, { es: 'Perth' }], solution: { index: 1 }, meta: {} },
      { round: 3, idx: 0, kind: 'survey', prompt: { es: '¿Cuál es la mejor comida de Navidad?', en: 'What is the best Christmas food?' }, options: null,
        solution: { board: [{ text: { es: 'El pavo', en: 'The turkey' }, count: 5 }, { text: { es: 'Los canelones', en: 'Cannelloni' }, count: 3 }, { text: { es: 'El turrón', en: 'Nougat' }, count: 2 }, { text: { es: 'Las gambas', en: 'Prawns' }, count: 1 }, { text: { es: 'El roscón', en: 'King cake' }, count: 1 }, { text: { es: 'El cava', en: 'Cava' }, count: 1 }] }, meta: {} },
    ] as Item[];
    const answers = [
      ...pairs.map((p, i) => ({ id: i, pair_id: p.id, round: 1, idx: 0, payload: { choice: [1, 0, 1, 2, 1][i] }, created_at: now, updated_at: now })),
      ...pairs.map((p, i) => ({ id: 10 + i, pair_id: p.id, round: 3, idx: 0, payload: { answers: [['pavo', 'turrón'], ['canelones'], ['gambas', 'pavo'], ['jamón'], ['cava', 'roscón']][i] }, created_at: now, updated_at: now })),
    ];
    const live = { game: null, pairs, scores, counts: [], online: true, totals, answered: 5, votes: 0, answersVersion: 0 } as Live;
    const data: RoundData = { items, answers: answers as RoundData['answers'], votes: [], loaded: true };
    return { live, data };
  }, []);

  const base: Game = { id: 1, round: 1, phase: 'reveal', item: 0, step, item_started_at: null, timer_ends_at: null, scoreboard_hidden: false, drawer_pair: null, skipped: [], lobby_stage: 'ready', survey_open: false, race: null, updated_at: '' };
  const scored = (r: number) => ({ ...live, scores: live.scores.filter((s) => s.round <= r), totals: Object.fromEntries(live.pairs.map((p) => [p.id, live.scores.filter((s) => s.round <= r && s.pair_id === p.id).reduce((a, s) => a + s.points, 0)])) });
  const max = STEPS[screen];
  return (
    <div className="tv">
      <Snow />
      <Knit />
      <main className="tv-stage" key={`${screen}${k}${screen === 'r1' ? '' : step}`} style={{ display: 'flex', flexDirection: 'column' }}>
        {screen === 'marcador' && <ScoresReveal g={{ ...base, round: 5, phase: 'scores' }} live={scored(5)} />}
        {screen === 'r1' && <R1 g={{ ...base, round: 1 }} live={live} data={{ ...data, items: data.items.filter((i) => i.round === 1), answers: data.answers.filter((a) => a.round === 1) }} />}
        {screen === 'r3' && <R3 g={{ ...base, round: 3, step }} live={live} data={{ ...data, items: data.items.filter((i) => i.round === 3), answers: data.answers.filter((a) => a.round === 3) }} />}
        {screen === 'podio' && <Ceremony g={{ ...base, round: 8, phase: 'intro', step }} live={live} />}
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
