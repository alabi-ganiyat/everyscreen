import { prepareDesignEditor } from '@canva/intents/design';
import { addElementAtCursor, addElementAtPoint, getCurrentPageContext, selection } from '@canva/design';
import { getTemporaryUrl, upload, type ImageRef } from '@canva/asset';
import { features } from '@canva/platform';
import { blobToDataUrl, createMockupPanel, type ExportRequest } from '@everyscreen/ui';
import css from '@everyscreen/ui/panel.css?inline';

/** Canva rejects data URLs longer than this (10 × 1024 × 1024 characters). */
const MAX_DATA_URL = 10 * 1024 * 1024;

/** Uploads the mockup as a private asset. Falls back to WebP if the PNG is too big to send. */
async function uploadMockup(req: ExportRequest): Promise<ImageRef> {
  let mimeType: 'image/png' | 'image/webp' = 'image/png';
  let url = await blobToDataUrl(await req.toBlob('image/png'));
  if (url.length > MAX_DATA_URL) {
    mimeType = 'image/webp';
    url = await blobToDataUrl(await req.toBlob('image/webp', 0.92));
  }
  if (url.length > MAX_DATA_URL) throw new Error('This mockup is too large for Canva. Try a smaller device.');

  const asset = await upload({
    type: 'image',
    mimeType,
    url,
    thumbnailUrl: await blobToDataUrl(await req.thumbnail(400)),
    width: req.width,
    height: req.height,
    name: `EveryScreen ${req.device.name}`,
    aiDisclosure: 'none',
  });
  return asset.ref;
}

/** Fixed-size designs take a position; responsive ones (docs, whiteboards) insert at the cursor. */
async function insert(ref: ImageRef, req: ExportRequest) {
  const altText = { text: `${req.device.name} mockup`, decorative: false };
  if (features.isSupported(addElementAtPoint)) {
    const page = (await getCurrentPageContext()).dimensions;
    const width = page ? page.width * 0.5 : 400;
    const height = (width * req.height) / req.width;
    await addElementAtPoint({
      type: 'image',
      ref,
      altText,
      width,
      top: page ? (page.height - height) / 2 : 0,
      left: page ? (page.width - width) / 2 : 0,
    });
  } else if (features.isSupported(addElementAtCursor)) {
    await addElementAtCursor({ type: 'image', ref, altText });
  } else {
    throw new Error('Images can’t be added to this design.');
  }
}

function render() {
  const style = document.createElement('style');
  style.textContent = `${css}\nhtml,body{margin:0;height:100%}#root{height:100%}`;
  document.head.append(style);

  const root = document.getElementById('root') ?? document.body.appendChild(document.createElement('div'));
  const panel = createMockupPanel(root, {
    primaryLabel: 'Add to design',
    emptyHint: 'Select an image in your design',
    async onPrimary(req) {
      panel.notify('Uploading…');
      await insert(await uploadMockup(req), req);
      panel.notify('Mockup added to your design.');
    },
  });

  // Use the selected image as the screenshot. Latest selection wins.
  let request = 0;
  selection.registerOnChange({
    scope: 'image',
    async onChange(event) {
      const id = ++request;
      if (event.count === 0) return;
      try {
        const ref = (await event.read()).contents[0]?.ref;
        if (!ref) return;
        const { url } = await getTemporaryUrl({ type: 'image', ref });
        const bitmap = await createImageBitmap(await (await fetch(url)).blob());
        if (id === request) panel.setImage(bitmap, 'Selected image');
        else bitmap.close();
      } catch {
        if (id === request) panel.notify('Couldn’t load the selected image.', 'error');
      }
    },
  });
}

prepareDesignEditor({ render });
