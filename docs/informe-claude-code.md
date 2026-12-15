# Informe de Claude Code

Lo que he encontrado en el juego, por orden de gravedad. Cada fila dice dónde está, cómo se reproduce y en qué estado está.

**Gravedad:** P0 = puede romper una partida en Nochebuena · P1 = se nota o es un riesgo real · P2 = mejora.
**Estado:** abierto · medido · arreglado (en la rama `claude/fase2-nochebuena`, sin publicar) · publicado.

Las pruebas se hacen contra un **Supabase local** con el esquema de producción de Familion (las funciones coinciden con producción; ver «Cómo se montó la base local»). En producción solo se ha leído.

## Hallazgos

| # | Grav. | Qué pasa | Dónde | Cómo se reproduce | Estado |
|---|---|---|---|---|---|
| 1 | P0 | Capacidad del plan gratis en Nochebuena: el dibujo manda muchos mensajes de tiempo real (trazo entero cada 45 ms + dibujo completo cada 3 s) y cada partida abre ~12 conexiones. | `src/lib/draw.ts`, `src/screens/phone/rounds.tsx` (Drawer), `src/lib/live.ts` | Ver «Capacidad» más abajo. | abierto |
| 2 | P0 | Los puntos solo se calculan en el panel abierto. (a) El temporizador de 400 ms se cancelaba al cambiar de pregunta, y un fallo de red al guardar no se reintentaba. (b) Si este panel no llega a ver la revelación (otro panel avanza enseguida, o el panel estaba cerrado), esa pregunta se queda sin puntos. | `src/screens/panel/autoscore.ts`, `src/logic/scoreQueue.ts` | (a) En local no se reproduce: el panel se entera de su propio cambio por la base de datos y tarda más de 400 ms; con buena conexión sí puede pasar. (b) Revelar y avanzar desde otro panel 150 ms después: 0 puntos en 5 de 6 intentos, en el código viejo y en el nuevo. | (a) arreglado (rama): cola con reintento, test `scoreQueue.test.ts`. (b) abierto: la solución buena es puntuar en la base de datos al revelar; es un cambio grande, lo dejo propuesto |
| 3 | P0 | Al revelar el dibujo, el lienzo de la tele se queda vacío. | `src/screens/tv/Tv.tsx` (la pantalla se monta de nuevo al cambiar de fase), `src/lib/draw.ts` | Dibujar en el móvil y pulsar «Revelar»: la tele pasa de 3456 píxeles pintados a 0. | arreglado (rama): la tele guarda el dibujo en la pestaña y lo conserva al revelar y al recargar |
| 4 | P0 | Si quien dibuja recarga el móvil, el dibujo de la tele se borra (el móvil reenvía un dibujo vacío cada 3 s). | `src/lib/draw.ts` | Dibujar, recargar el móvil del dibujante: la tele pasa a 0 píxeles. | arreglado (rama): el móvil guarda el dibujo y lo reenvía al volver; una tele nueva lo pide al entrar |
| 5 | P0 | La clave de la tele solo vive en el `localStorage` de ese ordenador. Abrir la tele en otro equipo o en otro navegador lleva a «Crear partida». «Cambiar clave» deja la tele sin poder leer los datos de presentador, sin avisar. | `src/lib/hostData.ts`, `src/components/RoomGate.tsx`, panel → Ajustes | Abrir `#/tv?sala=CODE` en otro navegador. | arreglado (rama): Ajustes del panel trae un enlace «abrir la tele» con la clave (probado en un navegador limpio). Además, en Familion «Cambiar clave» dejaba la sala sin control: guarda la clave sin el código delante y todas las acciones dan «clave incorrecta» (probado en local), y no hay dónde escribirla. Lo he ocultado en Familion |
| 6 | P1 | Cualquiera con la clave pública lee todas las salas activas y los nombres de todos los jugadores (política `lectura publica … using (true)`). Con un código se puede entrar, llenar la sala hasta 12, poner nombres feos en la tele o inflar la encuesta. | `supabase/familion/001_salas.sql` (políticas), RPC `create_pair`, `cast_lobby_vote` | `GET /rest/v1/pairs?select=room,members` sin cabecera de sala devuelve todas las salas. | abierto |
| 7 | P1 | Sin límites contra abuso: `create_room` (copia ~60 preguntas por sala), `create_pair`, `log_metrics`. Las salas solo se borran a los 30 días y solo cuando alguien crea otra; `metrics` crece sin límite. | funciones de la base de datos | Llamar a `create_room` en bucle. | abierto |
| 8 | P1 | Familion admite 12 jugadores pero hay 6 caballos: del 7.º al 12.º se quedan sin carrera ni apuesta. | `src/config/horses.ts`, `create_pair` (máx. 12), `submit_answer` (caballo 0–5) | Partida con 7 jugadores. | abierto (pendiente de decidir) |
| 9 | P1 | Inglés visible en Familion: al revelar el dibujo, la tele pone la palabra en inglés debajo («Parachute»). `check:familion` no lo ve porque viene de la base de datos. | `src/screens/tv/rounds.tsx` (R4, `word.en`) | Revelar un dibujo en Familion. | arreglado (rama) |
| 10 | P1 | «Deshacer último punto» no deshace los puntos automáticos: el panel los vuelve a crear. Con dos paneles abiertos, los puntos se pueden duplicar un momento y el reloj se acorta dos veces. | `src/screens/panel/Panel.tsx`, `autoscore.ts`, RPC `host_undo_score`, `host_set_scores` | Leyendo el código. | abierto |
| 11 | P2 | El repo va por detrás de la base de datos: faltan las funciones de la votación previa (`lobby_questions`, `lobby_voters`, `cast_lobby_vote`) y las preguntas de las rondas 1, 5 y 7 del banco de Familion. | `supabase/familion/` | Aplicar los SQL del repo a una base vacía y comparar. | abierto |
| 12 | P2 | No se usa Wake Lock: la pantalla del móvil se apaga mientras se dibuja o se tararea. | — | — | arreglado (rama): la tele siempre y el móvil mientras hay una pregunta abierta (se pide de nuevo al volver a la pestaña). Falta probar en iPhone real (Safari ≥ 16.4) |

## Capacidad

_Pendiente: medición con partidas simuladas contra el Supabase local._

## Cómo se montó la base local

1. `supabase start` (CLI de Supabase, Docker).
2. Aplicar `supabase/familion/001…011` en orden.
3. Añadir las tres funciones de la votación previa copiadas de producción (no están en el repo) y un banco corto de preguntas de las rondas 1, 5 y 7 (genéricas, solo en local).
4. Comparar el hash de cada función con producción: todas coinciden.
