import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { phone, reasonText } from '../../lib/api';
import { useCountdown } from '../../lib/clock';
import { paint, useDrawChannel, type Stroke } from '../../lib/draw';
import { SHAPES } from '../../components/common';
import { Center, type Ctx } from './Phone';

export function PhoneRound({ ctx }: { ctx: Ctx }) {
  const { g } = ctx;
  switch (g.round) {
    case 1: return <Q1 ctx={ctx} />;
    case 2: return <Center big="👀" text="¡Mirad la tele!" sub={ctx.item?.prompt?.es ?? 'Watch the TV'} />;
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
  if (g.phase === 'reveal') {
    const correct = item?.solution?.index;
    if (chosen === undefined) return <Center big="⌛" text="No contestasteis a tiempo" sub={`Era la ${SHAPES[correct] ?? ''}`} />;
    return chosen === correct
      ? <Center big="🎉" text={`¡Correcto! +${myPoints(ctx, `r1:${g.item}`)}`} sub="Correct!" />
      : <Center big="😅" text={`Era la ${SHAPES[correct] ?? '?'}`} sub="Not this time" />;
  }
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">Pregunta {g.item + 1}{item?.meta?.little ? ' · 🧒 contesta el peque' : ''}</span>
        <Clock endsAt={g.timer_ends_at} />
      </div>
      <h2>{item?.prompt?.es}</h2>
      {item?.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
      {chosen !== undefined ? (
        <Center big={SHAPES[chosen]} text="Respuesta enviada" sub="Mirad la tele · Watch the TV" />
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

/* ---------- R3 ---------- */
function Q3({ ctx }: { ctx: Ctx }) {
  const { g, item, status } = ctx;
  const sent: string[] = status?.answer?.answers ?? [];
  const [vals, setVals] = useState<string[]>(['', '', '']);
  const over = useTimeUp(g.timer_ends_at);
  useEffect(() => { setVals([sent[0] ?? '', sent[1] ?? '', sent[2] ?? '']); }, [g.item, status?.answer]); // eslint-disable-line react-hooks/exhaustive-deps
  if (g.phase === 'reveal') return <Center big="👀" text="¡Mirad la tele!" sub="Se destapan las respuestas" />;
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { answers: vals }, 'Guardado ✓ Podéis cambiarlo hasta el final'); }}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Encuesta {g.item + 1}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{item?.prompt?.es}</h2>
      {item?.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
      {vals.map((v, i) => (
        <input key={i} className="field" value={v} maxLength={60} disabled={over} aria-label={`Respuesta ${i + 1}`}
          placeholder={`Respuesta ${i + 1}`} onChange={(e) => setVals((a) => a.map((x, j) => (j === i ? e.target.value : x)))} />
      ))}
      <button className="btn" disabled={over || !vals.some((v) => v.trim())}>{sent.length ? 'Actualizar respuestas' : 'Enviar respuestas'}</button>
      {sent.length > 0 && <p className="muted" style={{ margin: 0 }}>Enviadas: {sent.join(' · ')}</p>}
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
    return <Center big={pts > 0 ? '🎉' : '🎨'} text={w ? `Era: ${w.ca ?? w.es}` : 'Mirad la tele'} sub={pts > 0 ? `+${pts} puntos` : w ? [w.es, w.en].filter(Boolean).join(' · ') : ''} />;
  }
  if (drawing) return <Drawer ctx={ctx} word={word} />;
  return <Guesser ctx={ctx} />;
}

const INKS = ['#102a20', '#c8323b', '#1f7a4d', '#2a62c9', '#e0a21b'];

function Drawer({ ctx, word }: { ctx: Ctx; word: { ca?: string; es: string; en?: string } | null }) {
  const { g } = ctx;
  const { strokes, send: sendStroke, clear } = useDrawChannel(`${g.item}`, 'drawer');
  const cv = useRef<HTMLCanvasElement>(null);
  const cur = useRef<Stroke | null>(null);
  const last = useRef(0);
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
    sendStroke({ ...cur.current });
  };
  const move = (e: React.PointerEvent) => {
    if (!cur.current) return;
    cur.current.pts.push(pos(e));
    const now = performance.now();
    if (now - last.current > 45) { last.current = now; sendStroke({ ...cur.current, pts: [...cur.current.pts] }); }
    else paint(cv.current!, [...strokes.filter((s) => s.id !== cur.current!.id), cur.current]);
  };
  const up = () => { if (cur.current) sendStroke({ ...cur.current, pts: [...cur.current.pts] }); cur.current = null; };
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">Dibuixeu! · ¡Dibujad!</span><Clock endsAt={g.timer_ends_at} />
      </div>
      <div className="card" style={{ textAlign: 'center' }}>
        <div className="muted" style={{ fontSize: '0.85em' }}>Paraula secreta · Palabra secreta</div>
        <div className="display gold" style={{ fontSize: '2em' }}>{word?.ca ?? word?.es ?? '…'}</div>
        {word && <div className="sub">{[word.es, word.en].filter(Boolean).join(' · ')}</div>}
        <div className="muted" style={{ fontSize: '0.8em', marginTop: '0.4em' }}>Sin letras ni números · No letters or numbers</div>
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
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Què és? · ¿Qué es?</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>Mirad el dibujo en la tele y escribid qué es</h2>
      <p className="gold" style={{ margin: 0 }}>En català: +25 punts!</p>
      <form className="rowx" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { send(ctx, { text: v.trim() }, 'Enviado'); setV(''); } }}>
        <input className="field" style={{ flex: 1 }} value={v} onChange={(e) => setV(e.target.value)} maxLength={40} disabled={over}
          aria-label="Vuestra respuesta" placeholder="Escribid aquí" autoComplete="off" />
        <button className="btn" disabled={over || !v.trim()}>Enviar</button>
      </form>
      {mine.length > 0 && <p className="muted" style={{ margin: 0 }}>Habéis probado: {mine.map((m) => m.text).join(', ')}</p>}
      <p className="muted" style={{ margin: 0, fontSize: '0.85em' }}>Podéis probar varias veces. You can try several times.</p>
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
    return <Center big={pts > 0 ? '😂' : '👀'} text={pts > 0 ? `+${pts} puntos` : '¡Mirad la tele!'} sub="Resultados de la votación" />;
  }
  if (g.step === 1) {
    return (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">¡A votar! · Vote!</span><Clock endsAt={g.timer_ends_at} /></div>
        <h2>{item?.prompt?.es}</h2>
        <div className="pick-list">
          {opts.length === 0 && <p className="muted">No hay respuestas de otras parejas.</p>}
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
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { text: v }, 'Guardado ✓ Podéis cambiarla'); }} style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Frase {g.item + 1}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{item?.prompt?.es}</h2>
      {item?.prompt?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.en}</p>}
      <textarea className="field" rows={3} maxLength={90} value={v} onChange={(e) => setV(e.target.value)} disabled={over}
        aria-label="Vuestra respuesta" placeholder="La respuesta más graciosa…" />
      <button className="btn" disabled={over || !v.trim()}>{status?.answer?.text ? 'Cambiar respuesta' : 'Enviar'}</button>
    </form>
  );
}

