import { lazy, Suspense, useEffect, useState } from 'react';
import { BRAND, IS_FAMILION, SLOGAN } from './config/edition';
import { Knit, Snow } from './components/common';

const Tv = lazy(() => import('./screens/tv/Tv'));
const Phone = lazy(() => import('./screens/phone/Phone'));
const Panel = lazy(() => import('./screens/panel/Panel'));
const Survey = lazy(() => import('./screens/survey/Survey'));
const Vote = lazy(() => import('./screens/vote/Vote'));
const RaceDemo = lazy(() => import('./screens/demo/RaceDemo'));
const Race3Demo = lazy(() => import('./screens/demo/Race3Demo'));
const HorsePreview = lazy(() => import('./screens/demo/HorsePreview'));
const HairBake = lazy(() => import('./screens/demo/HairBake'));
const TvDemo = lazy(() => import('./screens/demo/TvDemo'));
const Privacy = lazy(() => import('./screens/Privacy'));

const route = () => location.hash.replace(/^#\/?/, '').split('?')[0];

export default function App() {
  const [r, setR] = useState(route());
  useEffect(() => {
    const on = () => setR(route());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return (
    <Suspense fallback={null}>
      {r === 'tv' ? <Tv /> : r === 'jugar' ? <Phone /> : r === 'panel' ? <Panel /> : r === 'encuesta' ? <Survey /> : r === 'votar' ? <Vote /> : r === 'demo-carrera' ? <RaceDemo /> : r === 'demo-carrera-3d' ? <Race3Demo /> : r === 'demo-caballos' ? <HorsePreview /> : r === 'demo-tv' ? <TvDemo /> : r === 'privacidad' && IS_FAMILION ? <Privacy /> : r === 'hornear-pelo' && import.meta.env.DEV ? <HairBake /> : <Home />}
    </Suspense>
  );
}

function Home() {
  return (
    <>
      <Snow />
      <Knit />
      <div className="home">
        <h1 className="display" style={{ fontSize: 'clamp(2.4em, 9vw, 5em)', margin: 0 }}>{BRAND}</h1>
        {IS_FAMILION && <p style={{ margin: 0 }}>{SLOGAN}</p>}
        <p className="muted" style={{ margin: 0 }}>¿Qué pantalla es esta?</p>
        <a className="btn" href="#/jugar">{IS_FAMILION ? 'Unirme a una partida' : 'Soy jugador'}</a>
        <a className="btn ghost" style={{ color: 'var(--snow)' }} href="#/tv">{IS_FAMILION ? 'Crear una partida (en la tele)' : 'Esta es la tele'}</a>
        {!IS_FAMILION && <a className="btn ghost" style={{ color: 'var(--snow)' }} href="#/panel">Panel del presentador</a>}
      </div>
    </>
  );
}
