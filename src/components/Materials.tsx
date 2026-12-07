import { useEffect, useState } from 'react';
import { host } from '../lib/api';
import { materialsOf } from '../logic/flow';
import { BRAND, IS_FAMILION } from '../config/edition';
import type { Item } from '../logic/types';

/** Round 2 challenges' materials, loaded with the host key. */
export function useMaterials(pin: string) {
  const [list, setList] = useState<{ reto: string; materials: string }[]>([]);
  useEffect(() => {
    if (!pin) return;
    host.items(pin, 2).then((x) => setList(materialsOf((x ?? []) as Item[]))).catch(() => {});
  }, [pin]);
  return list;
}

export function shareText(list: { reto: string; materials: string }[]) {
  return `🎄 ${BRAND}: para los retos de 1 minuto tened preparado:\n` + list.map((m) => `• ${m.materials} (${m.reto})`).join('\n') +
    (IS_FAMILION ? '\nTodo es de casa, no hay que comprar nada.' : '');
}

/** Host checklist: tick what is ready; share it on WhatsApp before the party. */
export function MaterialsChecklist({ pin }: { pin: string }) {
  const list = useMaterials(pin);
  const key = 'materiales-ok';
  const [ok, setOk] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { return []; } });
  const toggle = (r: string) => {
    const n = ok.includes(r) ? ok.filter((x) => x !== r) : [...ok, r];
    setOk(n);
    try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* private mode */ }
  };
  if (!list.length) return null;
  const done = list.every((m) => ok.includes(m.reto));
  return (
    <div style={{ marginTop: '1.2em' }}>
      <h2 className="display" style={{ margin: '0 0 0.3em' }}>{done ? 'Material listo ✓' : 'Prepara esto antes de empezar'}</h2>
      <p className="muted" style={{ margin: '0 0 0.6em', fontSize: '0.9em' }}>Para los retos de 1 minuto (ronda 2). Si os falta algo, el reto se puede saltar en ese momento.</p>
      {list.map((m) => (
        <label key={m.reto} style={{ display: 'flex', gap: '0.6em', alignItems: 'flex-start', marginBottom: '0.4em' }}>
          <input type="checkbox" checked={ok.includes(m.reto)} onChange={() => toggle(m.reto)} style={{ marginTop: '0.3em' }} />
          <span><b>{m.reto}:</b> {m.materials}</span>
        </label>
      ))}
      <a className="btn ghost small" style={{ color: 'var(--snow)', marginTop: '0.4em' }} target="_blank" rel="noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(shareText(list))}`}>Enviar la lista por WhatsApp</a>
    </div>
  );
}

/** TV lobby (Familion): what to have at hand, in big type. */
export function MaterialsTv({ pin }: { pin: string }) {
  const list = useMaterials(pin);
  if (!list.length) return null;
  return (
    <div style={{ marginTop: '2vh', fontSize: '0.75em', textAlign: 'left' }}>
      <p style={{ margin: 0 }} className="gold">Tened a mano para los retos:</p>
      {list.map((m) => <p key={m.reto} style={{ margin: '0.3vh 0' }}>• {m.materials}</p>)}
    </div>
  );
}
