import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { Game, Item, Pair } from '../../logic/types';
import { roundCfg } from '../../config/rounds';
import { r3Matched, r4Guesses, r6Progress, r7Correct } from '../../logic/derive';
import { ranking } from '../../logic/scoring';
import { useDrawChannel, paint } from '../../lib/draw';
import { useCountdown } from '../../lib/clock';
import { PairTag, SHAPES, Tri } from '../../components/common';
import { Answered, Timer } from './Tv';

interface P { g: Game; live: Live; data: RoundData }

const players = (live: Live) => live.pairs.filter((p) => p.joined);
const byId = (live: Live, id: string) => live.pairs.find((p) => p.id === id);
const itemOf = (data: RoundData, idx: number): Item | undefined => data.items.find((i) => i.idx === idx);
const pointsFor = (live: Live, tag: string, pair: string) =>
  live.scores.filter((s) => s.tag === tag && s.pair_id === pair).reduce((a, s) => a + s.points, 0);

function Prompt({ item, lead = 'es' }: { item?: Item; lead?: 'es' | 'ca' }) {
  if (!item) return <h2 className="tv-prompt">…</h2>;
  const p = item.prompt;
  return (
    <div>
      <h2 className="tv-prompt">{lead === 'ca' && p.ca ? p.ca : p.es}</h2>
      {p.en && <p className="sub tv-prompt-en">{p.en}</p>}
    </div>
  );
}

function Head({ g, item, total, right }: { g: Game; item?: Item; total?: number; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '2vw' }}>
      <div style={{ flex: 1 }}>
        <div className="muted" style={{ fontSize: '0.8em', marginBottom: '1vh' }}>
          {total ? `${g.item + 1} de ${total}` : ''}
          {item?.meta?.little && <span className="gold" style={{ marginLeft: '1em' }}>🧒 Pregunta del peque · the youngest answers</span>}
        </div>
        <Prompt item={item} lead={g.round === 4 ? 'ca' : 'es'} />
      </div>
      {right}
    </div>
  );
}

