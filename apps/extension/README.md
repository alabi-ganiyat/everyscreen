# EveryScreen browser extension

Click the toolbar button to put the current tab in a device frame and download a PNG. You can also choose or paste any image instead.

- `npm run build` → load `dist/` via `chrome://extensions` → Developer mode → Load unpacked.
- `npm run watch` rebuilds on change (reload the extension after each build).
- Only permission: `activeTab`. It grants one capture of the visible tab when the button is clicked. No host permissions, no background script, no network.
- Browser pages (`chrome://`, the Web Store) can't be captured; the popup says so and keeps the file picker available.
