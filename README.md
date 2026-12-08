# EveryScreen

Free device mockups by MoeD. Rendering happens entirely in the browser: no server, no watermark, no signup, full resolution.

## Layout

| Path | What it is |
|---|---|
| `packages/devices` | Device definitions as JSON (`src/devices/*.json`), their TypeScript types, and `defineDevice()`, which validates untrusted JSON. |
| `packages/engine` | Draws a device + screenshot onto any 2D canvas context. Depends only on Canvas/OffscreenCanvas (compiled against the `WebWorker` lib, so DOM use fails to typecheck). |
| `packages/ui` | Framework-free mockup panel (device picker, preview, options) shared by the extension and plugins. Themed through `--es-*` CSS variables. |
| `apps/web` | React + Vite + Tailwind editor. |
| `apps/extension` | Chrome extension (Manifest V3): mock up the current tab. |
| `apps/figma` | Figma plugin: mock up the selected frame, insert it on the canvas. |
| `apps/framer` | Framer plugin: mock up the selected image, add it or replace it. |
| `apps/canva` | Canva app: mock up the selected image, add it to the design. |

## Commands

```sh
npm install
npm run dev        # web app at http://localhost:5173
npm run typecheck  # all packages
npm run build      # build every package and app
```

## Adding a device

Add a JSON file to `packages/devices/src/devices/` and import it in `packages/devices/src/index.ts`. Every length is in the device's native screen pixels, so a screenshot taken on the real device maps 1:1 at export. Optional `cornerSmoothing` (0 = circular corners, 1 = fully eased; default 0.6) controls how gradually corners curve. Devices are drawn generically by the engine: no brand names, logos, or brand device art.

## Plugins

Each plugin README covers loading it into its host for development. All of them render locally with the same engine; none sends images to a server.

Why the shared panel isn't React: Framer's SDK requires React 18 while the web app uses React 19, and two Reacts in one workspace breaks hooks. The panel is ~400 lines of plain DOM, so no plugin needs a framework.