/* ---------- R6: búsqueda con QR ---------- */
interface QrQ { ok: boolean; idx: number; prompt: any; options: any[] | null; solved: boolean; reason?: string }

function Q6({ ctx }: { ctx: Ctx }) {
  const { g, token } = ctx;
  const [prog, setProg] = useState<{ solved: number; total: number; done: boolean; next_hint: any } | null>(null);
  const [scan, setScan] = useState(false);
  const [code, setCode] = useState(() => new URLSearchParams(location.hash.split('?')[1] ?? '').get('qr') ?? '');
  const [q, setQ] = useState<(QrQ & { code: string }) | null>(null);
  const [ans, setAns] = useState('');
  const load = () => phone.qrNext(token).then(setProg).catch(() => {});
  useEffect(() => { load(); }, [token, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (c: string) => {
    setScan(false);
    const clean = c.includes('qr=') ? c.split('qr=')[1].split('&')[0] : c;
    const r = (await phone.scan(token, clean)) as QrQ;
    if (!r.ok) { ctx.toast(reasonText(r.reason)); return; }
    if (r.solved) { ctx.toast('Este QR ya lo resolvisteis'); return; }
    setQ({ ...r, code: clean }); setAns('');
  };
  useEffect(() => { if (code && g.phase === 'play') { open(code); setCode(''); history.replaceState(null, '', '#/jugar'); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = async (a: string) => {
    if (!q) return;
    const r = await phone.answerQr(token, q.code, a);
    if (r.correct) { ctx.toast('¡Correcto! 🎁'); navigator.vibrate?.([50, 30, 50]); setQ(null); setProg(r as any); }
    else ctx.toast(r.ok ? 'No es correcto, probad otra vez' : reasonText(r.reason));
  };

  if (g.phase !== 'play') return <Center big="🏁" text="¡Búsqueda terminada!" sub="Mirad la tele" />;
  if (prog?.done) return <Center big="🏆" text="¡Habéis encontrado todos los QR!" sub="Volved al salón" />;
  if (scan) return <Scanner onCode={open} onClose={() => setScan(false)} />;
  if (q) {
    return (
      <>
        <div className="muted">QR encontrado</div>
        <h2>{q.prompt?.es}</h2>
        {q.prompt?.en && <p className="sub" style={{ margin: 0 }}>{q.prompt.en}</p>}
        {q.options?.length ? (
          <div className="pick-list">{q.options.map((o: any, i: number) => <button key={i} className="pick" onClick={() => answer(o.es)}>{o.es}</button>)}</div>
        ) : (
          <form className="rowx" onSubmit={(e) => { e.preventDefault(); answer(ans); }}>
            <input className="field" style={{ flex: 1 }} value={ans} onChange={(e) => setAns(e.target.value)} aria-label="Respuesta" autoFocus />
            <button className="btn" disabled={!ans.trim()}>Comprobar</button>
          </form>
        )}
        <button className="btn ghost" onClick={() => setQ(null)}>Volver</button>
      </>
    );
  }
  const hint = prog?.next_hint;
  return (
    <>
      <div className="rowx" style={{ justifyContent: 'space-between' }}>
        <span className="muted">{prog ? `${prog.solved} de ${prog.total} QR` : ''}</span><Clock endsAt={g.timer_ends_at} />
      </div>
      <div className="card">
        <div className="muted" style={{ fontSize: '0.85em' }}>Siguiente pista · Next clue</div>
        <h2 style={{ marginTop: '0.3em' }}>{hint?.es ?? '…'}</h2>
        {hint?.en && <p className="sub" style={{ margin: 0 }}>{hint.en}</p>}
      </div>
      <button className="btn" style={{ fontSize: '1.2em' }} onClick={() => setScan(true)}>📷 Escanear QR</button>
      <ManualCode onCode={open} />
    </>
  );
}

function ManualCode({ onCode }: { onCode: (c: string) => void }) {
  const [v, setV] = useState('');
  return (
    <form className="rowx" onSubmit={(e) => { e.preventDefault(); onCode(v); setV(''); }}>
      <input className="field" style={{ flex: 1, textTransform: 'uppercase' }} value={v} onChange={(e) => setV(e.target.value)}
        placeholder="O escribid el código del QR" aria-label="Código del QR" maxLength={8} />
      <button className="btn ghost" disabled={!v.trim()}>Abrir</button>
    </form>
  );
}

function Scanner({ onCode, onClose }: { onCode: (c: string) => void; onClose: () => void }) {
  const vid = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stream: MediaStream | null = null; let stop = false;
    const cv = document.createElement('canvas'); const c = cv.getContext('2d', { willReadFrequently: true })!;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const v = vid.current!; v.srcObject = stream; await v.play();
        const tick = () => {
          if (stop) return;
          if (v.readyState >= 2) {
            cv.width = v.videoWidth; cv.height = v.videoHeight; c.drawImage(v, 0, 0);
            const r = jsQR(c.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
            if (r?.data) { navigator.vibrate?.(60); onCode(r.data); return; }
          }
          setTimeout(tick, 200);
        };
        tick();
      } catch { setErr('No se puede abrir la cámara. Dad permiso a la cámara o escribid el código del QR.'); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [onCode]);
  return (
    <>
      <h2>Apuntad al código QR</h2>
      {err ? <p className="gold">{err}</p> : <div className="video-box"><video ref={vid} playsInline muted /><div className="aim" /></div>}
      <ManualCode onCode={onCode} />
      <button className="btn ghost" onClick={onClose}>Cancelar</button>
    </>
  );
}

/* ---------- R7 ---------- */
function Q7({ ctx }: { ctx: Ctx }) {
  const { g, item, status } = ctx;
  const score = Math.max(0, status?.score ?? 0);
  const maxBet = Math.floor(score / 2);
  const [bet, setBet] = useState(0);
  const [v, setV] = useState('');
  const over = useTimeUp(g.timer_ends_at);
  const sentBet: number | undefined = status?.answer?.bet;
  if (g.phase === 'reveal') return <Center big="🥁" text="¡Mirad la tele!" sub="Se revelan las respuestas" />;
  if (g.step === 0) {
    return (
      <>
        <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">La gran final</span><Clock endsAt={g.timer_ends_at} /></div>
        <div className="muted">Categoría</div>
        <h1>{item?.prompt?.category?.es}</h1>
        {item?.prompt?.category?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.category.en}</p>}
        <div className="card">
          <p style={{ marginTop: 0 }}>¿Cuánto apostáis? Máximo la mitad de vuestros puntos: <b>{maxBet}</b>.</p>
          <div className="display gold" style={{ fontSize: '2.6em', textAlign: 'center' }}>{bet}</div>
          <input type="range" min={0} max={maxBet} step={10} value={bet} onChange={(e) => setBet(+e.target.value)}
            style={{ width: '100%' }} aria-label="Apuesta" disabled={over} />
          <div className="rowx" style={{ marginTop: '0.6em' }}>
            <button className="btn ghost small" onClick={() => setBet(0)} disabled={over}>Nada</button>
            <button className="btn ghost small" onClick={() => setBet(maxBet)} disabled={over}>Todo lo posible</button>
          </div>
        </div>
        <button className="btn" disabled={over} onClick={() => send(ctx, { bet }, `Apuesta de ${bet} guardada ✓`)}>
          {sentBet !== undefined ? 'Cambiar apuesta' : 'Apostar'}
        </button>
        {sentBet !== undefined && <p className="muted" style={{ margin: 0 }}>Apuesta guardada: {sentBet}</p>}
      </>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(ctx, { text: v }, 'Respuesta guardada ✓'); }} style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      <div className="rowx" style={{ justifyContent: 'space-between' }}><span className="muted">Apuesta: {sentBet ?? 0}</span><Clock endsAt={g.timer_ends_at} /></div>
      <h2>{item?.prompt?.question?.es}</h2>
      {item?.prompt?.question?.en && <p className="sub" style={{ margin: 0 }}>{item.prompt.question.en}</p>}
      <input className="field" value={v} onChange={(e) => setV(e.target.value)} maxLength={60} disabled={over} aria-label="Respuesta final" autoFocus />
      <button className="btn" disabled={over || !v.trim()}>{status?.answer?.text ? 'Cambiar respuesta' : 'Enviar respuesta'}</button>
      {status?.answer?.text && <p className="muted" style={{ margin: 0 }}>Enviada: {status.answer.text}</p>}
    </form>
  );
}
