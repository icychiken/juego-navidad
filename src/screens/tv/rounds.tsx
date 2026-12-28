import { T } from '../../config/texts';
import { phone } from '../../lib/api';
import { GUESS_SECONDS, VOTE_SECONDS } from '../../logic/flow';
import { getPin } from '../../lib/hostData';
import { host } from '../../lib/api';
import { roomLink } from '../../lib/room';
import QRCode from 'qrcode';
import { IS_FAMILION, SHOW_EN } from '../../config/edition';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RetoAnim, type RetoKind } from './retos';
import { AnimatePresence, motion } from 'motion/react';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { Game, Item, Pair } from '../../logic/types';
import { FINAL_RULES, roundCfg } from '../../config/rounds';
import { finalRows, pointsWithout, r3Matched, r4Guesses } from '../../logic/derive';
import { humHits, ranking, type HumSolution } from '../../logic/scoring';
import { useDrawChannel, drawId, paint, type Stroke } from '../../lib/draw';
import { useCountdown } from '../../lib/clock';
import { isPreparing } from '../../logic/players';
import { CountUp, PairTag, SHAPES, Tri } from '../../components/common';
import { sfx } from '../../lib/sound';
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
      {SHOW_EN && p.en && <p className="sub tv-prompt-en">{p.en}</p>}
    </div>
  );
}

