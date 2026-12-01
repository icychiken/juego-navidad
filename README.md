# Juego de Navidad

Concurso familiar de Navidad con tres pantallas conectadas en tiempo real:

- `#/tv` — la tele (marcador, preguntas, dibujos en directo). Pide la clave de presentador.
- `#/jugar` — el móvil de cada pareja (se entra con el QR de la tele).
- `#/panel` — el panel del presentador. Pide la clave de presentador.

Hecho con React + Vite + TypeScript, Supabase (base de datos y tiempo real) y publicado en GitHub Pages.

Las preguntas y los nombres de la familia **no** están en este repositorio: viven en la base de datos.

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm test         # pruebas de puntuación y del flujo del juego
npm run build    # versión para publicar
```

`supabase/` contiene el esquema de referencia y el contenido de ejemplo.
