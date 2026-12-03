import { useEffect, useMemo, useState } from 'react';
import { HORSES } from '../../config/horses';
import { GALLOP_FRAMES, horseSVG } from '../../race2/horseArt';
import { Knit, Snow } from '../../components/common';

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Public preview of the race horses: the six galloping plus every frame of the cycle. */
export default function HorsePreview() {
  const frames = useMemo(() => HORSES.map((h) => Array.from({ length: GALLOP_FRAMES }, (_, f) => url(horseSVG(h, f, { number: h.n + 1 })))), []);
  const still = new URLSearchParams(location.hash.split('?')[1] ?? '').get('f');
  const [k, setK] = useState(still ? Number(still) : 0);
  useEffect(() => {
    if (still) return;
    const id = setInterval(() => setK((x) => x + 1), 1000 / 30);
    return () => clearInterval(id);
  }, [still]);
  if (new URLSearchParams(location.hash.split('?')[1] ?? '').has('fotogramas')) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', background: '#d9cdb8' }}>
        {frames[0].map((src, f) => <div key={f} style={{ position: 'relative' }}><img src={src} alt={`Fotograma ${f + 1}`} style={{ width: '100%' }} /><span style={{ position: 'absolute', left: 6, top: 4, color: '#000' }}>{f}</span></div>)}
      </div>
    );
  }
  return (
    <div className="tv">
      <Snow />
      <Knit />
      <main className="tv-stage" style={{ display: 'flex', flexDirection: 'column', gap: '2vh' }}>
        <h2 className="tv-prompt" style={{ margin: 0 }}>Los caballos de la gran carrera</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1vh 2vw', flex: 1 }}>
          {HORSES.map((h, i) => (
            <div key={h.n} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <img src={frames[i][(k + i * 7) % GALLOP_FRAMES]} alt={`Caballo ${h.name}`} style={{ width: '100%', maxHeight: '26vh', objectFit: 'contain' }} />
              <span className="display" style={{ fontSize: '0.9em' }}>{h.name}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${GALLOP_FRAMES / 2}, 1fr)`, gap: 2, background: '#0006', borderRadius: 12, padding: 6 }}>
          {frames[0].map((src, f) => <img key={f} src={src} alt={`Fotograma ${f + 1}`} style={{ width: '100%' }} />)}
        </div>
      </main>
      <Knit />
    </div>
  );
}
