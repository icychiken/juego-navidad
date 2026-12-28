import { boost, isFriends } from '../../lib/mode';
import { IS_FAMILION, SHOW_EN } from '../../config/edition';
import { T } from '../../config/texts';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Live } from '../../lib/live';
import type { Game, Pair, ScoreEvent } from '../../logic/types';
import { ranking } from '../../logic/scoring';
import { sfx } from '../../lib/sound';
import { thinkingMusic } from '../../lib/music';
import { serverNow } from '../../lib/clock';
import { Confetti, CountUp, PairTag } from '../../components/common';
import { Fireworks } from './fireworks';

const name = (p?: Pair) => (p ? p.team_name || p.members : '');

/* ------------------------------------------------------------------ thinking music */

/** Plays the thinking music while a timed question is open (rounds 1, 3, 5 and 7). */
export function useThinkingMusic(g: Game | null) {
  const on = !!g && g.phase === 'play' && !!g.timer_ends_at && [1, 3, 5, 7].includes(g.round);
  const ends = g?.timer_ends_at ?? null;
  useEffect(() => {
    if (!on || !ends) return;
    const end = Date.parse(ends);
    const m = thinkingMusic();
    const id = setInterval(() => {
      const left = (end - serverNow()) / 1000;
      if (left <= 0) { m.stop(); clearInterval(id); return; }
      m.update(left);
    }, 50);
    return () => { clearInterval(id); m.stop(); };
  }, [on, ends]);
}

/* ------------------------------------------------------------------ scoreboard between rounds */

/**
 * The scoreboard as a race: bars start at the totals before this round, the points won pop in,
 * then the bars grow and the teams overtake each other into the new order.
 */
