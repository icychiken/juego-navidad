# Informe de Claude Code

Lo que he encontrado en el juego, por orden de gravedad. Cada fila dice dónde está, cómo se reproduce y en qué estado está.

**Gravedad:** P0 = puede romper una partida en Nochebuena · P1 = se nota o es un riesgo real · P2 = mejora.
**Estado:** abierto · medido · arreglado (en la rama `claude/fase2-nochebuena`, sin publicar) · publicado.

Las pruebas se hacen contra un **Supabase local** con el esquema de producción de Familion (las funciones coinciden con producción; ver «Cómo se montó la base local»). En producción solo se ha leído.

## Hallazgos

| # | Grav. | Qué pasa | Dónde | Cómo se reproduce | Estado |
|---|---|---|---|---|---|
| 1 | P0 | Capacidad del plan gratis en Nochebuena: el dibujo manda muchos mensajes de tiempo real (trazo entero cada 45 ms + dibujo completo cada 3 s) y cada partida abre ~12 conexiones. | `src/lib/draw.ts`, `src/screens/phone/rounds.tsx` (Drawer), `src/lib/live.ts` | Ver «Capacidad» más abajo. | medido; reducido en la rama (dibujo −50 % de mensajes en el pico, menos consultas); ver «Capacidad» |
| 2 | P0 | Los puntos solo se calculan en el panel abierto. (a) El temporizador de 400 ms se cancelaba al cambiar de pregunta, y un fallo de red al guardar no se reintentaba. (b) Si este panel no llega a ver la revelación (otro panel avanza enseguida, o el panel estaba cerrado), esa pregunta se queda sin puntos. | `src/screens/panel/autoscore.ts`, `src/logic/scoreQueue.ts` | (a) En local no se reproduce: el panel se entera de su propio cambio por la base de datos y tarda más de 400 ms; con buena conexión sí puede pasar. (b) Revelar y avanzar desde otro panel 150 ms después: 0 puntos en 5 de 6 intentos, en el código viejo y en el nuevo. | (a) arreglado (rama): cola con reintento, test `scoreQueue.test.ts`. (b) abierto: la solución buena es puntuar en la base de datos al revelar; es un cambio grande, lo dejo propuesto |
| 3 | P0 | Al revelar el dibujo, el lienzo de la tele se queda vacío. | `src/screens/tv/Tv.tsx` (la pantalla se monta de nuevo al cambiar de fase), `src/lib/draw.ts` | Dibujar en el móvil y pulsar «Revelar»: la tele pasa de 3456 píxeles pintados a 0. | arreglado (rama): la tele guarda el dibujo en la pestaña y lo conserva al revelar y al recargar |
| 4 | P0 | Si quien dibuja recarga el móvil, el dibujo de la tele se borra (el móvil reenvía un dibujo vacío cada 3 s). | `src/lib/draw.ts` | Dibujar, recargar el móvil del dibujante: la tele pasa a 0 píxeles. | arreglado (rama): el móvil guarda el dibujo y lo reenvía al volver; una tele nueva lo pide al entrar |
| 5 | P0 | La clave de la tele solo vive en el `localStorage` de ese ordenador. Abrir la tele en otro equipo o en otro navegador lleva a «Crear partida». «Cambiar clave» deja la tele sin poder leer los datos de presentador, sin avisar. | `src/lib/hostData.ts`, `src/components/RoomGate.tsx`, panel → Ajustes | Abrir `#/tv?sala=CODE` en otro navegador. | arreglado (rama): Ajustes del panel trae un enlace «abrir la tele» con la clave (probado en un navegador limpio). Además, en Familion «Cambiar clave» dejaba la sala sin control: guarda la clave sin el código delante y todas las acciones dan «clave incorrecta» (probado en local), y no hay dónde escribirla. Lo he ocultado en Familion |
| 6 | P1 | Cualquiera con la clave pública lee todas las salas activas y los nombres de todos los jugadores (política `lectura publica … using (true)`). Con un código se puede entrar, llenar la sala hasta 12, poner nombres feos en la tele o inflar la encuesta. | `supabase/familion/001_salas.sql` (políticas), RPC `create_pair`, `cast_lobby_vote` | `GET /rest/v1/pairs?select=room,members` sin cabecera de sala devuelve todas las salas. | abierto |
| 7 | P1 | Sin límites contra abuso: `create_room` (copia ~60 preguntas por sala), `create_pair`, `log_metrics`. Las salas solo se borran a los 30 días y solo cuando alguien crea otra; `metrics` crece sin límite. | funciones de la base de datos | Llamar a `create_room` en bucle. | abierto |
| 8 | P1 | Familion admite 12 jugadores pero hay 6 caballos: del 7.º al 12.º se quedan sin carrera ni apuesta. | `src/config/horses.ts`, `create_pair` (máx. 12), `submit_answer` (caballo 0–5) | Partida con 7 jugadores. | arreglado (rama, falta aplicar `supabase/familion/009_dos_por_caballo.sql` en producción): decisión del dueño, hasta 2 jugadores por caballo en Familion. El panel reparte primero los caballos vacíos. Probado en local: el tercero recibe «cogido» |
| 9 | P1 | Inglés visible en Familion: al revelar el dibujo, la tele pone la palabra en inglés debajo («Parachute»). `check:familion` no lo ve porque viene de la base de datos. | `src/screens/tv/rounds.tsx` (R4, `word.en`) | Revelar un dibujo en Familion. | arreglado (rama) |
| 10 | P1 | «Deshacer último punto» no deshace los puntos automáticos: el panel los vuelve a crear. Con dos paneles abiertos, los puntos se pueden duplicar un momento y el reloj se acorta dos veces. | `src/screens/panel/Panel.tsx`, `autoscore.ts`, RPC `host_undo_score`, `host_set_scores` | Leyendo el código. | abierto |
| 11 | P2 | El repo va por detrás de la base de datos: faltan las funciones de la votación previa (`lobby_questions`, `lobby_voters`, `cast_lobby_vote`) y las preguntas de las rondas 1, 5 y 7 del banco de Familion. | `supabase/familion/` | Aplicar los SQL del repo a una base vacía y comparar. | abierto |
| 12 | P2 | No se usa Wake Lock: la pantalla del móvil se apaga mientras se dibuja o se tararea. | — | — | arreglado (rama): la tele siempre y el móvil mientras hay una pregunta abierta (se pide de nuevo al volver a la pestaña). Falta probar en iPhone real (Safari ≥ 16.4) |

