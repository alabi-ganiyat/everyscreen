import { createMockupPanel, downloadBlob } from '@everyscreen/ui';
import './popup.css';

// Tabs are desktop-shaped, so start on the laptop frame.
const panel = createMockupPanel(document.getElementById('root')!, {
  primaryLabel: 'Download PNG',
  defaultDevice: 'laptop-14',
  emptyHint: 'This tab can’t be captured',
  async onPrimary({ device, toBlob }) {
    downloadBlob(await toBlob(), `everyscreen-${device.id}.png`);
  },
});

/**
 * Clicking the toolbar button grants activeTab, which allows one capture of
 * the visible area. Browser pages (chrome://, the Web Store) refuse capture;
 * the user can still choose or paste a file.
 */
async function captureTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const dataUrl = await chrome.tabs.captureVisibleTab({ format: 'png' });
    const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
    panel.setImage(bitmap, tab?.title ? `Tab: ${tab.title}` : 'Current tab');
  } catch {
    panel.notify('This page can’t be captured. Choose or paste an image instead.');
  }
}

void captureTab();
