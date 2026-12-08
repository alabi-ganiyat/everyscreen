# EveryScreen for Canva

Select an image in a design (or choose/paste a file), pick a device, click **Add to design**. The mockup is uploaded as a private asset and placed centered on the page (or at the cursor in docs and whiteboards).

## Development

1. `npm run dev`: rebuilds on change and serves the bundle at `http://localhost:8080/app.js`.
2. In the Canva Developer Portal, create an app, set **Development URL** to `http://localhost:8080/app.js`, and set the permissions listed in `canva-app.json` (design content read/write, private asset read/write).
3. Click **Preview** in the portal to open it in the editor.

## Notes

- Built with Vite instead of Canva's `@canva/app-scripts`: the portal only needs one standalone script (no code splitting, ≤ 5 MB). Ours is about 25 kB.
- Canva accepts data URLs up to 10 MB; if a PNG mockup is larger, the app falls back to high-quality WebP (still full resolution, transparency kept).
- **Before submitting for review:** Canva recommends its App UI Kit (React) for theme compatibility. This app uses the shared EveryScreen panel; plan to wrap the controls in App UI Kit components for the submission build.
- App name, icon and listing are set in the Developer Portal, not in this repo. Use `assets/icon.svg`.
