import { IS_FAMILION } from '../../config/edition';
import { roomLink } from '../../lib/room';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { host } from '../../lib/api';
import { buildGroups, mergeGroups, toBoard, type Group, type SurveyResp } from '../../logic/survey';
import type { Game, Item } from '../../logic/types';

/** Builds a board for every round 3 question that has none yet, from the survey answers. Returns how many it made. */
export async function autoBoards(pin: string): Promise<number> {
  const [r, it] = await Promise.all([host.survey(pin), host.items(pin, 3)]);
  let n = 0;
  for (const q of it ?? []) {
    if (q.solution?.board?.length) continue;
    const board = toBoard(buildGroups(r ?? [], q.idx, [], 6)).map((b) => ({ ...b, text: { ...b.text, es: b.text.es.charAt(0).toUpperCase() + b.text.es.slice(1) } }));
    if (board.length) { await host.setBoard(pin, q.idx, board); n++; }
  }
  return n;
}

/** Panel tab: share the survey link, watch answers arrive and turn them into the round 3 boards. */
export function SurveyTab({ pin, g }: { pin: string; g: Game }) {
  const [resp, setResp] = useState<SurveyResp[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [idx, setIdx] = useState(0);
  const [groups, setGroups] = useState<Group[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');
  const link = IS_FAMILION ? roomLink('encuesta') : `${location.origin}${location.pathname}#/encuesta`;

  const load = useCallback(async () => {
    const [r, it] = await Promise.all([host.survey(pin), host.items(pin, 3)]);
    setResp(r ?? []); setItems(it ?? []);
    return { r: r ?? [], it: it ?? [] };
  }, [pin]);

  const regroup = useCallback((r: SurveyResp[], it: Item[], i: number) => {
    const item = it.find((x) => x.idx === i);
    setGroups(buildGroups(r, i, item?.solution?.board ?? []));
    setSel([]); setDirty(false);
  }, []);

  useEffect(() => { load().then(({ r, it }) => regroup(r, it, idx)); }, [load, regroup, idx]);
  // New answers keep arriving: refresh the list, but never throw away edits in progress.
  useEffect(() => {
    const t = setInterval(() => { load().then(({ r, it }) => { if (!dirty) regroup(r, it, idx); }); }, 20000);
    return () => clearInterval(t);
  }, [load, regroup, idx, dirty]);

  const people = useMemo(() => [...new Map(resp.map((r) => [r.respondent, r.name])).values()], [resp]);
  const item = items.find((x) => x.idx === idx);
  const edit = (key: string, patch: Partial<Group>) => { setDirty(true); setGroups((gs) => gs.map((x) => (x.key === key ? { ...x, ...patch } : x))); };
  const flash = (s: string) => { setMsg(s); setTimeout(() => setMsg(''), 2500); };

  const save = async () => {
    const board = toBoard(groups);
    if (!board.length) { flash('Marca al menos una respuesta para el tablero.'); return; }
    await host.setBoard(pin, idx, board);
    const { r, it } = await load();
    regroup(r, it, idx);
    flash('Tablero guardado');
  };

  const autoAll = async () => {
    const n = await autoBoards(pin);
    const fresh = await load();
    regroup(fresh.r, fresh.it, idx);
    flash(n ? `${n} tableros creados` : 'No hay tableros nuevos que crear');
  };

  const share = `¡Hola! Para el juego de Navidad necesitamos que contestes esta encuesta cortita (2 minutos). Es secreta, no le cuentes a nadie lo que pones 🤫🎄 ${link}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1em' }}>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.7em' }}>
        <h2 className="display" style={{ margin: 0 }}>Encuesta de la ronda 3</h2>
        <p className="muted" style={{ margin: 0 }}>Manda este enlace a toda la familia. Cada uno contesta desde su móvil y puede cambiar sus respuestas mientras esté abierta.</p>
        <code style={{ wordBreak: 'break-all' }}>{link}</code>
        <div className="rowx">
          <button className="btn" onClick={() => navigator.clipboard.writeText(share).then(() => flash('Mensaje copiado'))}>Copiar mensaje para WhatsApp</button>
          <a className="btn ghost" style={{ color: 'var(--snow)', textDecoration: 'none' }} href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
          <button className="btn ghost" onClick={() => host.setSurveyOpen(pin, !g.survey_open)}>{g.survey_open ? 'Cerrar encuesta' : 'Volver a abrir'}</button>
          <button className="btn ghost small" onClick={async () => {
            if (!confirm('¿Vaciar todas las respuestas? Úsalo solo si has cambiado las preguntas o para quitar pruebas. Los tableros guardados no se tocan.')) return;
            await host.clearSurvey(pin);
            const { r, it } = await load(); regroup(r, it, idx); flash('Respuestas vaciadas');
          }}>Vaciar respuestas</button>
          <button className="btn red" onClick={autoAll}>Crear tableros automáticamente</button>
          {msg && <span className="gold">{msg}</span>}
        </div>
        <div>
          <b>{people.length}</b> {people.length === 1 ? 'persona ha' : 'personas han'} contestado{g.survey_open ? '' : ' · encuesta cerrada'}
          {people.length > 0 && <div className="muted" style={{ fontSize: '0.9em' }}>{people.join(', ')}</div>}
        </div>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.7em' }}>
        <div className="rowx">
          {items.map((it) => (
            <button key={it.idx} className={'chip' + (it.idx === idx ? ' on' : '')} onClick={() => setIdx(it.idx)}>Pregunta {it.idx + 1}</button>
          ))}
        </div>
        {item && <h3 style={{ margin: 0 }}>{item.prompt?.es}</h3>}
        <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
          Las respuestas iguales ya salen juntas. Para juntar las que dicen lo mismo con otras palabras (“siesta” y “dormir”), márcalas y pulsa <b>Unir</b>.
          Luego marca “En el tablero” en las 4–6 que saldrán en el juego, escribe cómo se verán{IS_FAMILION ? '' : ' (y en inglés para Nana)'} y pulsa <b>Guardar tablero</b>.
        </p>
        <table className="tbl">
          <thead><tr><th></th><th>Personas</th><th>Cómo sale en la tele</th><th>Respuestas</th><th>En el tablero</th></tr></thead>
          <tbody>
            {groups.map((x) => (
              <tr key={x.key}>
                <td><input type="checkbox" aria-label={`Seleccionar ${x.label}`} checked={sel.includes(x.key)}
                  onChange={(e) => setSel((s) => (e.target.checked ? [...s, x.key] : s.filter((k) => k !== x.key)))} /></td>
                <td><b>{x.respondents.length}</b></td>
                <td style={{ minWidth: '12em' }}>
                  <input className="field" style={{ padding: '0.4em 0.6em', fontSize: '0.95em' }} value={x.label} aria-label="Texto en castellano" onChange={(e) => edit(x.key, { label: e.target.value })} />
                  <input className="field" style={{ padding: '0.35em 0.6em', fontSize: '0.85em', marginTop: '0.3em' }} value={x.en ?? ''} placeholder="English" aria-label="Texto en inglés" onChange={(e) => edit(x.key, { en: e.target.value })} />
                </td>
                <td className="muted" style={{ fontSize: '0.85em' }}>{x.texts.join(' · ') || '—'}</td>
                <td><input type="checkbox" aria-label={`Poner ${x.label} en el tablero`} checked={x.onBoard} onChange={(e) => edit(x.key, { onBoard: e.target.checked })} /></td>
              </tr>
            ))}
            {groups.length === 0 && <tr><td colSpan={5} className="muted">Todavía no hay respuestas a esta pregunta.</td></tr>}
          </tbody>
        </table>
        <div className="rowx">
          <button className="btn ghost" disabled={sel.length < 2} onClick={() => { setDirty(true); setGroups((gs) => mergeGroups(gs, sel)); setSel([]); }}>Unir seleccionadas</button>
          <button className="btn" onClick={save}>Guardar tablero</button>
          <button className="btn ghost small" onClick={() => load().then(({ r, it }) => regroup(r, it, idx))}>Recargar respuestas</button>
          {dirty && <span className="muted">Cambios sin guardar</span>}
        </div>
        {item?.solution?.board?.length > 0 && (
          <div className="muted" style={{ fontSize: '0.9em' }}>
            Tablero guardado ahora: {item!.solution.board.map((b: any) => `${b.text.es} (${b.count})`).join(' · ')}
          </div>
        )}
      </section>
    </div>
  );
}
