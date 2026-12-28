import { T } from '../../config/texts';
import { voterId } from '../../lib/vote';
import { IS_FAMILION, SHOW_EN } from '../../config/edition';
import { useEffect, useRef, useState } from 'react';
import { phone, reasonText } from '../../lib/api';
import { useCountdown } from '../../lib/clock';
import { paint, useDrawChannel, drawId, SEND_MS, type Stroke } from '../../lib/draw';
import { SHAPES } from '../../components/common';
import { HorseFigure } from '../../components/Horse';
import { HORSES, RACE_MIN_BET, RIDERS_PER_HORSE } from '../../config/horses';
import { FINAL_RULES } from '../../config/rounds';
import { Center, type Ctx } from './Phone';
import { LITTLE_STEP } from '../../logic/flow';
import { isPreparing, noPresenter } from '../../logic/players';
import { ReadyButton } from './remote';

/** Without presenter, the performer starts the clock when ready; meanwhile the rest wait. */
function StartMyTurn({ ctx }: { ctx: Ctx }) {
  return <ReadyButton g={ctx.g} live={ctx.live} me={ctx.me} token={ctx.token} toast={ctx.toast} refresh={ctx.refresh} label="Estoy listo: arranca el reloj · Start" done="✓ ¡Allá vamos!" />;
}
function PerformerWait({ ctx, big }: { ctx: Ctx; big: string }) {
  const p = ctx.live.pairs.find((x) => x.id === ctx.g.drawer_pair);
  return <Center big={big} text={`${p?.team_name ?? p?.members ?? 'Alguien'} se está preparando`} sub="El reloj arranca cuando pulse su botón · Getting ready" />;
}

export function PhoneRound({ ctx }: { ctx: Ctx }) {
  const { g } = ctx;
  switch (g.round) {
    case 1: return <Q1 ctx={ctx} />;
    case 2: return ctx.item?.kind === 'hum' ? <QHum ctx={ctx} /> : <Center big="👀" text={T.watchTvBang} sub={ctx.item?.prompt?.es ?? ''} />;
    case 3: return <Q3 ctx={ctx} />;
    case 4: return <Q4 ctx={ctx} />;
    case 5: return <Q5 ctx={ctx} />;
    case 6: return <Q6 ctx={ctx} />;
    case 7: return <Q7 ctx={ctx} />;
  }
  return null;
}

function Clock({ endsAt }: { endsAt: string | null }) {
  const left = useCountdown(endsAt);
  if (left === null) return null;
  const s = Math.ceil(left);
  return <span className="display" style={{ color: s <= 5 ? 'var(--cranberry)' : 'var(--gold)', fontSize: '1.6em' }} aria-label={`${s} segundos`}>{s}s</span>;
}

function useTimeUp(endsAt: string | null) {
  const left = useCountdown(endsAt);
  return left !== null && left <= 0;
}

const myPoints = (ctx: Ctx, tag: string) =>
  ctx.live.scores.filter((s) => s.tag === tag && s.pair_id === ctx.me.id).reduce((a, s) => a + s.points, 0);

async function send(ctx: Ctx, payload: Record<string, unknown>, ok = 'Enviado ✓') {
  try {
    const r = await phone.submit(ctx.token, payload);
    ctx.toast(r.ok ? ok : reasonText(r.reason));
    if (r.ok) navigator.vibrate?.(40);
  } catch { ctx.toast(reasonText()); }
  ctx.refresh();
}

