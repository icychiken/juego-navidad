/** Familion: one-screen guide for whoever runs the game from their phone. */
const BEFORE = [
  'Pon la tele (o un portátil conectado) en la página de Familion y crea la partida. En la tele sale un QR.',
  'Cada uno escanea el QR con su móvil, escribe su nombre y elige un emoji. Un móvil por persona.',
  'Cuando estén todos, que contesten la encuesta secreta desde el móvil: votan entre los nombres que hay.',
  'Sube el volumen de la tele y pon pantalla completa. Deja este panel abierto en tu móvil.',
];

const ROUNDS: [string, string][] = [
  ['Cultura general', 'Lee la pregunta en voz alta. Al acabar el tiempo, pulsa Revelar.'],
  ['Tararea y adivina', 'Al que le toca tararear le sale la canción en el móvil. Que no diga la letra. Si alguien acierta antes, pulsa Revelar sin esperar.'],
  ['Lo que votó la mesa', 'Sale de la encuesta del principio. Dale emoción antes de revelar quién salió más votado.'],
  ['¡Dibújalo!', 'A quien dibuja le sale la palabra en el móvil. A mitad de tiempo sale una pista sola en la tele.'],
  ['Respuestas locas', 'Lee las respuestas en voz alta antes de votar: es donde más se ríe la gente.'],
  ['La gran carrera', 'Cada uno elige caballo y apuesta (mínimo 100). Pulsa ¡Salida! y deja que la tele haga el resto.'],
  ['La gran final', 'Primero sale el tema y apuestan; luego la pregunta. Quien tenga menos de 100 no apuesta y gana 200 por acierto.'],
];

const TIPS = [
  'Con prisa: en Directo puedes saltar rondas enteras.',
  'Puntos a mano: los botones −100 / +100 son para premiar o quitar lo que tú decidas. «Deshacer último punto» corrige un error.',
  'Si alguien cambia de móvil, en Jugadores ves su código de 4 letras: que pulse «Ya estaba dentro» y lo escriba.',
  'Si la tele se queda congelada, recarga la página: la partida sigue donde estaba.',
  'Al final, en el móvil de cada uno sale una opinión de tres preguntas. Pídeles que la contesten: nos ayuda mucho.',
];

export default function Guide() {
  return (
    <div className="card" style={{ maxWidth: '44em', display: 'flex', flexDirection: 'column', gap: '1em' }}>
      <section>
        <h2 style={{ marginTop: 0 }}>Antes de empezar</h2>
        <ol style={{ margin: 0, paddingLeft: '1.3em', display: 'grid', gap: '0.4em' }}>{BEFORE.map((t) => <li key={t}>{t}</li>)}</ol>
      </section>
      <section>
        <h2>Ronda a ronda</h2>
        <p className="muted" style={{ marginTop: 0 }}>El botón grande de Directo siempre dice lo siguiente que toca. Tú solo lees en voz alta y animas.</p>
        <dl style={{ margin: 0, display: 'grid', gap: '0.5em' }}>
          {ROUNDS.map(([n, t]) => (
            <div key={n}><dt style={{ fontWeight: 700 }}>{n}</dt><dd style={{ margin: 0 }}>{t}</dd></div>
          ))}
        </dl>
      </section>
      <section>
        <h2>Si algo sale mal</h2>
        <ul style={{ margin: 0, paddingLeft: '1.3em', display: 'grid', gap: '0.4em' }}>{TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
      <p className="muted" style={{ margin: 0 }}>Cuenta con unos 45 minutos de juego, más la entrada y la encuesta.</p>
    </div>
  );
}
