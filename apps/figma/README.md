# EveryScreen for Figma

Select a frame or image, pick a device, and click **Insert mockup**. The mockup is added next to the layer as an image, with the device screen exactly as wide as the source frame.

- `npm run build` → in Figma desktop: Plugins → Development → Import plugin from manifest → `apps/figma/manifest.json`.
- `npm run watch` rebuilds on change.
- `code.ts` runs in Figma's sandbox (no DOM); it exports the selection at up to 3× and creates the image node. `ui.ts` runs in the plugin iframe and does all rendering with the shared engine. Messages are typed in `messages.ts`.
- Output is capped at 4096 px per side (Figma's image limit); the panel says when it scaled down.
- `networkAccess` is `none`: nothing leaves the machine.
- Before publishing, replace the placeholder `id` in `manifest.json` with the one Figma assigns.
