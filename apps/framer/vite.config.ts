import { defineConfig } from 'vite';
import mkcert from 'vite-plugin-mkcert';
import framer from 'vite-plugin-framer';

// Same setup as Framer's official template: Framer loads development plugins over HTTPS.
export default defineConfig({
  plugins: [mkcert(), framer()],
});
