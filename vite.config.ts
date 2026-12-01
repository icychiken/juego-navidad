import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://icychiken.github.io/juego-navidad/
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { environment: 'node' },
} as any);