/* ---------- R1 ---------- */
function Q1({ ctx }: { ctx: Ctx }) {
  const { g, item, status } = ctx;
  const chosen: number | undefined = status?.answer?.choice;
  const over = useTimeUp(g.timer_ends_at);
  if (g.phase === 'play' && g.step === LITTLE_STEP) {
    return <Center big="🧒" text="¡Pregunta del peque!" sub={IS_FAMILION ? 'Dale el móvil al más joven · Give the phone to the youngest' : 'Dadle el móvil al más joven de la pareja · Give the phone to the youngest'} />;
  }
  if (g.phase === 'reveal') {
    const correct = item?.solution?.index;
    if (chosen === undefined) return <Center big="⌛" text={IS_FAMILION ? 'No contestaste a tiempo' : 'No contestasteis a tiempo'} sub={`Era la ${SHAPES[correct] ?? ''} · Time’s up! It was ${SHAPES[correct] ?? ''}`} />;
    return chosen === correct
      ? <Center big="🎉" text={`¡Correcto! +${myPoints(ctx, `r1:${g.item}`)}`} sub="Correct!" />
      : <Center big="😅" text={`Era la ${SHAPES[correct] ?? '?'}`} sub="Not this time" />;
  }
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">Pregunta {g.item + 1}{item?.meta?.little && <b className="gold"> · 🧒 contesta el peque</b>}</span>
        <Clock endsAt={g.timer_ends_at} />
      </div>
      <h2>{item?.prompt?.es}</h2>
      {SHOW_EN && item?.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
      {chosen !== undefined ? (
        <Center big={SHAPES[chosen]} text="Respuesta enviada" sub={T.watchTvSub} />
      ) : over ? (
        <Center big="⌛" text="Se acabó el tiempo" />
      ) : (
        <div className="big-opts">
          {(item?.options ?? []).map((o, i) => (
            <button key={i} className={`big-opt opt-${i}`} onClick={() => send(ctx, { choice: i })}>
              <span className="shape" aria-hidden>{SHAPES[i]}</span>
              <span>{o.es}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- R2: tararea y adivina ---------- */
type Song = { title: string; artist: string; year: number };

function QHum({ ctx }: { ctx: Ctx }) {
  const { g, item, me, token, status } = ctx;
  const humming = g.drawer_pair === me.id;
  const [song, setSong] = useState<Song | null>(null);
  const [f, setF] = useState({ title: '', artist: '', year: '' });
  const over = useTimeUp(g.timer_ends_at);
  const sent = status?.answer as { title?: string; artist?: string; year?: string } | null;
  useEffect(() => {
    if (humming) phone.secretWord(token).then((w) => setSong(w as unknown as Song)).catch(() => setSong(null)); else setSong(null);
  }, [humming, g.item, token]);
  useEffect(() => { setF({ title: sent?.title ?? '', artist: sent?.artist ?? '', year: sent?.year ?? '' }); }, [g.item]); // eslint-disable-line react-hooks/exhaustive-deps
  if (g.phase === 'reveal') {
    const s = item?.solution?.song as Song | undefined;
    const pts = myPoints(ctx, `r2:${g.item}`);
    return <Center big={pts > 0 ? '🎉' : '🎤'} text={s ? `${s.title}` : T.watchTv} sub={[s ? `${s.artist} · ${s.year}` : '', pts > 0 ? `+${pts} puntos` : ''].filter(Boolean).join(' · ')} />;
  }
  if (humming) {
    return (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">{T.humYourTurn}</span><Clock endsAt={g.timer_ends_at} /></div>
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="muted" style={{ fontSize: '0.85em' }}>Canción secreta</div>
          <div className="display gold" style={{ fontSize: '2em', lineHeight: 1.1 }}>{song?.title ?? '…'}</div>
          {song && <div className="sub">{song.artist} · {song.year}</div>}
        </div>
        <p style={{ margin: 0 }}>{T.humHow.split(/<|>/).map((x, i) => (i === 1 ? <b key={i}>{x}</b> : x))}</p>
        <p className="muted" style={{ margin: 0 }}>{T.humGain}</p>
        {isPreparing(g) && <StartMyTurn ctx={ctx} />}
      </>
    );
  }
  if (isPreparing(g)) return <PerformerWait ctx={ctx} big="🎤" />;
  const upd = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { title: f.title.trim(), artist: f.artist.trim(), year: f.year.trim() }, T.humSaved); }}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.7em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Canción {g.item + 1}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2 style={{ margin: 0 }}>¿Qué canción es?</h2>
      <label>Canción <span className="muted">· 100</span>
        <input className="field" value={f.title} onChange={upd('title')} maxLength={60} disabled={over} autoComplete="off" placeholder="Título" /></label>
      <label>Grupo o artista <span className="muted">· 50</span>
        <input className="field" value={f.artist} onChange={upd('artist')} maxLength={60} disabled={over} autoComplete="off" placeholder="Quién la canta" /></label>
      <label>Año <span className="muted">· 50 exacto, 25 a 5 años o menos</span>
        <input className="field" value={f.year} onChange={upd('year')} maxLength={4} disabled={over} inputMode="numeric" autoComplete="off" placeholder="Por ejemplo 1999" /></label>
      <button className="btn" disabled={over || !(f.title.trim() || f.artist.trim() || f.year.trim())}>{sent ? 'Cambiar respuesta' : 'Enviar'}</button>
      {sent && <p className="muted" style={{ margin: 0 }}>Enviado: {[sent.title, sent.artist, sent.year].map((x) => x || '—').join(' · ')}</p>}
    </form>
  );
}

/* ---------- R3 ---------- */
/** R3 voted on the spot. Step 0: the phone's holder votes like everyone else. Step 1: the team guesses the most voted. */
function Q3Vote({ ctx }: { ctx: Ctx }) {
  const { g, item, status, toast } = ctx;
  const opts = (item?.options ?? []) as { es: string; en?: string }[];
  const over = useTimeUp(g.timer_ends_at);
  const [mine, setMine] = useState<number | null>(null);
  useEffect(() => { setMine(null); }, [g.item]);
  const guess: string = status?.answer?.answers?.[0] ?? '';
  if (g.phase === 'reveal') return <Center big="👀" text={T.watchTvBang} sub="Se destapan los votos" />;
  const voting = g.step === 0;
  const tap = async (i: number) => {
    if (over) return;
    if (voting) {
      const r = await phone.tableVote(voterId(), i);
      if (r.ok) { setMine(i); toast('Voto guardado ✓'); } else toast(reasonText(r.reason));
    } else send(ctx, { answers: [opts[i].es] }, `Elegida ✓ ${T.changeUntilEnd}`);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">{voting ? 'Vota tú, en secreto' : IS_FAMILION ? 'Ahora, adivina' : 'Ahora, en equipo'}</span><Clock endsAt={g.timer_ends_at} />
      </div>
      <h2 style={{ margin: 0 }}>{item?.prompt?.es}</h2>
      <p className="muted" style={{ margin: 0 }}>{voting
        ? 'Tu voto personal. Los demás votan con su móvil desde el QR de la tele.'
        : '¿Qué opción ha votado más gente? 40 puntos por cada persona que la votó.'}</p>
      {SHOW_EN && <p className="sub" style={{ margin: 0 }}>{voting ? 'Your own secret vote.' : 'Which one did most people vote for? 40 points per vote.'}</p>}
      <div className="pick-list">
        {opts.map((o, i) => {
          const on = voting ? mine === i : guess === o.es;
          return <button key={i} className={'pick' + (on ? ' on' : '')} disabled={over} onClick={() => tap(i)}>{o.es}</button>;
        })}
      </div>
    </div>
  );
}

function Q3({ ctx }: { ctx: Ctx }) {
  const { item } = ctx;
  if (item?.meta?.vote) return <Q3Vote ctx={ctx} />;
  return <Q3Text ctx={ctx} />;
}

function Q3Text({ ctx }: { ctx: Ctx }) {
  const { g, item, status } = ctx;
  const sent: string = status?.answer?.answers?.[0] ?? '';
  const [val, setVal] = useState('');
  const over = useTimeUp(g.timer_ends_at);
  useEffect(() => { setVal(sent); }, [g.item, status?.answer]); // eslint-disable-line react-hooks/exhaustive-deps
  if (g.phase === 'reveal') return <Center big="👀" text={T.watchTvBang} sub="Se destapan las respuestas" />;
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { answers: [val.trim()] }, `Guardada ✓ ${T.changeUntilEnd}`); }}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Encuesta {g.item + 1}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{item?.prompt?.es}</h2>
      {SHOW_EN && item?.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
      <p className="muted" style={{ margin: 0 }}>{IS_FAMILION ? 'Una sola respuesta: la que creas que más se repitió en la encuesta.' : 'Una sola respuesta: la que creáis que más dijo la familia.'}</p>
      <input className="field" value={val} maxLength={60} disabled={over} aria-label={IS_FAMILION ? 'Tu respuesta' : 'Vuestra respuesta'}
        placeholder={IS_FAMILION ? 'Tu respuesta' : 'Vuestra respuesta'} onChange={(e) => setVal(e.target.value)} />
      <button className="btn" disabled={over || !val.trim()}>{sent ? 'Cambiar respuesta' : 'Enviar respuesta'}</button>
      {sent && <p className="muted" style={{ margin: 0 }}>Enviada: {sent}</p>}
    </form>
  );
}

