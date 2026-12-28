import { boost } from '../../lib/mode';
import { useEffect, useState } from 'react';
import { host } from '../../lib/api';
import type { Live } from '../../lib/live';
import type { RoundData } from '../../lib/hostData';
import type { FlowCtx } from '../../logic/flow';
import type { Game, Pair } from '../../logic/types';
import { applyTurron, humHits, scoreR2, type HumSolution } from '../../logic/scoring';
import { FINAL_RULES } from '../../config/rounds';
import { IS_FAMILION } from '../../config/edition';
import { RACE_MIN_BET } from '../../config/horses';
import { finalRows, pointsWithout, r3Matched, r4Guesses, raceEntries } from '../../logic/derive';
import { HORSES } from '../../config/horses';
import { PairTag, SHAPES } from '../../components/common';

interface P { g: Game; live: Live; data: RoundData; pin: string; ctx: FlowCtx }

const pts = (live: Live, tag: string, id: string) => live.scores.filter((s) => s.tag === tag && s.pair_id === id).reduce((a, s) => a + s.points, 0);

export function RoundHelper(props: P) {
  const { g, data } = props;
  const item = data.items.find((i) => i.idx === g.item);
  if (!data.loaded) return <p>Cargando…</p>;
  if (data.items.length === 0 && g.round !== 6) return <p className="gold">Esta ronda no tiene preguntas cargadas todavía. Se saltará al pulsar siguiente.</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8em' }}>
      {g.phase !== 'intro' && g.phase !== 'scores' && item && g.round !== 6 && (
        <div>
          <div className="muted" style={{ fontSize: '0.85em' }}>Pregunta en pantalla</div>
          <b>{item.prompt?.es ?? item.prompt?.question?.es ?? item.prompt?.category?.es}</b>
          <Solution g={g} item={item} />
        </div>
      )}
      {g.phase === 'intro' && <p className="muted">Explica las reglas y recuerda {boost().el}. Pulsa “Empezar” cuando estéis listos.</p>}
      {g.phase === 'scores' && <p className="muted">Comenta el marcador. Siguiente: la próxima ronda.</p>}
      {g.round === 1 && g.phase !== 'intro' && <H1 {...props} />}
      {g.round === 2 && (g.phase === 'play' || g.phase === 'reveal') && (item?.kind === 'hum' ? <HHum {...props} /> : <H2 {...props} />)}
      {g.round === 3 && (g.phase === 'play' || g.phase === 'reveal') && <H3 {...props} />}
      {g.round === 4 && (g.phase === 'play' || g.phase === 'reveal') && <H4 {...props} />}
      {g.round === 5 && (g.phase === 'play' || g.phase === 'reveal') && <H5 {...props} />}
      {g.round === 6 && g.phase !== 'intro' && <H6 {...props} />}
      {g.round === 7 && g.phase !== 'intro' && <H7 {...props} />}
    </div>
  );
}

function Solution({ g, item }: { g: Game; item: any }) {
  const s = item.solution;
  if (!s) return null;
  let text = '';
  if (g.round === 1) text = `${SHAPES[s.index]} ${item.options?.[s.index]?.es ?? ''}`;
  if (g.round === 4) text = [s.word?.ca, s.word?.es].filter(Boolean).join(' / ') + (item.meta?.pista?.es ? ` · pista: ${item.meta.pista.es}` : '');
  if (g.round === 2 && s.song) text = `${s.song.title} · ${s.song.artist} · ${s.song.year}`;
  if (g.round === 7) text = s.display?.es ?? s.accept?.[0] ?? String(s.year ?? '');
  if (g.round === 3) text = (s.board ?? []).map((b: any) => `${b.text.es} (${b.count})`).join(' · ');
  return text ? <div className="gold" style={{ fontSize: '0.9em', marginTop: '0.3em' }}>Solución: {text}</div> : null;
}

const joinedPairs = (live: Live) => live.pairs.filter((p) => p.joined).sort((a, b) => a.slot - b.slot);

function H1({ g, live, data }: P) {
  const ans = data.answers.filter((a) => a.idx === g.item);
  const correct = data.items.find((i) => i.idx === g.item)?.solution?.index;
  return (
    <table className="tbl"><tbody>
      {joinedPairs(live).map((p) => {
        const a = ans.find((x) => x.pair_id === p.id);
        return (
          <tr key={p.id}>
            <td><PairTag pair={p} /></td>
            <td>{a ? SHAPES[a.payload.choice] : '—'}</td>
            <td>{g.phase === 'reveal' && a ? (a.payload.choice === correct ? ((v) => (v ? `✓ +${v}` : '✓'))(pts(live, `r1:${g.item}`, p.id)) : '✗') : ''}</td>
          </tr>
        );
      })}
    </tbody></table>
  );
}

