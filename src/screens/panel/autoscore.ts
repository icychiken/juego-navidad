import { useEffect, useRef } from 'react';
import { host } from '../../lib/api';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import { roundCfg } from '../../config/rounds';
import { applyTurron, scoreR1, scoreR3, scoreR4, scoreR5, scoreR6, scoreR7 } from '../../logic/scoring';
import { r3Matched, r4Guesses, r6Progress, r7Correct } from '../../logic/derive';
import type { Game, ScoreEvent } from '../../logic/types';

/** Points for the current item, computed from answers. Null when this moment is not scored automatically. */
export function computeScores(g: Game, live: Live, data: RoundData): { tag: string; events: ScoreEvent[] } | null {
  if (!data.loaded) return null;
  const item = data.items.find((i) => i.idx === g.item);
  const joined = live.pairs.filter((p) => p.joined);
  const ans = data.answers.filter((a) => a.idx === g.item);
  let evs: ScoreEvent[] | null = null;
  let tag = `r${g.round}:${g.item}`;
  const revealed = g.phase === 'reveal';

  switch (g.round) {
    case 1:
      if (revealed && item && g.item_started_at) evs = scoreR1(item.solution?.index, ans, g.item_started_at, roundCfg(1)!.seconds!, g.item);
      break;
    case 3:
      if (revealed && item) evs = scoreR3(item.solution?.board ?? [], r3Matched(item, ans), g.item);
      break;
    case 4:
      if (revealed && item && g.drawer_pair) evs = scoreR4(g.drawer_pair, r4Guesses(item, ans), g.item);
      break;
    case 5:
      if (revealed) evs = scoreR5(ans.map((a) => ({ id: a.id, pair_id: a.pair_id })), data.votes.filter((v) => v.idx === g.item), g.item);
      break;
    case 6:
      if (revealed || g.phase === 'scores') {
        tag = 'r6';
        evs = scoreR6(r6Progress(joined.map((p) => p.id), data.answers, data.items.length), data.items.length);
      }
      break;
    case 7:
      if (revealed && item) {
        tag = 'r7';
        evs = scoreR7(joined.map((p) => {
          const a = data.answers.find((x) => x.pair_id === p.id);
          return { pair_id: p.id, bet: a?.payload?.bet ?? 0, correct: r7Correct(item, a) };
        }));
      }
      break;
  }
  if (!evs) return null;
  return { tag, events: applyTurron(evs, live.pairs) };
}

const sig = (evs: { pair_id: string; points: number }[]) =>
  evs.map((e) => `${e.pair_id}:${e.points}`).sort().join('|');

/** Keeps automatic scores in sync while the host panel is open (idempotent per tag). */
export function useAutoScore(pin: string, g: Game | null, live: Live, data: RoundData) {
  const busy = useRef(false);
  useEffect(() => {
    if (!g || !pin || busy.current) return;
    const res = computeScores(g, live, data);
    if (!res) return;
    const current = live.scores.filter((s) => s.tag === res.tag);
    if (sig(current) === sig(res.events.filter((e) => e.points !== 0))) return;
    busy.current = true;
    const t = setTimeout(() => {
      host.setScores(pin, res.tag, res.events).catch(() => {}).finally(() => { busy.current = false; });
    }, 400);
    return () => { clearTimeout(t); busy.current = false; };
  }, [pin, g, live, data]);
}