/* ---------- R4 ---------- */
function Q4({ ctx }: { ctx: Ctx }) {
  const { g, item, me, token } = ctx;
  const drawing = g.drawer_pair === me.id;
  const [word, setWord] = useState<{ ca?: string; es: string; en?: string } | null>(null);
  useEffect(() => {
    if (drawing) phone.secretWord(token).then(setWord).catch(() => setWord(null)); else setWord(null);
  }, [drawing, g.item, token]);
  if (g.phase === 'reveal') {
    const w = item?.solution?.word;
    const pts = myPoints(ctx, `r4:${g.item}`);
    return <Center big={pts > 0 ? '🎉' : '🎨'} text={w ? `Era: ${IS_FAMILION ? w.es : w.ca ?? w.es}` : T.watchTv} sub={pts > 0 ? `+${pts} puntos` : w ? (IS_FAMILION ? [] : [w.es, w.en]).filter(Boolean).join(' · ') : ''} />;
  }
  if (isPreparing(g)) {
    if (!drawing) return <PerformerWait ctx={ctx} big="🎨" />;
    return (
      <>
        <span className="muted">Te toca dibujar · Your turn to draw</span>
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="muted" style={{ fontSize: '0.85em' }}>Palabra secreta · Secret word</div>
          <div className="display gold" style={{ fontSize: '2em' }}>{word?.es ?? '…'}</div>
        </div>
        <p style={{ margin: 0 }}>Piensa cómo dibujarla. Tendrás 60 segundos, sin letras ni números.</p>
        <StartMyTurn ctx={ctx} />
      </>
    );
  }
  if (drawing) return <Drawer ctx={ctx} word={word} />;
  return <Guesser ctx={ctx} />;
}

