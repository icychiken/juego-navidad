import { useEffect, useRef } from 'react';
import { host } from '../../lib/api';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import { FINAL_RULES, roundCfg } from '../../config/rounds';
import { RACE_MIN_BET } from '../../config/horses';
import { applyTurron, scoreHum, scoreR1, scoreR3, scoreR4, scoreR5, scoreRace } from '../../logic/scoring';
import { finalRows, pointsWithout, r3Matched, r4Guesses, raceEntries } from '../../logic/derive';
import type { Game, ScoreEvent } from '../../logic/types';
import { ScoreQueue } from '../../logic/scoreQueue';

/** Points for the current item, computed from answers. Null when this moment is not scored automatically. */
export function computeScores(g: Game, live: Live, data: RoundData): { tag: string; events: ScoreEvent[] } | null {
  if (!data.loaded) return null;
  const item = data.items.find((i) => i.idx === g.item);
  const ans = data.answers.filter((a) => a.idx === g.item);
  let evs: ScoreEvent[] | null = null;
  let tag = `r${g.round}:${g.item}`;
  const revealed = g.phase === 'reveal';

  switch (g.round) {
    case 1:
      if (revealed && item && g.item_started_at) evs = scoreR1(item.solution?.index, ans, g.item_started_at, roundCfg(1)!.seconds!, g.item);
      break;
    case 2:
      if (revealed && item?.kind === 'hum' && g.drawer_pair) evs = scoreHum(item.solution, ans, g.drawer_pair, g.item);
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
      if ((revealed || g.phase === 'scores') && g.race) {
        tag = 'r6';
        evs = scoreRace(g.race.order, raceEntries(data.answers, live.scores, RACE_MIN_BET));
      }
      break;
    case 7:
      if (revealed && item) {
        const ids = live.pairs.filter((x) => x.joined).map((x) => x.id);
        evs = finalRows(item, ans, ids, pointsWithout(live.scores, ids, tag), FINAL_RULES)
          .filter((r) => r.points !== 0)
          .map((r) => ({ pair_id: r.pair_id, round: 7, points: r.points, reason: `Final ${g.item + 1}` }));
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
  const queue = useRef<ScoreQueue | null>(null);
  const pinRef = useRef(pin);
  useEffect(() => { pinRef.current = pin; }, [pin]);
  useEffect(() => {
    const q = new ScoreQueue((tag, events) => host.setScores(pinRef.current, tag, events));
    queue.current = q;
    return () => { q.stop(); queue.current = null; };
  }, []);
  useEffect(() => {
    const q = queue.current;
    if (!g || !pin || !q) return;
    const res = computeScores(g, live, data);
    if (!res) return;
    const current = live.scores.filter((s) => s.tag === res.tag);
    if (sig(current) === sig(res.events.filter((e) => e.points !== 0))) q.done(res.tag);
    else q.offer(res.tag, res.events);
  }, [pin, g, live, data]);
}