function Head({ g, item, total, right }: { g: Game; item?: Item; total?: number; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '2vw' }}>
      <div style={{ flex: 1 }}>
        <div className="muted" style={{ fontSize: '0.8em', marginBottom: '1vh' }}>
          {total ? `${g.item + 1} de ${total}` : ''}
          {item?.meta?.little && <span style={{ marginLeft: '1em', background: 'var(--gold)', color: 'var(--fir)', fontWeight: 700, borderRadius: 99, padding: '0.25em 0.9em', fontSize: '1.15em' }}>🧒 Pregunta del peque · contesta el más joven</span>}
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
  // Reveal with suspense: the wrong options go out one by one, then the right one lights up.
  const nOpts = item?.options?.length ?? 0;
  const wrong = Array.from({ length: nOpts }, (_, i) => i).filter((i) => i !== correct);
  const lightAt = 0.45 * wrong.length + 0.35;
  useEffect(() => {
    if (!reveal) return;
    const ids = wrong.map((_, k) => setTimeout(() => sfx.tick(), 450 * k));
    ids.push(setTimeout(() => sfx.correct(), lightAt * 1000));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal, g.item]);
  const pickers = (i: number) => data.answers.filter((a) => a.idx === g.item && a.payload?.choice === i).map((a) => byId(live, a.pair_id)).filter(Boolean) as Pair[];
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
            initial={{ opacity: 0, y: 20 }}
            animate={reveal ? (i === correct ? { opacity: 1, y: 0, scale: [1, 1.08, 1] } : { opacity: 0.3, y: 0 }) : { opacity: 1, y: 0 }}
            transition={{ delay: reveal ? (i === correct ? lightAt : 0.45 * wrong.indexOf(i)) : 0.15 * i, duration: 0.45 }}>
            <span className="shape">{SHAPES[i]}</span>
            <span style={{ flex: 1 }}>{o.es}{SHOW_EN && o.en && o.en !== o.es && <span className="en">{o.en}</span>}</span>
            {reveal && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: lightAt + 0.5 }} className="pickers">
                {pickers(i).map((p) => <span key={p.id} title={p.team_name ?? ''}>{p.emoji || '🎁'}</span>)}
              </motion.span>
            )}
          </motion.div>
        ))}
      </div>
      {reveal && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: lightAt + 0.6 }}
          style={{ marginTop: '3vh', display: 'flex', gap: '0.7em', flexWrap: 'wrap', alignItems: 'center' }}>
          {right.length === 0 && <span className="muted">{SHOW_EN ? 'Nadie ha acertado. Nobody got it!' : 'Nadie ha acertado'}</span>}
          {right.map((a, i) => {
            const p = byId(live, a.pair_id);
            return p && (
              <motion.span key={a.id} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: lightAt + 0.8 + i * 0.15 }}>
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
/** Which how-to animation a challenge uses: meta.anim, or guessed from its name. */
function retoKind(item: { prompt?: { es?: string }; meta?: { anim?: string } } | undefined): RetoKind | null {
  const a = item?.meta?.anim;
  if (a === 'vasos' || a === 'papel' || a === 'caja' || a === 'calcetines' || a === 'galleta') return a;
  const es = item?.prompt?.es?.toLowerCase() ?? '';
  return es.includes('globo') ? 'vasos' : es.includes('calcet') ? 'calcetines' : es.includes('galleta') ? 'galleta' : es.includes('papel') ? 'papel' : es.includes('caja') ? 'caja' : null;
}

export function R2(props: P) {
  return itemOf(props.data, props.g.item)?.kind === 'hum' ? <Hum {...props} /> : <Retos {...props} />;
}

function Retos({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const total = Math.min(data.items.length, roundCfg(2)!.maxItems ?? 99);
  const left = useCountdown(g.timer_ends_at);
  const placed = players(live)
    .map((p) => ({ p, pts: pointsFor(live, `r2:${g.item}`, p.id) }))
    .filter((x) => x.pts > 0)
    .sort((a, b) => b.pts - a.pts);
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <RetoHead g={g} item={item} total={total} />
      <div className="center fill">
        {left !== null ? (
          <motion.div key={Math.ceil(left)} initial={{ scale: 1.15 }} animate={{ scale: 1 }}
            className="display" style={{ fontSize: '14em', lineHeight: 1, color: left <= 10 ? 'var(--cranberry)' : 'var(--gold)' }}>
            {Math.ceil(left)}
          </motion.div>
        ) : g.phase === 'play' && placed.length === 0 ? (
          retoKind(item) ? (
            <>
              <RetoAnim kind={retoKind(item)!} />
            </>
          ) : <p className="display" style={{ fontSize: '3em' }}>¿Preparados?{SHOW_EN && <> <span className="sub">Ready?</span></>}</p>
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

/** R2 humming: one player hums the song on their phone, the rest write song, artist and year. */
function Hum({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const total = Math.min(data.items.length, Math.max(1, players(live).length));
  const hummer = g.drawer_pair ? byId(live, g.drawer_pair) : undefined;
  const reveal = g.phase === 'reveal';
  const sol = item?.solution as HumSolution | undefined;
  const tag = `r2:${g.item}`;
  const rows = players(live).filter((p) => p.id !== g.drawer_pair).map((p) => {
    const a = data.answers.find((x) => x.idx === g.item && x.pair_id === p.id);
    return { p, a: a?.payload ?? {}, h: sol ? humHits(sol, a?.payload ?? {}) : null, pts: pointsFor(live, tag, p.id) };
  }).sort((x, y) => y.pts - x.pts);
  const mark = (ok: boolean | number) => <span style={{ color: ok === 1 || ok === true ? 'var(--gold)' : ok ? 'var(--snow)' : 'var(--cranberry)' }}>{ok === 1 || ok === true ? '✓' : ok ? '½' : '✗'}</span>;
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column', gap: '2vh' }}>
      <div className="muted" style={{ fontSize: '0.8em' }}>Canción {g.item + 1} de {total}</div>
      {!reveal ? (
        <div className="center fill" style={{ gap: '3vh' }}>
          <div style={{ fontSize: '6em', lineHeight: 1 }} aria-hidden>🎤</div>
          {hummer && <h2 className="tv-prompt" style={{ margin: 0, textAlign: 'center' }}>Tararea <PairTag pair={hummer} /></h2>}
          <p style={{ margin: 0, fontSize: '1.2em', textAlign: 'center' }}>Los demás, en el móvil: <b className="gold">canción, grupo y año</b></p>
          <div className="rowx" style={{ gap: '3vw', alignItems: 'center' }}>
            {isPreparing(g) && <p className="muted" style={{ margin: 0, fontSize: '1.1em' }}>El reloj arranca cuando pulse «Estoy listo» en su móvil</p>}
            <Timer g={g} total={roundCfg(2)!.seconds ?? 60} />
            {!isPreparing(g) && <Answered n={live.answered} of={Math.max(0, players(live).length - 1)} />}
          </div>
        </div>
      ) : (
        <>
          {sol && (
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }} style={{ textAlign: 'center' }}>
              <div className="display gold" style={{ fontSize: '2.6em', lineHeight: 1.05 }}>{sol.song.title}</div>
              <div style={{ fontSize: '1.4em' }}>{sol.song.artist} · {sol.song.year}</div>
            </motion.div>
          )}
          <div className="scoreboard" style={{ display: 'grid', gridTemplateColumns: rows.length > 3 ? '1fr 1fr' : '1fr', gap: '1vh 1vw', width: 'min(94vw, 1500px)', fontSize: rows.length > 3 ? '0.8em' : '1em', marginTop: '1vh' }}>
            {rows.map(({ p, a, h, pts }, i) => (
              <motion.div key={p.id} className="score-row" initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.12, duration: 0.3 }}>
                <span className="place">{pts > 0 ? '✓' : '·'}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.8em', minWidth: 0, flexWrap: 'wrap' }}>
                  <PairTag pair={p} />
                  {h && <span style={{ fontSize: '0.8em' }}>{mark(h.title)} {a.title || '—'} · {mark(h.artist)} {a.artist || '—'} · {mark(h.year)} {a.year || '—'}</span>}
                </span>
                <span className="pts" style={{ color: pts > 0 ? 'var(--gold)' : 'var(--snow-dim)' }}>{pts > 0 ? `+${pts}` : '0'}</span>
              </motion.div>
            ))}
            {hummer && pointsFor(live, tag, hummer.id) > 0 && (
              <div className="score-row"><span className="place">🎤</span><span><PairTag pair={hummer} /> <span className="muted" style={{ fontSize: '0.8em' }}>por tararear</span></span><span className="pts gold">+{pointsFor(live, tag, hummer.id)}</span></div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** R2 header: the challenge's short name big, then what to do and the material, so the animation keeps its room. */
function RetoHead({ g, item, total }: { g: Game; item?: Item; total: number }) {
  const es = item?.prompt?.es ?? '';
  const cut = es.indexOf(':');
  const name = cut > 0 ? es.slice(0, cut) : es;
  const how = cut > 0 ? es.slice(cut + 1).trim() : '';
  return (
    <div>
      <div className="muted" style={{ fontSize: '0.8em', marginBottom: '0.6vh' }}>{total ? `${g.item + 1} de ${total}` : ''}</div>
      <h2 className="display" style={{ fontSize: '2.6em', margin: 0, lineHeight: 1.05 }}>{name}</h2>
      {how && <p style={{ margin: '0.8vh 0 0', fontSize: '1.05em', maxWidth: '70ch' }}>{how.charAt(0).toUpperCase() + how.slice(1)}.</p>}
      {item?.meta?.materials && <p className="gold" style={{ margin: '0.6vh 0 0', fontSize: '0.9em' }}>Material: {item.meta.materials}</p>}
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
  // Each slot opens with a chime, brighter the higher it is on the board.
  useEffect(() => { if (reveal && g.step > 0) sfx.ding(Math.max(0, order.length - g.step)); }, [reveal, g.step, order.length]);
  const voted = !!item?.meta?.vote;
  // Voted on the spot: the board is saved when the vote closes, so fetch it again for the reveal.
  useEffect(() => { if (voted && reveal && g.step === 0) data.reload?.(); }, [voted, reveal, g.step, g.item]); // eslint-disable-line react-hooks/exhaustive-deps
  if (voted && !reveal) return <R3Vote g={g} live={live} item={item!} total={total} />;
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <Head g={g} item={item} total={total} right={!reveal && (
        <div className="center" style={{ gap: '1vh' }}>
          <Timer g={g} total={cfg.seconds!} />
          <Answered n={live.answered} of={players(live).length} />
        </div>
      )} />
      {reveal ? (
        <div className={'board' + (order.length > 4 ? ' two' : '')} style={{ gridTemplateRows: `repeat(${order.length > 4 ? Math.ceil(order.length / 2) : order.length}, auto)` }}>
          {order.map(({ s, i }, rank) => {
            const open = opened(rank);
            const hits = Object.entries(matched).filter(([, slots]) => slots.includes(i)).map(([pid]) => byId(live, pid)).filter(Boolean) as Pair[];
            return (
              <motion.div key={`${i}${open ? 'o' : 'c'}`} className={'slot' + (open ? ' open' : '')} style={{ transformPerspective: 900 }}
                initial={open ? { rotateX: -100, opacity: 0.4 } : false} animate={{ rotateX: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 13 }}>
                <span className="n">{rank + 1}</span>
                <span className="txt">{open ? <>{s.text.es}{SHOW_EN && s.text.en && <span className="sub" style={{ marginLeft: '0.6em', fontSize: '0.75em' }}>{s.text.en}</span>}</> : ''}</span>
                {open && <span className="hits">{hits.map((p) => <span key={p.id} title={p.team_name ?? ''} style={{ fontSize: '1.1em' }}>{p.emoji || '🎁'}</span>)}</span>}
                <span className="cnt">{open ? <CountUp value={s.count} ms={600} /> : ''}</span>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="center fill"><p className="muted" style={{ fontSize: '1.3em' }}>Escribid <b className="gold">una sola respuesta</b> en el móvil{SHOW_EN && ' · Write just one answer'}</p></div>
      )}
    </div>
  );
}

/** R3 voted on the spot: step 0 everyone votes with the QR, step 1 the teams guess the most voted. */
function R3Vote({ g, live, item, total }: { g: Game; live: Live; item: Item; total: number }) {
  const voting = g.step === 0;
  // Options come from the server: for «¿quién es más probable…?» they are the people at the table.
  const [opts, setOpts] = useState<{ es: string; en?: string }[]>((item.options ?? []) as { es: string }[]);
  useEffect(() => { phone.item().then((x) => setOpts((x?.options ?? []) as { es: string }[])).catch(() => {}); }, [g.item, g.step, live.pairs.length]);
  const [qr, setQr] = useState('');
  const [votes, setVotes] = useState(0);
  useEffect(() => {
    QRCode.toDataURL(roomLink('votar'), { margin: 1, width: 520, color: { dark: '#0e3a2c', light: '#fbf6ec' } }).then(setQr);
  }, []);
  useEffect(() => {
    if (!voting) return;
    let on = true;
    const tick = () => host.survey(getPin()).then((r) => { if (on) setVotes((r ?? []).filter((x) => x.idx === g.item).length); }).catch(() => {});
    tick();
    const t = setInterval(tick, 2000);
    return () => { on = false; clearInterval(t); };
  }, [voting, g.item]);
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="muted" style={{ fontSize: '0.8em', marginBottom: '0.6vh' }}>{g.item + 1} de {total} · {voting ? 'Votación secreta' : 'Ahora adivinad'}</div>
      <h2 className="tv-prompt" style={{ margin: 0 }}>{item.prompt?.es}</h2>
      <div style={{ display: 'flex', gap: '3vw', alignItems: 'center', flex: 1, marginTop: '2vh' }}>
        <div style={{ flex: 1, display: 'grid', gap: '1.4vh', gridTemplateColumns: opts.length > 5 ? '1fr 1fr' : '1fr', columnGap: '1.2vw' }}>
          {opts.map((o, i) => (
            <motion.div key={i} className="slot open" initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.08, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}>
              <span className="n">{String.fromCharCode(65 + i)}</span>
              <span className="txt">{o.es}</span>
            </motion.div>
          ))}
        </div>
        <div className="center" style={{ gap: '1.2vh', width: '30vw' }}>
          {voting ? (
            <>
              <div className="qr-card">{qr && <img src={qr} alt="Código QR para votar" style={{ width: '24vh', height: '24vh' }} />}</div>
              <p style={{ margin: 0, fontSize: '1em', textAlign: 'center' }}>Cada persona, desde su móvil:<br /><b className="gold">escanea y vota en secreto</b></p>
              <div className="rowx" style={{ gap: '1.5vw', alignItems: 'center', fontSize: '0.8em' }}>
                <Timer g={g} total={VOTE_SECONDS} />
                <div className="counter" style={{ fontSize: '1.4em' }}><b>{votes}</b> {votes === 1 ? 'voto' : 'votos'}</div>
              </div>
            </>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: '1.2em', textAlign: 'center' }}>¿Qué ha votado <b className="gold">más gente</b>?<br /><span className="muted" style={{ fontSize: '0.8em' }}>{IS_FAMILION ? 'Elige en tu móvil' : 'Elegid en el móvil del equipo'} · 40 puntos por cada voto</span><br /><span className="sub" style={{ fontSize: '0.7em' }}>What did most people vote? Pick on your phone · 40 points per vote</span></p>
              <Timer g={g} total={GUESS_SECONDS} />
              <Answered n={live.answered} of={players(live).length} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Ronda 4: Dibuixa-ho! ---------- */
export function R4({ g, live, data, demoStrokes }: P & { demoStrokes?: Stroke[] }) {
  const item = itemOf(data, g.item);
  const cfg = roundCfg(4)!;
  const drawer = g.drawer_pair ? byId(live, g.drawer_pair) : undefined;
  const channel = useDrawChannel(`${g.item}`, 'viewer', drawId(g));
  const strokes = demoStrokes ?? channel.strokes;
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
  const left = useCountdown(g.timer_ends_at);
  const pista: string | undefined = item?.meta?.pista?.es;
  const showPista = !!pista && (reveal || (left !== null && left <= (cfg.seconds ?? 60) / 2));
  return (
    <div className="fill" style={{ display: 'flex', gap: '3vw', alignItems: 'center' }}>
      <div className="canvas-frame"><canvas ref={cv} aria-label="Dibujo en directo" /></div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2vh' }}>
        <div>
          <div className="muted" style={{ fontSize: '0.8em' }}>{IS_FAMILION ? 'Dibuja · Drawing' : 'Dibuixa · Dibuja · Drawing'}</div>
          {drawer && <div style={{ fontSize: '1.2em', marginTop: '0.4em' }}><PairTag pair={drawer} /></div>}
        </div>
        {reveal && word ? (
          <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <div className="display gold" style={{ fontSize: '3em' }}>{IS_FAMILION ? word.es : word.ca ?? word.es}</div>
            {!IS_FAMILION && <div className="sub">{[word.es, word.en].filter(Boolean).join(' · ')}</div>}
          </motion.div>
        ) : (
          <>
            {isPreparing(g) && <p style={{ margin: 0 }}>Está pensando el dibujo.<span className="muted" style={{ display: 'block' }}>El reloj arranca cuando pulse «Estoy listo».</span></p>}
            <Timer g={g} total={cfg.seconds!} />
          </>
        )}
        <AnimatePresence>
          {showPista && !reveal && (
            <motion.div key="pista" initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
              style={{ background: 'var(--gold)', color: 'var(--fir)', borderRadius: 14, padding: '0.4em 0.8em', fontSize: '0.95em' }}>
              <b>Pista:</b> {pista}
            </motion.div>
          )}
        </AnimatePresence>
        <div>
          <div className="muted" style={{ fontSize: '0.8em', marginBottom: '0.5em' }}>{IS_FAMILION ? 'Lo han adivinado · Guessed it' : 'Ho han endevinat · Lo han adivinado'}</div>
          <div style={{ display: 'flex', flexDirection: IS_FAMILION ? 'row' : 'column', flexWrap: 'wrap', gap: '0.5em', fontSize: IS_FAMILION ? '0.8em' : undefined }}>
            <AnimatePresence>
              {guesses.map((x, i) => {
                const p = byId(live, x.pair_id);
                return p && (
                  <motion.div key={x.pair_id} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
                    <PairTag pair={p} /> {i === 0 && '🥇'} {x.catalan && !IS_FAMILION && <span className="gold">· en català!</span>}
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
        <div className="center fill"><p className="muted">{T.tvQuipWrite}</p></div>
      )}
      {voting && <p className="muted center" style={{ marginTop: '2vh' }}>{T.tvQuipVote}</p>}
    </div>
  );
}

/* ---------- Ronda 7: final ---------- */
export function R7({ g, live, data }: P) {
  const item = itemOf(data, g.item);
  const cfg = roundCfg(7)!;
  const ps = players(live);
  const total = Math.min(data.items.length, cfg.maxItems ?? 99);
  const last = g.item === total - 1;
  const isYear = item?.kind === 'final_year';
  const cat = item?.prompt?.category;
  const q = item?.prompt?.question;
  const rows = useMemo(() => {
    const ids = ps.map((p) => p.id);
    return finalRows(item, data.answers, ids, pointsWithout(live.scores, ids, `r7:${g.item}`), FINAL_RULES);
  }, [item, data.answers, ps, live.scores, g.item]);
  const before = useMemo(() => {
    const t: Record<string, number> = {};
    for (const p of ps) t[p.id] = live.scores.filter((s) => s.pair_id === p.id && s.tag !== `r7:${g.item}`).reduce((a, s) => a + s.points, 0);
    return ranking(ps, t);
  }, [ps, live.scores, g.item]);

  if (g.phase === 'play') {
    return (
      <div className="center fill" style={{ gap: '2.5vh' }}>
        <div className="muted">Pregunta {g.item + 1} de {total} · {T.tvCategory}</div>
        <h1 className="tv-title" style={{ fontSize: g.step === 0 ? '3.4em' : '2em' }}><Tri t={cat} /></h1>
        {g.step === 0 ? (
          <>
            {IS_FAMILION ? <>
              <p style={{ fontSize: '1.2em', margin: 0 }}>Apuesta desde {FINAL_RULES.minBet} hasta todos tus puntos.</p>
              <p className="sub" style={{ margin: 0 }}>Con menos de {FINAL_RULES.rescueBelow} no apuestas: si aciertas, +{FINAL_RULES.rescuePoints}.</p>
            </> : <>
              <p style={{ fontSize: '1.2em', margin: 0 }}>{T.tvBetRange}</p>
              <p className="sub" style={{ margin: 0 }}>Bet between 0 and 300 points.</p>
            </>}
            <Timer g={g} total={cfg.seconds!} />
            <Answered n={live.answered} of={ps.length} label="han apostado" />
          </>
        ) : (
          <>
            <h2 className="tv-prompt" style={{ textAlign: 'center' }}><Tri t={q} /></h2>
            {isYear && <p className="gold" style={{ margin: 0 }}>{FINAL_RULES.yearBands ? 'Exacto: todo · a 5 años o menos: la mitad' : 'Gana quien más se acerque · Closest wins'}</p>}
            <Timer g={g} total={cfg.seconds2!} />
          </>
        )}
      </div>
    );
  }

  const sol = item?.solution?.display as { es: string; en?: string } | undefined;
  const sorted = last
    ? [...before].reverse().map((r) => rows.find((x) => x.pair_id === r.pair.id)!).filter(Boolean).slice(0, g.step)
    : [...rows].sort((a, b) => (isYear ? (a.distance ?? 1e9) - (b.distance ?? 1e9) : Number(b.correct) - Number(a.correct)));
  return (
    <div className="fill" style={{ display: 'flex', flexDirection: 'column', gap: '2vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="muted" style={{ fontSize: '0.8em' }}>Pregunta {g.item + 1} de {total}{last ? ' · ¡la última!' : ''}</div>
        <h2 className="tv-prompt" style={{ margin: '0.3em auto 0', fontSize: '1.5em' }}><Tri t={q} /></h2>
        {sol && <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="display gold" style={{ fontSize: '2.6em', marginTop: '1vh' }}>{sol.es}{SHOW_EN && sol.en && sol.en !== sol.es && <span className="sub" style={{ fontSize: '0.4em', marginLeft: '0.6em' }}>{sol.en}</span>}</motion.div>}
      </div>
      <div className="scoreboard" style={{ gap: '0.8vh' }}>
        {sorted.map((r, i) => {
          const pair = byId(live, r.pair_id)!;
          return (
            <motion.div key={r.pair_id} className="score-row" initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: last ? 0 : 0.4 + i * 0.25 }}>
              <span className="place">{r.points > 0 ? '✓' : r.points < 0 ? '✗' : '='}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4em 0.8em', minWidth: 0, flexWrap: 'wrap' }}>
                <PairTag pair={pair} />
                <span style={{ whiteSpace: 'nowrap' }}>“{r.text || '—'}”</span>
                {isYear && r.distance !== null && <span className="muted" style={{ fontSize: '0.75em', whiteSpace: 'nowrap' }}>{r.distance === 0 ? '¡exacto!' : `a ${r.distance} ${r.distance === 1 ? 'año' : 'años'}`}</span>}
                <span className="muted" style={{ fontSize: '0.75em', whiteSpace: 'nowrap' }}>{r.rescue ? 'sin apuesta' : `apuesta ${r.bet}`}</span>
              </span>
              <span className="pts" style={{ color: r.points > 0 ? 'var(--gold)' : r.points < 0 ? 'var(--cranberry)' : 'var(--snow-dim)' }}>
                {r.points > 0 ? `+${r.points}` : r.points < 0 ? `−${-r.points}` : '0'}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