/** R2: tap pairs in the order they finish, mark the rest that completed, save. */
function H2({ g, live, pin }: P) {
  const [order, setOrder] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setOrder([]); setDone([]); setSaved(false); }, [g.item]);
  const tag = `r2:${g.item}`;
  const tap = (id: string) => { setSaved(false); setOrder((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])); };
  const save = async () => {
    await host.setScores(pin, tag, applyTurron(scoreR2(order, done, g.item), live.pairs));
    setSaved(true);
  };
  return (
    <div>
      <p className="muted" style={{ marginTop: 0 }}>Toca los equipos en el orden en que terminan y marca “completó” a los que acaben más tarde. Si nadie termina, tócalos de mejor a peor según lo lejos que hayan llegado.</p>
      <table className="tbl"><tbody>
        {joinedPairs(live).map((p) => {
          const pos = order.indexOf(p.id);
          return (
            <tr key={p.id}>
              <td><button className="btn ghost small" onClick={() => tap(p.id)}>{pos >= 0 ? <span className="order-badge">{pos + 1}</span> : 'Llegó'}</button></td>
              <td><PairTag pair={p} /></td>
              <td><label><input type="checkbox" checked={done.includes(p.id)} onChange={(e) => { setSaved(false); setDone((d) => (e.target.checked ? [...d, p.id] : d.filter((x) => x !== p.id))); }} /> completó</label></td>
              <td className="gold">{pts(live, tag, p.id) || ''}</td>
            </tr>
          );
        })}
      </tbody></table>
      <div className="rowx" style={{ marginTop: '0.6em' }}>
        <button className="btn" onClick={save} disabled={!order.length && !done.length}>Dar puntos de este reto</button>
        {saved && <span className="gold">Guardado</span>}
      </div>
    </div>
  );
}

/** Humming: who hums, what each one wrote; the ticks come out solos and can be corrected. */
function HHum({ g, live, data, pin }: P) {
  const item = data.items.find((i) => i.idx === g.item);
  const sol = item?.solution as HumSolution | undefined;
  const hummer = live.pairs.find((p) => p.id === g.drawer_pair);
  const ans = data.answers.filter((a) => a.idx === g.item);
  return (
    <div>
      {hummer && <p style={{ marginTop: 0 }}>Tararea: <PairTag pair={hummer} /></p>}
      <p className="muted" style={{ marginTop: 0 }}>Los aciertos salen solos; corrígelos tocando las casillas. El año se puntúa solo.</p>
      <table className="tbl"><tbody>
        {joinedPairs(live).filter((p) => p.id !== g.drawer_pair).map((p) => {
          const a = ans.find((x) => x.pair_id === p.id);
          const h = a && sol ? humHits(sol, a.payload ?? {}) : null;
          return (
            <tr key={p.id}>
              <td><PairTag pair={p} /><div className="muted" style={{ fontSize: '0.85em' }}>{a ? [a.payload?.title, a.payload?.artist, a.payload?.year].map((x) => x || '—').join(' · ') : '—'}</div></td>
              <td>{a && h && <>
                <Toggle on={h.title} onClick={() => host.patchAnswer(pin, a.id, { title: !h.title })}>canción</Toggle>
                <Toggle on={h.artist} onClick={() => host.patchAnswer(pin, a.id, { artist: !h.artist })}>artista</Toggle>
                <span className="muted"> año {h.year === 1 ? '✓' : h.year ? '½' : '✗'}</span>
              </>}</td>
              <td className="gold">{pts(live, `r2:${g.item}`, p.id) || ''}</td>
            </tr>
          );
        })}
      </tbody></table>
    </div>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>{children}</button>;
}

function H3({ g, live, data, pin }: P) {
  const item = data.items.find((i) => i.idx === g.item);
  const board: { text: { es: string }; count: number }[] = item?.solution?.board ?? [];
  const ans = data.answers.filter((a) => a.idx === g.item);
  const matched = r3Matched(item, ans);
  return (
    <div>
      <p className="muted" style={{ marginTop: 0 }}>Las coincidencias salen solas; corrígelas tocando las casillas.</p>
      <table className="tbl"><tbody>
        {joinedPairs(live).map((p) => {
          const a = ans.find((x) => x.pair_id === p.id);
          const mine = matched[p.id] ?? [];
          return (
            <tr key={p.id}>
              <td><PairTag pair={p} /><div className="muted" style={{ fontSize: '0.85em' }}>{(a?.payload?.answers ?? []).join(' · ') || '—'}</div></td>
              <td>
                {a && board.map((b, i) => (
                  <Toggle key={i} on={mine.includes(i)} onClick={() => host.patchAnswer(pin, a.id, { slots: mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i] })}>
                    {b.text.es}
                  </Toggle>
                ))}
              </td>
              <td className="gold">{pts(live, `r3:${g.item}`, p.id) || ''}</td>
            </tr>
          );
        })}
      </tbody></table>
    </div>
  );
}

