import { lazy, Suspense, useEffect, useState } from 'react';
import { Knit, Snow } from './components/common';

const Tv = lazy(() => import('./screens/tv/Tv'));
const Phone = lazy(() => import('./screens/phone/Phone'));
const Panel = lazy(() => import('./screens/panel/Panel'));
const Survey = lazy(() => import('./screens/survey/Survey'));
const Opinion = lazy(() => import('./screens/opinion/Opinion'));
const RaceDemo = lazy(() => import('./screens/demo/RaceDemo'));
const HorsePreview = lazy(() => import('./screens/demo/HorsePreview'));
const HairBake = lazy(() => import('./screens/demo/HairBake'));
const TvDemo = lazy(() => import('./screens/demo/TvDemo'));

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
      {r === 'tv' ? <Tv /> : r === 'jugar' ? <Phone /> : r === 'panel' ? <Panel /> : r === 'encuesta' ? <Survey /> : r === 'opinion' ? <Opinion /> :r === 'demo-carrera' ? <RaceDemo /> : r === 'demo-caballos' ? <HorsePreview /> : r === 'demo-tv' ? <TvDemo /> : r === 'hornear-pelo' && import.meta.env.DEV ? <HairBake /> : <Home />}
    </Suspense>
  );
}

function Home() {
  return (
    <>
      <Snow />
      <Knit />
      <div className="home">
        <h1 className="display" style={{ fontSize: 'clamp(2.4em, 9vw, 5em)', margin: 0 }}>Juego de Navidad</h1>
        <p className="muted" style={{ margin: 0 }}>¿Qué pantalla es esta?</p>
        <a className="btn" href="#/jugar">Soy jugador</a>
        <a className="btn ghost" style={{ color: 'var(--snow)' }} href="#/tv">Esta es la tele</a>
        <a className="btn ghost" style={{ color: 'var(--snow)' }} href="#/panel">Panel del presentador</a>
      </div>
    </>
  );
}
