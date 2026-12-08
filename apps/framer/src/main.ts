import { framer } from '@framer/plugin';
import { createMockupPanel } from '@everyscreen/ui';
import './main.css';

/**
 * canvas mode: put the selected image (or a file) in a device and add it to the canvas.
 * editImage mode (opened from an image's fill): replace that image with the mockup.
 */
const editing = framer.mode === 'editImage';

void framer.showUI({ position: 'top right', width: 300, height: 600, minHeight: 480, resizable: 'height' });

const panel = createMockupPanel(document.getElementById('root')!, {
  primaryLabel: editing ? 'Replace image' : 'Add to canvas',
  emptyHint: 'Select an image layer',
  async onPrimary({ device, toBlob }) {
    const file = new File([await toBlob()], `EveryScreen ${device.name}.png`, { type: 'image/png' });
    if (editing) {
      await framer.setImage(file);
      framer.closePlugin('Mockup applied');
    } else {
      if (!framer.isAllowedTo('addImage')) throw new Error('You don’t have permission to add images here.');
      await framer.addImage(file);
      framer.notify('Mockup added', { variant: 'success' });
    }
  },
});

/** Latest selection wins; earlier bitmap loads that finish late are dropped. */
let request = 0;
framer.subscribeToImage(async (image) => {
  const id = ++request;
  if (!image) return;
  try {
    const bitmap = await image.loadBitmap();
    if (id === request) panel.setImage(bitmap, image.altText || 'Selected image');
    else bitmap.close();
  } catch {
    if (id === request) panel.notify('Couldn’t load the selected image.', 'error');
  }
});