function H4({ g, live, data, pin }: P) {
  const item = data.items.find((i) => i.idx === g.item);
  const gs = r4Guesses(item, data.answers);
  const drawer = live.pairs.find((p) => p.id === g.drawer_pair);
  return (
    <div>
      {drawer && <p style={{ marginTop: 0 }}>Dibuja: <PairTag pair={drawer} /></p>}
      <table className="tbl"><tbody>
        {joinedPairs(live).filter((p) => p.id !== g.drawer_pair).map((p) => {
          const x = gs.find((y) => y.pair_id === p.id);
          return (
            <tr key={p.id}>
              <td><PairTag pair={p} /><div className="muted" style={{ fontSize: '0.85em' }}>{x?.texts.join(', ') || '—'}</div></td>
              <td>{x && <>
                <Toggle on={x.correct} onClick={() => host.patchAnswer(pin, x.answerId, { correct: !x.correct })}>acierto</Toggle>
                {!IS_FAMILION && <Toggle on={x.catalan} onClick={() => host.patchAnswer(pin, x.answerId, { catalan: !x.catalan })}>en català</Toggle>}
              </>}</td>
              <td className="gold">{pts(live, `r4:${g.item}`, p.id) || ''}</td>
            </tr>
          );
        })}
      </tbody></table>
    </div>
  );
}

function H5({ g, live, data }: P) {
  const ans = data.answers.filter((a) => a.idx === g.item);
  const votes = data.votes.filter((v) => v.idx === g.item);
  return (
    <table className="tbl"><tbody>
      {ans.map((a) => {
        const p = live.pairs.find((x) => x.id === a.pair_id) as Pair;
        return (
          <tr key={a.id}>
            <td>{p && <PairTag pair={p} />}</td>
            <td>“{a.payload?.text}”</td>
            <td>{votes.filter((v) => v.answer_id === a.id).length} votos</td>
            <td className="gold">{pts(live, `r5:${g.item}`, a.pair_id) || ''}</td>
          </tr>
        );
      })}
    </tbody></table>
  );
}

function H6({ g, live, data, pin }: P) {
  const entries = raceEntries(data.answers, live.scores, RACE_MIN_BET);
  const order = g.race?.order;
  const free = HORSES.filter((h) => !entries.some((e) => e.horse === h.n));
  return (
    <div>
      {g.phase === 'play' && g.step < 2 && (
        <p className="muted" style={{ marginTop: 0 }}>
          {g.step === 0
            ? `${IS_FAMILION ? 'Cada jugador elige' : 'Los equipos eligen'} caballo en el móvil. Al pulsar el botón grande, los que no hayan elegido reciben uno libre al azar.`
            : `${IS_FAMILION ? 'Cada jugador apuesta' : 'Los equipos apuestan'}. Quien no apueste juega con la apuesta mínima (${RACE_MIN_BET}, o todo lo que tenga si es menos).`}
        </p>
      )}
      <table className="tbl"><tbody>
        {joinedPairs(live).map((p) => {
          const e = entries.find((x) => x.pair_id === p.id);
          const h = e ? HORSES[e.horse] : undefined;
          const place = h && order ? order.indexOf(h.n) + 1 : null;
          return (
            <tr key={p.id}>
              <td><PairTag pair={p} /></td>
              <td>{h ? <>{h.n + 1}. {h.name}</> : <span className="muted">sin caballo</span>}</td>
              <td>{e ? <>apuesta {e.bet}{!e.betPlaced && <span className="muted"> (mínima)</span>}</> : ''}</td>
              <td>{place ? `${place}.º` : ''}</td>
              <td className="gold">{pts(live, 'r6', p.id) || ''}</td>
            </tr>
          );
        })}
      </tbody></table>
      {g.phase === 'play' && g.step === 0 && free.length > 0 && <p className="muted" style={{ fontSize: '0.9em' }}>Libres: {free.map((h) => h.name).join(', ')}</p>}
      {pin && null}
    </div>
  );
}

function H7({ g, live, data, pin }: P) {
  const item = data.items.find((i) => i.idx === g.item);
  const ids = joinedPairs(live).map((p) => p.id);
  const rows = finalRows(item, data.answers, ids, pointsWithout(live.scores, ids, `r7:${g.item}`), FINAL_RULES);
  const isYear = item?.kind === 'final_year';
  return (
    <table className="tbl"><tbody>
      {rows.map((r) => {
        const p = live.pairs.find((x) => x.id === r.pair_id)!;
        const a = data.answers.find((x) => x.pair_id === r.pair_id && x.idx === g.item);
        return (
          <tr key={r.pair_id}>
            <td><PairTag pair={p} /></td>
            <td>{r.rescue ? 'sin apuesta (+200 si acierta)' : `apuesta ${r.bet}`}</td>
            <td>“{r.text || '—'}”{isYear && r.distance !== null && <span className="muted"> · a {r.distance}</span>}</td>
            <td>{a && !isYear && <Toggle on={r.correct} onClick={() => host.patchAnswer(pin, a.id, { correct: !r.correct })}>acierto</Toggle>}</td>
            <td className="gold">{pts(live, `r7:${g.item}`, r.pair_id) || ''}</td>
          </tr>
        );
      })}
    </tbody></table>
  );
}
