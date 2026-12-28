import { IS_FAMILION } from '../../config/edition';
import { applyMode, emojis, isFriends } from '../../lib/mode';
import { useMemo, useState } from 'react';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { Game, Pair } from '../../logic/types';
import { Knit, Snow } from '../../components/common';
import { R6, useRaceMode } from '../tv/race';

/** Public preview of the race with made-up teams: no presenter PIN and no game data needed. */
export default function RaceDemo() {
  // Familion: #/demo-carrera?modo=amigos shows the race without Christmas.
  if (IS_FAMILION) applyMode(new URLSearchParams(location.hash.split('?')[1] ?? '').get('modo') ?? undefined, true);
  const [k, setK] = useState(0);
  const [mode, toggle] = useRaceMode();
  const { g, live, data } = useMemo(() => {
    const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
    const skip = k === 0 ? Number(q.get('t') ?? 0) : 0; // ?t=50 starts the demo 50 s into the race
    const fixed = k === 0 ? q.get('seed') : null;
    const pairs: Pair[] = (isFriends() ? ['Ana', 'Marc', 'Laia', 'Pau', 'Bea'] : ['Los Polvorones', 'Renos Locos', 'Turrón Duro', 'Las Zambombas', 'Elfos Cansados']).map((n, i) => ({
      id: `demo${i}`, slot: i, members: n, team_name: n, emoji: emojis()[i], joined: true, turron_round: null, is_bot: true,
    }));
    const order = fixed ? [2, 0, 5, 1, 4, 3] : [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    const horses = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    const now = new Date(Date.now() - (skip ? skip + 3 : 0) * 1000).toISOString();
    const game: Game = {
      id: 1, round: 6, phase: 'play', item: 0, step: q.has('paso') ? Number(q.get('paso')) : 2, item_started_at: now, timer_ends_at: q.has('paso') ? new Date(Date.now() + 60_000).toISOString() : null, scoreboard_hidden: true,
      drawer_pair: null, skipped: [], lobby_stage: 'ready', survey_open: false, updated_at: now,
      race: { order, seed: fixed ? Number(fixed) : Math.floor(Math.random() * 2 ** 31), started_at: now },
    };
    const answers = pairs.map((p, i) => ({ id: i, pair_id: p.id, round: 6, idx: 0, payload: { horse: horses[i], bet: 200 + i * 100 }, created_at: now, updated_at: now }));
    const live = { game, pairs, scores: [], counts: [], online: true, totals: {}, answered: 0, votes: 0, answersVersion: 0 } as Live;
    const data: RoundData = { items: [], answers, votes: [], loaded: true };
    return { g: game, live, data };
  }, [k]);

  return (
    <div className="tv">
      <Snow />
      <Knit />
      <main className="tv-stage" key={k}>
        <R6 g={g} live={live} data={data} />
      </main>
      <footer className="tv-foot">
        <span className="round-name">Demostración de la carrera</span>
        <span>Equipos inventados</span>
        <span className="spacer" />
        <button className="btn ghost small" onClick={toggle}>Dibujo: {{ '3d': '3D', '2d': '2D', classic: 'clásica' }[mode]}</button>
        <button className="btn ghost small" onClick={() => setK((x) => x + 1)}>Otra carrera</button>
      </footer>
      <Knit />
    </div>
  );
}
