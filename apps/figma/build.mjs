// Figma loads two files: dist/code.js (sandbox, no DOM) and dist/ui.html, which
// must be self-contained, so the UI bundle and its CSS are inlined into the HTML.
import { build } from 'vite';
import { readFile, writeFile, rm } from 'node:fs/promises';

const watch = process.argv.includes('--watch');
const root = new URL('.', import.meta.url).pathname;

async function buildCode() {
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      target: 'es2017',
      minify: true,
      watch: watch ? {} : null,
      lib: { entry: 'src/code.ts', formats: ['iife'], name: 'code', fileName: () => 'code.js' },
    },
  });
}

async function inlineUi() {
  const js = await readFile(`${root}dist/ui/ui.js`, 'utf8');
  const css = await readFile(`${root}dist/ui/ui.css`, 'utf8').catch(() => '');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div id="root"></div><script>${js.replaceAll('</script', '<\\/script')}</script></body></html>`;
  await writeFile(`${root}dist/ui.html`, html);
}

async function buildUi() {
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: {
      outDir: 'dist/ui',
      emptyOutDir: true,
      minify: true,
      cssCodeSplit: false,
      watch: watch ? {} : null,
      lib: { entry: 'src/ui.ts', formats: ['iife'], name: 'ui', fileName: () => 'ui.js', cssFileName: 'ui' },
    },
    plugins: [{ name: 'inline-ui', closeBundle: inlineUi }],
  });
}

if (!watch) await rm(`${root}dist`, { recursive: true, force: true });
await Promise.all([buildCode(), buildUi()]);
if (!watch) console.log('Built dist/code.js and dist/ui.html');