function Pista({ ctx }: { ctx: Ctx }) {
  const left = useCountdown(ctx.g.timer_ends_at);
  const pista: string | undefined = ctx.item?.meta?.pista?.es;
  if (!pista || left === null || left > 30) return null;
  return <p className="card" style={{ margin: 0, background: 'var(--gold)', color: 'var(--fir)' }}><b>Pista:</b> {pista}</p>;
}

const INKS = ['#102a20', '#c8323b', '#1f7a4d', '#2a62c9', '#e0a21b'];

function Drawer({ ctx, word }: { ctx: Ctx; word: { ca?: string; es: string; en?: string } | null }) {
  const { g } = ctx;
  const { strokes, send: sendStroke, clear } = useDrawChannel(`${g.item}`, 'drawer', drawId(g));
  const cv = useRef<HTMLCanvasElement>(null);
  const cur = useRef<Stroke | null>(null);
  const last = useRef(0);
  const sentPts = useRef(0); // points of the current stroke the TV already has
  const [ink, setInk] = useState(INKS[0]);
  const [w, setW] = useState(0.012);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const r = c.getBoundingClientRect();
    c.width = Math.round(r.width * devicePixelRatio); c.height = Math.round(r.height * devicePixelRatio);
    paint(c, cur.current && !strokes.find((s) => s.id === cur.current!.id) ? [...strokes, cur.current] : strokes);
  }, [strokes]);
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = cv.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
  };
  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    cur.current = { id: Math.random().toString(36).slice(2), color: ink, w, pts: [pos(e)] };
    flush();
  };
  const flush = () => {
    const c = cur.current; if (!c) return;
    last.current = performance.now();
    sendStroke({ ...c, pts: [...c.pts] }, c.pts.length === 1 ? 0 : sentPts.current);
    sentPts.current = c.pts.length;
  };
  const move = (e: React.PointerEvent) => {
    if (!cur.current) return;
    cur.current.pts.push(pos(e));
    const now = performance.now();
    if (now - last.current > SEND_MS) flush();
    else paint(cv.current!, [...strokes.filter((s) => s.id !== cur.current!.id), cur.current]);
  };
  const up = () => { if (cur.current && sentPts.current < cur.current.pts.length) flush(); cur.current = null; };
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">{IS_FAMILION ? '¡Dibuja!' : 'Dibuixeu! · ¡Dibujad!'}</span><Clock endsAt={g.timer_ends_at} />
      </div>
      <div className="card" style={{ textAlign: 'center' }}>
        <div className="muted" style={{ fontSize: '0.85em' }}>{IS_FAMILION ? 'Palabra secreta · Secret word' : 'Paraula secreta · Palabra secreta'}</div>
        <div className="display gold" style={{ fontSize: '2em' }}>{(IS_FAMILION ? word?.es : word?.ca ?? word?.es) ?? '…'}</div>
        {word && !IS_FAMILION && <div className="sub">{[word.es, word.en].filter(Boolean).join(' · ')}</div>}
        <div className="muted" style={{ fontSize: '0.8em', marginTop: '0.4em' }}>{SHOW_EN ? 'Sin letras ni números · No letters or numbers' : 'Sin letras ni números'}</div>
        {ctx.item?.meta?.pista?.es && <div className="muted" style={{ fontSize: '0.8em' }}>A los 30 s los demás verán la pista: {ctx.item.meta.pista.es}</div>}
      </div>
      <div className="draw-pad">
        <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Lienzo para dibujar" />
      </div>
      <div className="swatches">
        {INKS.map((c) => <button key={c} className={'swatch' + (c === ink ? ' on' : '')} style={{ background: c }} onClick={() => setInk(c)} aria-label={`Color ${c}`} />)}
        <button className="btn ghost small" onClick={() => setW(w > 0.015 ? 0.012 : 0.03)}>{w > 0.015 ? 'Fino' : 'Grueso'}</button>
        <span style={{ flex: 1 }} />
        <button className="btn red small" onClick={clear}>Borrar</button>
      </div>
    </>
  );
}

