# Carrera de caballos v2 — diseño

## Por qué
La carrera (ronda 6) es el momento de más tensión del juego: los 5 equipos han apostado puntos y solo pueden mirar. La versión actual (SVG simple, cámara fija) funciona pero no engancha. Objetivo: que sea más detallada, más fluida y más emocionante de ver en la TV, sin coste (0 €) y con licencias que permitan el repo público.

## Objetivos
- Suspense: varios cambios de líder, 2–3 caballos con opciones hasta el final, llegada apretada (sin que siempre sea photo finish).
- Cada equipo identifica "su" caballo de un vistazo (distintivo con nombre/color del equipo encima del caballo).
- Imagen fluida a 60 fps en un portátil normal a 1080p.
- Recta final con más intensidad: música más rápida, cámara que se acerca, desaparece el texto que estorba.
- Photo finish + repetición de la llegada a cámara lenta antes del cartel del ganador.

## No objetivos
- 3D, assets de pago, voz de comentarista sintetizada (narran Lucas y Nerea en directo).
- Cambiar reglas, apuestas, puntuación o base de datos.

## Anti-objetivos
- Que la cámara maree o que la información no se lea desde el sofá (texto grande, nada pegado a los bordes, sin sacudidas fuertes).
- Que el resultado cambie respecto al que fija la base de datos.
- Que un fallo de la nueva carrera deje la ronda sin carrera: la versión actual queda como respaldo.

## Enfoques considerados
1. **PixiJS v8 + GSAP sobre la simulación actual (elegido).** Solo se cambia la capa de dibujo; React, Supabase, simulación y sonido se mantienen. Gratis (MIT / licencia gratuita de GSAP).
2. Mejorar el SVG actual: barato, pero las partículas, el parallax y la cámara se quedan cortos y menos fluidos.
3. 3D con React Three Fiber: más espectacular, pero assets y rendimiento arriesgados en 3 semanas.

## Diseño
- **Reloj de reproducción** con velocidad variable: la carrera está precalculada, así que la cámara lenta y la repetición son reproducir el mismo cálculo a otra velocidad.
- **Elección de carrera con suspense:** a partir de la semilla de la base de datos se prueban semillas derivadas (seed, seed+1, …) de forma determinista hasta encontrar una que cumpla los criterios (≥3 cambios de líder, ≥2 caballos a poca distancia a 10 s del final). Mismo orden de llegada, mismo resultado en cualquier pantalla.
- **Caballos dibujados por Claude**, vectoriales, inspirados en las fases del galope de Muybridge (1878, dominio público): 8–10 posturas, 6 capas de color, jinete y cabeza (reno, elfa, muñeco de nieve, caganer, pingüino, galleta) como capa aparte que se balancea con el galope. Se pre-renderizan a texturas para Pixi.
- **Escena:** cielo, montañas/pinos nevados, grada con público, valla y pista en capas con parallax; polvo/nieve que levantan los cascos; marcas de distancia; meta con tablero.
- **Cámara** que sigue al grupo de cabeza y hace zoom en los últimos segundos.
- **Interfaz de retransmisión:** tira de posiciones en vivo con el equipo de cada caballo, barra de progreso, rótulos cortos ("¡Remontada!", "¡Nuevo líder!", "¡Recta final!").
- **Sonido (Web Audio, sintetizado):** galope sincronizado con las patas, público que crece, campana de salida y galop de Guillermo Tell (Rossini, 1829, dominio público) que se acelera en la recta final.
- **Respaldo:** interruptor en el panel para volver a la carrera actual.

## Decidido por Claude
Estilo de dibujo (dibujo animado navideño a juego con la web), duración (sigue en 60 s), música elegida, criterios exactos de suspense, efectos concretos.

## Lo que necesita Lucas
Revisar la vista previa del caballo y de la carrera en #/demo-carrera; probar con el portátil conectado a la TV por HDMI antes de la fiesta.
