import type { ToCode, ToUI } from './messages';

/** Figma rejects images over 4096 px per side. */
const MAX_IMAGE_SIDE = 4096;

figma.showUI(__html__, { width: 320, height: 640, themeColors: true });

const post = (msg: ToUI) => figma.ui.postMessage(msg);

let request = 0;
let source: SceneNode | null = null;

/** Exports the single selected layer as PNG so the UI can put it in a device. */
async function sendSelection() {
  const id = ++request;
  const selection = figma.currentPage.selection;
  const node = selection.length === 1 ? selection[0]! : null;
  if (!node || !('exportAsync' in node) || node.width === 0 || node.height === 0) {
    source = null;
    post({ type: 'selection-empty', reason: selection.length > 1 ? 'Select one layer' : 'Select a frame or image' });
    return;
  }
  // Export near phone pixel density (3×) without exceeding Figma's limits.
  const scale = Math.min(3, MAX_IMAGE_SIDE / Math.max(node.width, node.height));
  try {
    const bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: scale } });
    if (id !== request) return; // selection changed while exporting
    source = node;
    post({ type: 'selection', bytes, name: node.name, width: node.width });
  } catch (e) {
    if (id === request) post({ type: 'error', message: `Couldn’t export “${node.name}”.` });
  }
}

figma.on('selectionchange', () => void sendSelection());
void sendSelection();

figma.ui.onmessage = (msg: ToCode) => {
  if (msg.type !== 'insert') return;
  try {
    const image = figma.createImage(msg.bytes);
    const rect = figma.createRectangle();
    rect.name = msg.name;
    rect.resize(msg.width, msg.height);
    rect.fills = [{ type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' }];

    // Place it to the right of the source layer, or at the viewport center.
    const box = source && !source.removed ? source.absoluteBoundingBox : null;
    if (box) {
      rect.x = box.x + box.width + 80;
      rect.y = box.y + box.height / 2 - msg.height / 2;
    } else {
      rect.x = figma.viewport.center.x - msg.width / 2;
      rect.y = figma.viewport.center.y - msg.height / 2;
    }
    figma.currentPage.appendChild(rect);
    figma.currentPage.selection = [rect];
    figma.viewport.scrollAndZoomIntoView([rect]);
    post({ type: 'inserted' });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : 'Couldn’t insert the mockup.' });
  }
};