function Guesser({ ctx }: { ctx: Ctx }) {
  const { g, status } = ctx;
  const [v, setV] = useState('');
  const over = useTimeUp(g.timer_ends_at);
  const mine: { text: string }[] = status?.answer?.guesses ?? [];
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">{IS_FAMILION ? '¿Qué es?' : 'Què és? · ¿Qué es?'}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{IS_FAMILION ? 'Mira el dibujo en la tele y escribe qué es' : 'Mirad el dibujo en la tele y escribid qué es'}</h2>
      <Pista ctx={ctx} />
      {!IS_FAMILION && <p className="gold" style={{ margin: 0 }}>En català: +25 punts!</p>}
      <form className="rowx" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { send(ctx, { text: v.trim() }, 'Enviado'); setV(''); } }}>
        <input className="field" style={{ flex: 1 }} value={v} onChange={(e) => setV(e.target.value)} maxLength={40} disabled={over}
          aria-label="Tu respuesta" placeholder={IS_FAMILION ? 'Escribe aquí' : 'Escribid aquí'} autoComplete="off" />
        <button className="btn" disabled={over || !v.trim()}>Enviar</button>
      </form>
       {mine.length > 0 && <p className="muted" style={{ margin: 0 }}>{IS_FAMILION ? 'Has probado' : 'Habéis probado'}: {mine.map((m) => m.text).join(', ')}</p>}
      <p className="muted" style={{ margin: 0, fontSize: '0.85em' }}>{T.tryAgain}</p>
    </>
  );
}