/* ---------- Ronda 1: quiz ---------- */
export function R1({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const cfg = roundCfg(1)!;
  const total = Math.min(data.items.length, cfg.maxItems ?? 99);
  const reveal = g.phase === 'reveal';
  const correct = item?.solution?.index;
  const right = data.answers
    .filter((a) => a.idx === g.item && a.payload?.choice === correct)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <Head g={g} item={item} total={total} right={!reveal && (
        <div className="center" style={{ gap: '1vh' }}>
          <Timer g={g} total={cfg.seconds!} />
          <Answered n={live.answered} of={players(live).length} />
        </div>
      )} />
      <div className="options">
        {(item?.options ?? []).map((o, i) => (
          <motion.div key={i} className={`option opt-${i}` + (reveal ? (i === correct ? ' correct' : ' dim') : '')}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: reveal && i !== correct ? 0.3 : 1, y: 0 }} transition={{ delay: 0.15 * i }}>
            <span className="shape">{SHAPES[i]}</span>
            <span>{o.es}{o.en && o.en !== o.es && <span className="en">{o.en}</span>}</span>
          </motion.div>
        ))}
      </div>
      {reveal && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}
          style={{ marginTop: '3vh', display: 'flex', gap: '0.7em', flexWrap: 'wrap', alignItems: 'center' }}>
          {right.length === 0 && <span className="muted">Nadie ha acertado. Nobody got it!</span>}
          {right.map((a, i) => {
            const p = byId(live, a.pair_id);
            return p && (
              <motion.span key={a.id} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.8 + i * 0.15 }}>
                <PairTag pair={p} /> <b className="gold">+{pointsFor(live, `r1:${g.item}`, p.id) || ''}</b>
              </motion.span>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}

/* ---------- Ronda 2: retos físicos ---------- */
export function R2({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const total = Math.min(data.items.length, roundCfg(2)!.maxItems ?? 99);
  const left = useCountdown(g.timer_ends_at);
  const placed = players(live)
    .map((p) => ({ p, pts: pointsFor(live, `r2:${g.item}`, p.id) }))
    .filter((x) => x.pts > 0)
    .sort((a, b) => b.pts - a.pts);
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <Head g={g} item={item} total={total} />
      <div className="center fill">
        {left !== null ? (
          <motion.div key={Math.ceil(left)} initial={{ scale: 1.15 }} animate={{ scale: 1 }}
            className="display" style={{ fontSize: '14em', lineHeight: 1, color: left <= 10 ? 'var(--cranberry)' : 'var(--gold)' }}>
            {Math.ceil(left)}
          </motion.div>
        ) : g.phase === 'play' && placed.length === 0 ? (
          <p className="display" style={{ fontSize: '3em' }}>¿Preparados? <span className="sub">Ready?</span></p>
        ) : null}
        <div style={{ display: 'flex', gap: '0.8em', flexWrap: 'wrap', justifyContent: 'center', marginTop: '2vh' }}>
          {placed.map(({ p, pts }, i) => (
            <motion.span key={p.id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.2 }}>
              <PairTag pair={p} /> <b className="gold">+{pts}</b>
            </motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- Ronda 3: lo que dijo la familia ---------- */
export function R3({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const cfg = roundCfg(3)!;
  const total = Math.min(data.items.length, cfg.maxItems ?? 99);
  const board: { text: { es: string; en?: string }; count: number }[] = item?.solution?.board ?? [];
  const order = board.map((s, i) => ({ s, i })).sort((a, b) => b.s.count - a.s.count);
  const matched = useMemo(() => r3Matched(item, data.answers), [item, data.answers]);
  const reveal = g.phase === 'reveal';
  // Destapa de la menos votada a la más votada.
  const opened = (rank: number) => reveal && order.length - 1 - rank < g.step;
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <Head g={g} item={item} total={total} right={!reveal && (
        <div className="center" style={{ gap: '1vh' }}>
          <Timer g={g} total={cfg.seconds!} />
          <Answered n={live.answered} of={players(live).length} />
        </div>
      )} />
      {reveal ? (
        <div className="board">
          {order.map(({ s, i }, rank) => {
            const open = opened(rank);
            const hits = Object.entries(matched).filter(([, slots]) => slots.includes(i)).map(([pid]) => byId(live, pid)).filter(Boolean) as Pair[];
            return (
              <motion.div key={i} className={'slot' + (open ? ' open' : '')}
                animate={{ rotateX: open ? 0 : 0, scale: open ? [1, 1.04, 1] : 1 }} transition={{ duration: 0.4 }}>
                <span className="n">{rank + 1}</span>
                <span className="txt">{open ? <>{s.text.es}{s.text.en && <span className="sub" style={{ marginLeft: '0.6em', fontSize: '0.75em' }}>{s.text.en}</span>}</> : ''}</span>
                {open && <span className="hits">{hits.map((p) => <span key={p.id} title={p.team_name ?? ''} style={{ fontSize: '1.1em' }}>{p.emoji || '🎁'}</span>)}</span>}
                <span className="cnt">{open ? s.count : ''}</span>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="center fill"><p className="muted">Escribid hasta 3 respuestas en el móvil · Write up to 3 answers</p></div>
      )}
    </div>
  );
}

/* ---------- Ronda 4: Dibuixa-ho! ---------- */
export function R4({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const cfg = roundCfg(4)!;
  const drawer = g.drawer_pair ? byId(live, g.drawer_pair) : undefined;
  const { strokes } = useDrawChannel(`${g.item}`, 'viewer');
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const r = c.getBoundingClientRect();
    c.width = Math.round(r.width * devicePixelRatio); c.height = Math.round(r.height * devicePixelRatio);
    paint(c, strokes);
  }, [strokes]);
  const guesses = r4Guesses(item, data.answers).filter((x) => x.correct).sort((a, b) => a.at.localeCompare(b.at));
  const reveal = g.phase === 'reveal';
  const word = item?.solution?.word;
  return (
    <div className="fill" style={{ display: 'flex', gap: '3vw', alignItems: 'center' }}>
      <div className="canvas-frame"><canvas ref={cv} aria-label="Dibujo en directo" /></div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2vh' }}>
        <div>
          <div className="muted" style={{ fontSize: '0.8em' }}>Dibuixa · Dibuja · Drawing</div>
          {drawer && <div style={{ fontSize: '1.2em', marginTop: '0.4em' }}><PairTag pair={drawer} /></div>}
        </div>
        {reveal && word ? (
          <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <div className="display gold" style={{ fontSize: '3em' }}>{word.ca ?? word.es}</div>
            <div className="sub">{[word.es, word.en].filter(Boolean).join(' · ')}</div>
          </motion.div>
        ) : (
          <Timer g={g} total={cfg.seconds!} />
        )}
        <div>
          <div className="muted" style={{ fontSize: '0.8em', marginBottom: '0.5em' }}>Ho han endevinat · Lo han adivinado</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5em' }}>
            <AnimatePresence>
              {guesses.map((x, i) => {
                const p = byId(live, x.pair_id);
                return p && (
                  <motion.div key={x.pair_id} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
                    <PairTag pair={p} /> {i === 0 && '🥇'} {x.catalan && <span className="gold">· en català!</span>}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Ronda 5: respuestas locas ---------- */
export function R5({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const cfg = roundCfg(5)!;
  const total = Math.min(data.items.length, cfg.maxItems ?? 99);
  const answers = data.answers.filter((a) => a.idx === g.item && a.payload?.text);
  const voting = g.phase === 'play' && g.step === 1;
  const reveal = g.phase === 'reveal';
  const counts = new Map<number, number>();
  data.votes.filter((v) => v.idx === g.item).forEach((v) => counts.set(v.answer_id, (counts.get(v.answer_id) ?? 0) + 1));
  const max = Math.max(1, ...counts.values());
  const shuffled = [...answers].sort((a, b) => (a.id * 7919 % 101) - (b.id * 7919 % 101));
  const list = reveal ? [...answers].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0)) : shuffled;
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <Head g={g} item={item} total={total} right={!reveal && (
        <div className="center" style={{ gap: '1vh' }}>
          <Timer g={g} total={voting ? cfg.seconds2! : cfg.seconds!} />
          {voting ? <Answered n={live.votes} of={players(live).length} label="han votado" /> : <Answered n={live.answered} of={players(live).length} />}
        </div>
      )} />
      {(voting || reveal) ? (
        <div className="quips">
          {list.map((a, i) => {
            const n = counts.get(a.id) ?? 0;
            const p = byId(live, a.pair_id);
            const top = reveal && n === Math.max(0, ...counts.values()) && n > 0;
            return (
              <motion.div layout key={a.id} className={'quip' + (top ? ' top' : '')}
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reveal ? 0 : i * 0.08 }}>
                “{a.payload.text}”
                {reveal && (
                  <>
                    <motion.div className="bar" initial={{ width: 0 }} animate={{ width: `${(n / max) * 100}%` }} transition={{ duration: 0.8 }} />
                    <div className="who">{n} {n === 1 ? 'voto' : 'votos'} · {p && <PairTag pair={p} />}</div>
                  </>
                )}
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="center fill"><p className="muted">Escribid la respuesta más graciosa · Write the funniest answer</p></div>
      )}
      {voting && <p className="muted center" style={{ marginTop: '2vh' }}>Votad vuestra favorita en el móvil · Vote for your favourite</p>}
    </div>
  );
}

/* ---------- Ronda 6: búsqueda con QR ---------- */
export function R6({ g, live, data }: P) {
  const total = data.items.length;
  const ps = players(live);
  const prog = r6Progress(ps.map((p) => p.id), data.answers, total);
  const finishers = prog.filter((x) => x.finishedAt).sort((a, b) => a.finishedAt!.localeCompare(b.finishedAt!));
  const left = useCountdown(g.timer_ends_at);
  const mmss = left === null ? '' : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <h2 className="tv-prompt" style={{ flex: 1 }}>¡A buscar los QR! <span className="sub" style={{ fontSize: '0.5em' }}>Find the QR codes!</span></h2>
        {g.phase === 'play' && <div className="display" style={{ fontSize: '3em', color: left !== null && left < 60 ? 'var(--cranberry)' : 'var(--gold)' }}>{mmss}</div>}
      </div>
      <div className="race">
        {prog.map((x) => {
          const p = byId(live, x.pair_id)!;
          const place = finishers.findIndex((f) => f.pair_id === x.pair_id);
          return (
            <div className="lane" key={x.pair_id}>
              <PairTag pair={p} />
              <div className="gifts">
                {Array.from({ length: total }, (_, i) => (
                  <motion.span key={i} className={'gift' + (i < x.solved ? ' on' : '')} style={{ ['--c' as string]: 'var(--gold)' }}
                    animate={i < x.solved ? { scale: [1, 1.3, 1] } : {}}>{i < x.solved ? '🎁' : ''}</motion.span>
                ))}
              </div>
              {place >= 0 && <span style={{ fontSize: '1.4em' }}>{medal[place] ?? '✓'}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Ronda 7: final ---------- */
export function R7({ g, live, data }: P) {
  const item = itemOf(data, 0);
  const cfg = roundCfg(7)!;
  const ps = players(live);
  const before = useMemo(() => {
    const t: Record<string, number> = {};
    for (const p of ps) t[p.id] = live.scores.filter((s) => s.pair_id === p.id && s.round !== 7).reduce((a, s) => a + s.points, 0);
    return ranking(ps, t);
  }, [ps, live.scores]);
  const revealOrder = [...before].reverse(); // de la última a la primera
  const cat = item?.prompt?.category;
  const q = item?.prompt?.question;
  if (g.phase === 'play') {
    return (
      <div className="center fill" style={{ gap: '3vh' }}>
        <div className="muted">Categoría · Category</div>
        <h1 className="tv-title" style={{ fontSize: '3em' }}><Tri t={cat} /></h1>
        {g.step === 0 ? (
          <>
            <p style={{ fontSize: '1.2em' }}>Apostad hasta la mitad de vuestros puntos.</p>
            <p className="sub">Bet up to half your points.</p>
            <Timer g={g} total={cfg.seconds!} />
            <Answered n={live.answered} of={ps.length} label="han apostado" />
          </>
        ) : (
          <>
            <h2 className="tv-prompt" style={{ textAlign: 'center' }}><Tri t={q} /></h2>
            <Timer g={g} total={cfg.seconds2!} />
          </>
        )}
      </div>
    );
  }
  const sol = item?.solution?.display as { es: string; en?: string } | undefined;
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column', gap: '2vh' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 className="tv-prompt" style={{ margin: '0 auto', fontSize: '1.6em' }}><Tri t={q} /></h2>
        {sol && <div className="display gold" style={{ fontSize: '2.4em', marginTop: '1vh' }}>{sol.es}{sol.en && <span className="sub" style={{ fontSize: '0.4em', marginLeft: '0.6em' }}>{sol.en}</span>}</div>}
      </div>
      <div className="scoreboard" style={{ gap: '0.8vh' }}>
        {revealOrder.slice(0, g.step).map(({ pair }) => {
          const a = data.answers.find((x) => x.pair_id === pair.id);
          const ok = r7Correct(item, a);
          const bet = a?.payload?.bet ?? 0;
          return (
            <motion.div key={pair.id} className="score-row" initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
              <span className="place">{ok ? '✓' : '✗'}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.8em', minWidth: 0 }}>
                <PairTag pair={pair} />
                <span>“{a?.payload?.text || '—'}”</span>
                <span className="muted" style={{ fontSize: '0.75em' }}>apuesta {bet}</span>
              </span>
              <span className="pts" style={{ color: ok ? 'var(--gold)' : 'var(--cranberry)' }}>{ok ? '+' : '−'}{bet}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
