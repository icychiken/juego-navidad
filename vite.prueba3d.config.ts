import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Stand-alone page of the 3D race trial: npx vite build --config vite.prueba3d.config.ts
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist-prueba3d', emptyOutDir: true, rollupOptions: { input: 'prueba-3d.html' } },
} as any);