/* ---------- R5 ---------- */
function Q5({ ctx }: { ctx: Ctx }) {
  const { g, item, status, token } = ctx;
  const [v, setV] = useState('');
  const [opts, setOpts] = useState<{ id: number; text: string }[]>([]);
  const over = useTimeUp(g.timer_ends_at);
  useEffect(() => { setV(status?.answer?.text ?? ''); }, [g.item]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g.phase === 'play' && g.step === 1) phone.voteOptions(token).then(setOpts).catch(() => setOpts([]));
  }, [g.phase, g.step, g.item, token]);
  if (g.phase === 'reveal') {
    const pts = myPoints(ctx, `r5:${g.item}`);
    return <Center big={pts > 0 ? '😂' : '👀'} text={pts > 0 ? `+${pts} puntos` : T.watchTvBang} sub="Resultados de la votación" />;
  }
  if (g.step === 1) {
    return (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">{SHOW_EN ? '¡A votar! · Vote!' : '¡A votar!'}</span><Clock endsAt={g.timer_ends_at} /></div>
        <h2>{item?.prompt?.es}</h2>
        <div className="pick-list">
          {opts.length === 0 && <p className="muted">{T.noOtherAnswers}</p>}
          {opts.map((o) => (
            <button key={o.id} className={'pick' + (status?.vote === o.id ? ' on' : '')} disabled={over}
              onClick={async () => { const r = await phone.vote(token, o.id); ctx.toast(r.ok ? 'Voto guardado ✓' : reasonText(r.reason)); ctx.refresh(); }}>
              “{o.text}”
            </button>
          ))}
        </div>
      </>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { text: v }, `Guardado ✓ ${T.canChange}`); }} style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Frase {g.item + 1}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{item?.prompt?.es}</h2>
      {SHOW_EN && item?.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
      <textarea className="field" rows={3} maxLength={90} value={v} onChange={(e) => setV(e.target.value)} disabled={over}
        aria-label={IS_FAMILION ? 'Tu respuesta' : 'Vuestra respuesta'} placeholder="La respuesta más graciosa…" />
      <button className="btn" disabled={over || !v.trim()}>{status?.answer?.text ? 'Cambiar respuesta' : 'Enviar'}</button>
    </form>
  );
}

