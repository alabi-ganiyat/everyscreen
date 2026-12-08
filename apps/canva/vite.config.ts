import { defineConfig } from 'vite';

// Canva loads one standalone script (no code splitting, ≤ 5 MB), so the app is
// built as a single IIFE with its CSS injected from JS. `npm run dev` serves it
// at http://localhost:8080/app.js for the Developer Portal's Development URL.
export default defineConfig({
  build: {
    outDir: 'dist',
    lib: { entry: 'src/index.ts', formats: ['iife'], name: 'EveryScreen', fileName: () => 'app.js' },
  },
  preview: { cors: true },
});