## Capacidad

**Cómo se midió.** Una partida completa de Familion a ritmo real (39 min, las 8 rondas) contra el Supabase local, con el código de producción.
Había tele, panel, 2 móviles reales y 6 bots, y se contaron todos los mensajes de tiempo real de cada pantalla.
Supabase cuenta un mensaje por cada envío y por cada entrega. Se modeló una sala de P jugadores: tele + panel + P móviles, con una conexión cada uno.
El dibujo se corrigió aparte: en Playwright se dibuja más despacio que con un dedo. Un móvil de verdad manda hasta 22 trazos/s con el código viejo, y 11/s como máximo con el nuevo.

| Por partida (10 jugadores) | Código de producción | Rama nueva |
|---|---|---|
| Conexiones | 12 | 12 |
| Mensajes/s de media (toda la partida) | ~10 | ~7 |
| Mensajes/s en el dibujo (pico) | ~35 | ~20 |
| Mensajes por partida | ~23.000 | ~17.000 |

Sin el dibujo, cada sala gasta unos 13.000 mensajes por partida. De esos, unos 3.000 son avisos de «ha contestado alguien» que llegan a todos los móviles aunque solo los usan la tele y el panel; separarlos es la siguiente mejora barata.
Los latidos de la conexión (unos 2.000 por partida) van incluidos; puede que Supabase no los cuente.

**Límites del plan gratis** (documentación de Supabase, diciembre 2026): 200 conexiones a la vez, 100 mensajes/s y 2 millones de mensajes al mes.

- **Partidas a la vez:** 200 conexiones / 12 = **unas 16 partidas** de 10 jugadores (unas 25 de 6). Es el primer límite que se alcanza.
  Si se pasa, las conexiones nuevas se rechazan. Con la rama nueva esas salas siguen jugando sin tiempo real (consultas cada 3 s y aviso «Reconectando…»), pero el dibujo no llega a la tele.
- **Mensajes por segundo:** 16 partidas × ~7 msg/s ≈ 110: con las conexiones llenas ya se pasa un poco, y cada sala que está dibujando suma unos 20. Si se pasa, Supabase corta conexiones y se reconectan solas.
- **Mensajes al mes: unas 85 partidas en diciembre con el código de producción y unas 120 con la rama nueva**, sumando las dos semanas. Si se pasa la cuota mensual, Supabase puede restringir el proyecto entero tras un periodo de gracia. Es el riesgo más serio.

**¿Hace falta Pro?** Depende de cuántas partidas esperes:
- Menos de unas 100 partidas en todo diciembre y menos de unas 15 a la vez: el plan gratis aguanta con la rama nueva.
- Más que eso: hace falta Pro (25 $/mes, 5 millones de mensajes incluidos, 2,50 $ por millón extra). Mil partidas serían unos 17 millones de mensajes, unos 55 $ en total.
  La documentación de Supabase da dos cifras para las conexiones de Pro (500 en una página, 10.000 en otra): con 500 caben unas 40 partidas a la vez.
- No he cambiado nada del plan.

**Conclusión para este diciembre** (previsión del dueño: su partida y como mucho 2 más, repartidas entre el 24 y el 26): unos 70.000 mensajes de 2 millones y 36 conexiones de 200 en el peor caso. **No hace falta Pro.**

## Resto de la fase 2