/* ---------- R6: carrera de caballos ---------- */
function Q6({ ctx }: { ctx: Ctx }) {
  const { g, status, live, me } = ctx;
  const [picks, setPicks] = useState<{ pair_id: string; horse: number; bet: boolean }[]>([]);
  const mine: number | undefined = status?.answer?.horse;
  const myBet: number | undefined = status?.answer?.bet;
  const score = Math.max(0, status?.score ?? 0);
  const min = Math.min(RACE_MIN_BET, score);
  const [bet, setBet] = useState(min);
  const over = useTimeUp(g.timer_ends_at);
  useEffect(() => { phone.racePicks().then(setPicks).catch(() => {}); }, [g.step, live.answersVersion]);
  useEffect(() => { setBet((b) => Math.max(min, Math.min(b, score))); }, [min, score]);

  if (g.phase === 'reveal' || g.step === 2) {
    const h = mine !== undefined ? HORSES[mine] : undefined;
    const pts = myPoints(ctx, 'r6');
    if (g.phase === 'reveal') {
      const place = mine !== undefined && g.race ? g.race.order.indexOf(mine) + 1 : 0;
      return <Center big={pts > 0 ? '🏆' : pts < 0 ? '😩' : '🐴'} text={h ? `${h.name} ha quedado ${place}.º` : T.watchTv} sub={pts ? `${pts > 0 ? '+' : ''}${pts} puntos` : T.noWinNoLoss} />;
    }
    return (
      <div className="wait">
        {h && <HorseFigure horse={h} width={220} number={h.n + 1} />}
        <h2 style={{ marginTop: '0.4em' }}>{T.watchTvBang}</h2>
        <p className="sub">{h ? T.ridingWith(h.name) : ''}{myBet !== undefined ? ` · apuesta ${myBet}` : ''}</p>
      </div>
    );
  }

  if (g.step === 0) {
    return (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">{T.pickHorse}</span><Clock endsAt={g.timer_ends_at} /></div>
        <div className="pick-list">
          {HORSES.map((h) => {
            const others = picks.filter((x) => x.horse === h.n && x.pair_id !== me.id);
            const taken = others.length >= RIDERS_PER_HORSE;
            const on = mine === h.n;
            const partner = others.length ? live.pairs.find((p) => p.id === others[0].pair_id) : undefined;
            return (
              <button key={h.n} className={'pick' + (on ? ' on' : '')} disabled={taken || over}
                style={{ display: 'flex', alignItems: 'center', gap: '0.7em', opacity: taken ? 0.4 : 1, borderColor: on ? h.silk : undefined }}
                onClick={() => send(ctx, { horse: h.n }, T.horseIsYours(h.name))}>
                <HorseFigure horse={h} width={84} number={h.n + 1} />
                <span style={{ flex: 1 }}>
                  <b>{h.name}</b>
                  <span className="muted" style={{ display: 'block', fontSize: '0.8em' }}>{taken ? T.takenByOther : on ? (partner ? `${T.yours} Con ${partner.team_name ?? partner.members}` : T.yours) : partner ? `Lo lleva ${partner.team_name ?? partner.members}: queda 1 sitio` : h.jockey}</span>
                </span>
              </button>
            );
          })}
        </div>
      </>
    );
  }

  const h = mine !== undefined ? HORSES[mine] : undefined;
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">{T.placeBet}</span><Clock endsAt={g.timer_ends_at} /></div>
      {h ? (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.8em' }}>
          <HorseFigure horse={h} width={110} number={h.n + 1} />
          <div><div className="muted" style={{ fontSize: '0.85em' }}>{T.yourHorse}</div><h2>{h.name}</h2></div>
        </div>
      ) : <p className="gold">{IS_FAMILION ? (noPresenter(g) ? 'Aún no tienes caballo: te tocará uno libre.' : 'Aún no tienes caballo: el presentador te dará uno libre.') : 'Aún no tenéis caballo: el presentador os dará uno libre.'}</p>}
      <div className="card">
        <p style={{ marginTop: 0 }}>{T.youHave(score)} Apuesta mínima: <b>{min}</b>{score < RACE_MIN_BET ? T.allYouHave : ''}.</p>
        <div className="display gold" style={{ fontSize: '2.6em', textAlign: 'center' }}>{bet}</div>
        {score > min && (
          <input type="range" min={min} max={score} step={10} value={bet} onChange={(e) => setBet(+e.target.value)} style={{ width: '100%' }} aria-label="Apuesta" disabled={over} />
        )}
        <p className="muted" style={{ marginBottom: 0, fontSize: '0.85em' }}>Si gana: +{bet * 3}. Si queda 2.º: +{bet}. 3.º: {T.thirdStays}. Del 4.º al 6.º: −{bet}.</p>
      </div>
      <button className="btn" disabled={over || !h} onClick={() => send(ctx, { bet }, `Apuesta de ${bet} guardada ✓`)}>
        {myBet !== undefined ? 'Cambiar apuesta' : 'Apostar'}
      </button>
      {myBet !== undefined && <p className="muted" style={{ margin: 0 }}>Apuesta guardada: {myBet}</p>}
    </>
  );
}