export function ScoresReveal({ g, live }: { g: Game; live: Live }) {
  const reduce = useReducedMotion();
  const players = live.pairs.filter((p) => p.joined || live.totals[p.id]);
  const gained = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of live.scores as ScoreEvent[]) if (e.round === g.round) m[e.pair_id] = (m[e.pair_id] ?? 0) + e.points;
    return m;
  }, [live.scores, g.round]);
  // Totals and score events arrive separately: never show a "before" below zero while one of them is still loading.
  const before = useMemo(() => Object.fromEntries(players.map((p) => {
    const t = live.totals[p.id] ?? 0, gain = gained[p.id] ?? 0;
    return [p.id, gain > 0 && t < gain ? 0 : t - gain];
  })), [players, live.totals, gained]);
  // Nobody had points yet (first round): no ▲▼ arrows, everyone started tied.
  const anyBefore = players.some((p) => (before[p.id] ?? 0) !== 0);
  const [stage, setStage] = useState(reduce ? 2 : 0); // 0 old order, 1 points pop in, 2 new order
  useEffect(() => {
    if (reduce) return;
    const ids = [setTimeout(() => { setStage(1); sfx.sting(); }, 1500), setTimeout(() => { setStage(2); sfx.whoosh(); }, 3400)];
    return () => ids.forEach(clearTimeout);
  }, [reduce]);
  const totals = stage === 2 ? live.totals : before;
  const rows = ranking(players, totals);
  const oldPlace = Object.fromEntries(ranking(players, before).map((r) => [r.pair.id, r.place]));
  const max = Math.max(1, ...players.map((p) => Math.max(live.totals[p.id] ?? 0, before[p.id] ?? 0)));
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <h1 className="tv-title" style={{ fontSize: '2.6em', textAlign: 'center' }}>Marcador{SHOW_EN && <> <span className="sub" style={{ fontSize: '0.5em' }}>Scoreboard</span></>}</h1>
      <div className="race-board">
        {rows.map(({ pair, total, place }) => {
          const up = stage === 2 && anyBefore ? oldPlace[pair.id] - place : 0;
          const plus = gained[pair.id] ?? 0;
          return (
            <motion.div layout layoutDependency={place} key={pair.id} transition={{ type: 'spring', stiffness: 90, damping: 16 }} className={'race-row' + (place === 1 && stage === 2 && total > 0 ? ' leader' : '')}>
              <span className="place">{place}</span>
              <span className="who"><PairTag pair={pair} /></span>
              <span className="lane">
                <motion.span className="bar" style={{ background: `linear-gradient(90deg, #ffffff22, var(--gold))`, width: '100%' }}
                  initial={false}
                  animate={{ clipPath: `inset(0 ${100 - Math.max(2, (Math.max(0, total) / max) * 100)}% 0 0 round 99px)` }} transition={{ duration: 1.4, ease: [0.2, 0.8, 0.2, 1] }} />
                <AnimatePresence>
                  {stage >= 1 && plus !== 0 && (
                    <motion.b className={'gain' + (plus < 0 ? ' neg' : '')} initial={{ scale: 0, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.1 * place }}>
                      {plus > 0 ? `+${plus}` : plus}
                    </motion.b>
                  )}
                </AnimatePresence>
              </span>
              <span className="pts"><CountUp value={total} ms={1400} /></span>
              <span className="move">{up > 0 ? <motion.span initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="upm">▲{up}</motion.span> : up < 0 ? <span className="down">▼{-up}</span> : ''}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ final ceremony */

interface Award { icon: string; title: string; en: string; pair: Pair; detail: string }

/** Special prizes from the score history: each goes to the best team of a round or a feat. */
export function awards(live: Live): Award[] {
  const by = new Map<string, number>(); // `${pair}|${round}` → points
  const turron = new Map<string, number>();
  let allIn: { pair: string; pts: number } | null = null;
  for (const e of live.scores as ScoreEvent[]) {
    const k = `${e.pair_id}|${e.round}`;
    by.set(k, (by.get(k) ?? 0) + e.points);
    if (e.reason?.toLowerCase().includes('turrón')) turron.set(e.pair_id, (turron.get(e.pair_id) ?? 0) + e.points / 2);
    if (e.round === 7 && (!allIn || Math.abs(e.points) > Math.abs(allIn.pts))) allIn = { pair: e.pair_id, pts: e.points };
  }
  const pair = (id: string) => live.pairs.find((p) => p.id === id);
  const bestOf = (round: number, worst = false) => {
    let best: { id: string; pts: number } | null = null;
    for (const [k, pts] of by) {
      const [id, r] = k.split('|');
      if (+r !== round) continue;
      if (!best || (worst ? pts < best.pts : pts > best.pts)) best = { id, pts };
    }
    return best;
  };
  const list: Award[] = [];
  const add = (icon: string, title: string, en: string, id: string | undefined, detail: string) => { const p = id ? pair(id) : undefined; if (p) list.push({ icon, title, en, pair: p, detail }); };
  const r1 = bestOf(1); if (r1 && r1.pts > 0) add('🧠', 'Cerebrito', 'Quiz whizz', r1.id, `${r1.pts} pts en el quiz`);
  const r3 = bestOf(3); if (r3 && r3.pts > 0) add(isFriends() ? '🗳️' : '👨‍👩‍👧‍👦', T.awardR3, IS_FAMILION ? 'Knows the table best' : 'Knows the family best', r3.id, `${r3.pts} pts en «${T.r3Name}»`);
  const r4 = bestOf(4); if (r4 && r4.pts > 0) add('🎨', 'Picasso', 'Picasso', r4.id, `${r4.pts} pts dibujando`);
  const r6 = bestOf(6); if (r6 && r6.pts > 0) add('🏇', 'Ojo de halcón', 'Eagle eye at the races', r6.id, `+${r6.pts} en la carrera`);
  const r6w = bestOf(6, true); if (r6w && r6w.pts < 0) add('🐴', 'Ruina hípica', 'Lost the shirt at the races', r6w.id, `${r6w.pts} en la carrera`);
  if (allIn) add('🎲', 'Todo o nada', 'All in', allIn.pair, `${allIn.pts > 0 ? '+' : ''}${allIn.pts} en una sola apuesta final`);
  const t = [...turron.entries()].sort((a, b) => b[1] - a[1])[0]; if (t && t[1] > 0) add(boost().icon, boost().award, boost().en, t[0], `+${t[1]} ${boost().thanks}`);
  return list;
}

/**
 * The podium, revealed step by step by the presenters (button in the panel):
 * 0 the teams that missed the podium, 1 third, 2 second, 3 the winner, 4 special prizes, 5 goodbye.
 */
export function Ceremony({ g, live }: { g: Game; live: Live }) {
  const players = live.pairs.filter((p) => p.joined || live.totals[p.id]);
  const rows = ranking(players, live.totals);
  const step = g.step;
  const prizes = useMemo(() => awards(live), [live]);
  useEffect(() => {
    if (step === 0) sfx.sting();
    if (step === 1 || step === 2) { sfx.drumroll(1.2); const id = setTimeout(() => { sfx.bell(); sfx.applause(1.6); }, 1250); return () => clearTimeout(id); }
    if (step === 3) { sfx.drumroll(2.4); const id = setTimeout(() => { sfx.fanfare(); sfx.applause(4); }, 2450); return () => clearTimeout(id); }
    if (step === 4) { const ids = prizes.map((_, i) => setTimeout(() => sfx.ding(1), 500 + i * 700)); return () => ids.forEach(clearTimeout); }
    if (step === 5) sfx.fanfare();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (step >= 5) {
    return (
      <div className="center fill" style={{ gap: '3vh' }}>
        <Fireworks />
        <motion.h1 className="tv-title" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 12 }}
          style={{ fontSize: '4em' }}>{isFriends() ? '¡Menuda partida!' : '¡Feliz Navidad!'}</motion.h1>
        {SHOW_EN && <p style={{ fontSize: '1.3em' }}>{isFriends() ? 'What a game!' : IS_FAMILION ? 'Merry Christmas' : 'Merry Christmas · Bon Nadal'}</p>}
        <div className="tag-cloud" style={{ justifyContent: 'center', maxWidth: '80vw' }}>
          {rows.map((r, i) => <motion.span key={r.pair.id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.15 }}><PairTag pair={r.pair} /></motion.span>)}
        </div>
        <p className="muted">{T.thanksForPlaying}</p>
      </div>
    );
  }

  if (step === 4) {
    return (
      <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
        <h1 className="tv-title" style={{ fontSize: '2.6em', textAlign: 'center' }}>Premios especiales {T.tvAwardsSub && <span className="sub" style={{ fontSize: '0.5em' }}>{T.tvAwardsSub}</span>}</h1>
        <div className="awards">
          {prizes.map((a, i) => (
            <motion.div key={a.title} className="award" initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }}
              transition={{ delay: 0.4 + i * 0.7, type: 'spring', stiffness: 120, damping: 14 }}>
              <div className="icon">{a.icon}</div>
              <div className="display title">{a.title}</div>
              {SHOW_EN && <div className="sub">{a.en}</div>}
              <div className="winner"><PairTag pair={a.pair} /></div>
              <div className="muted detail">{a.detail}</div>
            </motion.div>
          ))}
          {prizes.length === 0 && <p className="muted">Sin datos de puntuación todavía.</p>}
        </div>
      </div>
    );
  }

  const podium = [rows[1], rows[0], rows[2]];
  const placeOf = [2, 1, 3];
  const showAt = [2, 3, 1];
  const heights = ['18vh', '26vh', '12vh'];
  const rest = rows.slice(3);
  const winner = rows[0]?.pair;
  return (
    <div className="center fill ceremony">
      <div className={'spot' + (step === 3 ? ' on' : '')} />
      {step >= 3 && <><Confetti /><Fireworks /></>}
      <h1 className="tv-title" style={{ fontSize: '2.3em', margin: 0 }}>{step < 3 ? 'Clasificación final' : '¡Y los ganadores son…!'}</h1>
      {rest.length > 0 && (
        <div className="rest">
          {[...rest].reverse().map((r, i) => (
            <motion.span key={r.pair.id} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.9 }} className="rest-row">
              <b className="gold">{r.place}.º</b> <PairTag pair={r.pair} /> <span className="muted">{r.total} pts</span>
            </motion.span>
          ))}
        </div>
      )}
      <div className="podium">
        {podium.map((r, i) => r && (
          <div key={r.pair.id} className={'step' + (i === 1 ? ' first' : '')}>
            <AnimatePresence>
              {step >= showAt[i] && (
                <motion.div initial={{ y: 60, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: i === 1 ? 1.08 : 1 }}
                  transition={{ type: 'spring', stiffness: 140, damping: 12, delay: 1.25 + (i === 1 ? 1.2 : 0) }} style={{ marginBottom: '1vh' }}>
                  <div style={{ fontSize: i === 1 ? '2.8em' : '2em', lineHeight: 1.1 }}>{r.pair.emoji || '🎁'}</div>
                  <div className="display" style={{ fontSize: i === 1 ? '1.4em' : '1.05em' }}>{name(r.pair)}</div>
                  {r.pair.team_name && r.pair.members !== r.pair.team_name && <div className="muted" style={{ fontSize: '0.7em' }}>{r.pair.members}</div>}
                  <div className="display gold">{r.total} pts</div>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div className="block" initial={{ height: 0 }} animate={{ height: heights[i] }} transition={{ duration: 1, delay: 0.2 + i * 0.1 }}>{placeOf[i]}</motion.div>
          </div>
        ))}
      </div>
      {step === 3 && winner && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 4 }} className="display gold" style={{ fontSize: '1.4em', marginTop: '2vh' }}>
          🏆 ¡Enhorabuena, {name(winner)}! {T.tvCongratsSub && <span className="sub" style={{ fontSize: '0.6em' }}>{T.tvCongratsSub}</span>}
        </motion.p>
      )}
    </div>
  );
}