**Robustez comprobada en local (sin cambios necesarios):**
- Doble toque en «Siguiente»: avanza una sola vez.
- Un jugador que entra en la ronda 3: juega ya la pregunta en curso y sale en la tele.
- Tele en segundo plano mientras la partida avanza: al volver se pone al día en menos de 0,1 s.
- Móvil sin red y tiempo real caído: ver hallazgos 1 y 12.

**Lint (49 avisos): lo dejo para enero.** Son reglas pensadas para el compilador de React, que el proyecto no usa: 22 `set-state-in-effect`, 12 `purity`, 11 `only-export-components` y 4 más.
Ninguno es un fallo, y arreglarlos obliga a reescribir efectos que funcionan.

**Código muerto (propuesta, sin hacer):** ninguna de las dos bases tiene retos de 1 minuto en la ronda 2 (solo canciones para tararear), y la familiar conserva 4 pistas `qr` de una búsqueda que la carrera sustituyó.
Lo que sobra:
- `src/screens/tv/retos.tsx` (670 líneas)
- `src/components/Materials.tsx`
- `scoreR2` y la clasificación manual de retos en `panel/helpers.tsx`
- `skipChallenge`, `materialsOf` y los botones «Arrancar 60 s» y «Saltar reto»
- `scoreR6` y `r6Progress`

Son unas 900 líneas que no se ejecutan. Borrarlas no cambia nada de lo que se ve, pero toca el flujo de la ronda 2: mejor en enero, salvo que quieras que lo haga ya.

**Tamaño de descarga:** el paquete inicial de Familion son 596 kB (179 kB comprimidos), casi todo librerías: React, motion y supabase-js (que trae la parte de usuarios y ficheros, que no se usa). La carrera ya se carga aparte (489 kB) y solo en la tele. Bien para este mes.

**Accesibilidad:** análisis automático (axe, WCAG 2 AA) del móvil (entrar y pregunta), la tele y el panel. Solo falló el contraste del texto en la opción roja del móvil (3,9:1). La he aclarado un poco y pasa (4,7:1).
Queda revisar a mano lo que axe no ve: tamaños de letra en móviles pequeños y que se entienda sin color (las opciones ya llevan forma además de color).

**Separar las dos ediciones (propuesta para enero):** hay 125 `IS_FAMILION` repartidos por 20 archivos, la mitad en las pantallas de rondas.
Propongo pasar los textos a `config/texts.ts`, que ya existe para parte de ellos, con un objeto por edición, y dejar `IS_FAMILION` solo para la lógica de verdad (salas, clave, carrera individual).
`check:familion` seguiría vigilando que no se cuele nada.
Los archivos grandes (`tv/rounds.tsx` 538 líneas, `phone/rounds.tsx` 506) se partirían por ronda en el mismo paso. No lo toco antes de Navidad.

**Datos y opiniones:** Familion en producción tiene 10 salas, 48 métricas, 0 opiniones y 12 MB. No hace falta limpiar. Las consultas para leer opiniones y métricas, y para limpiar en enero, están en `docs/leer-opiniones-y-limpiar.md`.

## Seguridad (propuesta, sin aplicar)

Nada de esto está hecho: todo toca la base de datos de producción y necesita tu OK.

1. **Listado de salas y nombres (n.º 6).** Hoy `select room from game` sin filtro devuelve todas las salas activas, y con eso cualquiera puede entrar en una sala ajena y llenarla.
   Arreglo barato y seguro antes de Navidad: que la lectura pública de `game` y `pairs` exija la sala de la cabecera (`room = private._room()`).
   El problema es que el tiempo real de la base de datos (`postgres_changes`) no manda esa cabecera, así que dejaría de llegar.
   El juego seguiría funcionando por el aviso rápido (broadcast) y la consulta de seguridad, pero con más retraso en la lista de jugadores.
   Antes de aplicarlo lo probaría en local. Si prefieres no tocarlo este mes, el riesgo es un gracioso que entra en salas ajenas: no se pierden datos.
2. **Límites contra abuso (n.º 7).** Un límite por minuto en `create_room` y en `create_pair` (tabla de contadores por IP o por sala), y borrar `metrics` de más de 30 días con el mismo `keepalive`.
3. **Clave del presentador.** Va bien: 72 bits al azar con bcrypt, y todas las escrituras pasan por funciones que la comprueban. El único fallo era «Cambiar clave» en Familion (n.º 5, ya oculto).
4. **Lo que lee un jugador.** `my_secret_word` solo responde a quien dibuja o tararea, y `current_item` no da la solución hasta la revelación. Está bien.

## Cómo se montó la base local

1. `supabase start` (CLI de Supabase, Docker).
2. Aplicar `supabase/familion/001…011` en orden.
3. Añadir las tres funciones de la votación previa copiadas de producción (no están en el repo) y un banco corto de preguntas de las rondas 1, 5 y 7 (genéricas, solo en local).
4. Comparar el hash de cada función con producción: todas coinciden.
