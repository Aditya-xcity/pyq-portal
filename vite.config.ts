import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serves this repository at /pyq-portal/
export default defineConfig({
  base: '/pyq-portal/',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 600 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts', 'tests/admin/**/*.test.mjs'] },
});
