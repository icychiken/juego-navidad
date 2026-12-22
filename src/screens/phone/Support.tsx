import { useEffect, useState } from 'react';
import { rpc } from '../../lib/supabase';

/** Familion: optional Bizum card. The number lives in the database (settings), not in this public code; empty = hidden. */
export default function Support() {
  const [info, setInfo] = useState<{ bizum: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { rpc<{ bizum: string; name: string }>('support_info').then(setInfo).catch(() => {}); }, []);
  if (!info?.bizum) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(info.bizum.replace(/\s/g, '')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* sin portapapeles */ }
  };
  return (
    <div className="card" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '0.6em' }}>
      <h2 style={{ margin: 0, fontSize: '1.15em' }}>¿Te ha gustado? Ayuda a que crezca 💛 <span className="sub" style={{ display: 'block', fontSize: '0.7em' }}>Enjoyed it? Help it grow</span></h2>
      <p style={{ margin: 0 }}>Familion lo estoy haciendo yo solo. Con tu ayuda podré hacerlo más rápido y fluido y subirlo a la App Store y a Google Play. Cualquier cantidad ayuda, y no hace falta para seguir jugando.</p>
      <p className="sub" style={{ margin: 0 }}>I'm making Familion on my own. Your help lets me make it faster and smoother and bring it to the App Store and Google Play. Any amount helps, and you don't need to give to keep playing.</p>
      <p style={{ margin: 0, fontSize: '1.2em' }}>Bizum{info.name ? ` a ${info.name}` : ''}: <b style={{ letterSpacing: '0.04em' }}>{info.bizum}</b></p>
      <button type="button" className="btn ghost" style={{ color: 'var(--snow)' }} onClick={copy}>{copied ? 'Número copiado · Copied' : 'Copiar número · Copy'}</button>
    </div>
  );
}
