import { defineConfig } from 'vite';

// Output in dist/ is the unpacked extension: manifest.json comes from public/.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: { input: { popup: 'popup.html' } },
  },
});