/* ---------- R7 ---------- */
function Q7({ ctx }: { ctx: Ctx }) {
  const { g, item, status } = ctx;
  const score = Math.max(0, status?.score ?? 0);
  const rescue = FINAL_RULES.rescuePoints > 0 && score < FINAL_RULES.rescueBelow;
  const minBet = rescue ? 0 : Math.min(FINAL_RULES.minBet, score);
  const maxBet = Math.min(FINAL_RULES.maxBet, score);
  const [bet, setBet] = useState(minBet);
  const [v, setV] = useState('');
  const over = useTimeUp(g.timer_ends_at);
  const sentBet: number | undefined = status?.answer?.bet;
  const isYear = item?.kind === 'final_year';
  useEffect(() => { setBet(minBet); setV(''); }, [g.item]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setBet((b) => Math.max(minBet, Math.min(b, maxBet))); }, [minBet, maxBet]);
  if (g.phase === 'reveal') {
    const pts = myPoints(ctx, `r7:${g.item}`);
    return <Center big={pts > 0 ? '🎉' : pts < 0 ? '😬' : '🥁'} text={pts > 0 ? `+${pts} puntos` : pts < 0 ? `−${-pts} puntos` : T.watchTvBang} sub={`Pregunta ${g.item + 1} de la final`} />;
  }
  if (g.step === 0) {
    return (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Final · pregunta {g.item + 1}</span><Clock endsAt={g.timer_ends_at} /></div>
        <div className="muted">Categoría</div>
        <h1>{item?.prompt?.category?.es}</h1>
        {SHOW_EN && item?.prompt?.category?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.category.en}</p>}
        {rescue ? (
          <div className="card">
            <p style={{ margin: 0 }}>Te quedan menos de {FINAL_RULES.rescueBelow} puntos, así que en esta pregunta <b>no apuestas</b>.</p>
            <p className="gold" style={{ margin: '0.5em 0 0' }}>Si aciertas, ganas {FINAL_RULES.rescuePoints} puntos. Si fallas, no pierdes nada.</p>
          </div>
        ) : (
        <div className="card">
          <p style={{ marginTop: 0 }}>{IS_FAMILION ? <>¿Cuánto apuestas? De {minBet} a <b>{maxBet}</b>.</> : <>¿Cuánto apostáis? De 0 a <b>{maxBet}</b>.</>}</p>
          <div className="display gold" style={{ fontSize: '2.6em', textAlign: 'center' }}>{bet}</div>
          <input type="range" min={minBet} max={maxBet} step={10} value={bet} onChange={(e) => setBet(+e.target.value)}
            style={{ width: '100%' }} aria-label="Apuesta" disabled={over || maxBet <= minBet} />
          <div className="rowx" style={{ marginTop: '0.6em' }}>
            <button className="btn ghost small" onClick={() => setBet(minBet)} disabled={over}>{minBet ? `Mínimo (${minBet})` : 'Nada'}</button>
            <button className="btn ghost small" onClick={() => setBet(maxBet)} disabled={over}>Todo ({maxBet})</button>
          </div>
        </div>
        )}
        {!rescue && <button className="btn" disabled={over} onClick={() => send(ctx, { bet }, `Apuesta de ${bet} guardada ✓`)}>
          {sentBet !== undefined ? 'Cambiar apuesta' : 'Apostar'}
        </button>}
        {!rescue && sentBet !== undefined && <p className="muted" style={{ margin: 0 }}>Apuesta guardada: {sentBet}</p>}
        {!rescue && IS_FAMILION && sentBet === undefined && <p className="muted" style={{ margin: 0 }}>Si no apuestas, juegas con la mínima ({minBet}).</p>}
      </>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { text: v }, 'Respuesta guardada ✓'); }} style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">{rescue ? `Sin apuesta: si aciertas, +${FINAL_RULES.rescuePoints}` : `Apuesta: ${sentBet ?? minBet}`}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{item?.prompt?.question?.es}</h2>
      {SHOW_EN && item?.prompt?.question?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.question.en}</p>}
      {isYear && <p className="gold" style={{ margin: 0 }}>{FINAL_RULES.yearBands ? 'Escribe el año. Exacto: todo; a 5 años o menos: la mitad.' : 'Escribid el año. Gana quien más se acerque.'}</p>}
      <input className="field" value={v} onChange={(e) => setV(e.target.value)} maxLength={isYear ? 4 : 60} disabled={over}
        inputMode={isYear ? 'numeric' : 'text'} aria-label="Respuesta" autoFocus placeholder={isYear ? 'Año' : 'Respuesta'} />
      <button className="btn" disabled={over || !v.trim()}>{status?.answer?.text ? 'Cambiar respuesta' : 'Enviar respuesta'}</button>
      {status?.answer?.text && <p className="muted" style={{ margin: 0 }}>Enviada: {status.answer.text}</p>}
    </form>
  );
}
