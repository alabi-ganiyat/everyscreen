import { createMockupPanel } from '@everyscreen/ui';
import type { ToCode, ToUI } from './messages';
import './ui.css';

// Colors come from Figma's theme tokens (see ui.css), not the panel's own dark mode.
document.documentElement.dataset.esTheme = 'host';

const post = (msg: ToCode) => parent.postMessage({ pluginMessage: msg }, '*');

/** Width of the selected layer, so the inserted mockup's screen matches it. */
let sourceWidth: number | null = null;

const panel = createMockupPanel(document.getElementById('root')!, {
  primaryLabel: 'Insert mockup',
  emptyHint: 'Select a frame or image',
  maxOutputSize: 4096, // figma.createImage limit
  onUserImage() {
    sourceWidth = null;
  },
  async onPrimary({ device, options, width, height, toBlob }) {
    const bytes = new Uint8Array(await (await toBlob()).arrayBuffer());
    // Canvas units per output pixel: the screen spans the source layer's width,
    // or a third of native pixels (≈ points on a 3× phone) for uploaded files.
    const unitsPerPx = (sourceWidth ?? device.screen.width / 3) / (device.screen.width * (options.scale ?? 1));
    post({
      type: 'insert',
      bytes,
      width: Math.round(width * unitsPerPx),
      height: Math.round(height * unitsPerPx),
      name: `EveryScreen · ${device.name}`,
    });
  },
});

window.onmessage = async (event: MessageEvent<{ pluginMessage?: ToUI }>) => {
  const msg = event.data.pluginMessage;
  if (!msg) return;
  switch (msg.type) {
    case 'selection': {
      const bitmap = await createImageBitmap(new Blob([msg.bytes as BlobPart], { type: 'image/png' }));
      sourceWidth = msg.width;
      panel.setImage(bitmap, msg.name);
      break;
    }
    case 'selection-empty':
      // Keep a file the user chose or pasted; only clear images that came from the canvas.
      if (sourceWidth !== null) {
        sourceWidth = null;
        panel.setImage(null);
      }
      panel.notify(msg.reason);
      break;
    case 'inserted':
      panel.notify('Mockup added to the canvas.');
      break;
    case 'error':
      panel.notify(msg.message, 'error');
      break;
  }
};
