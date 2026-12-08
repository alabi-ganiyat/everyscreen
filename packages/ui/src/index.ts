/**
 * The mockup panel shared by the extension and the Figma, Framer and Canva
 * plugins: device picker, live preview and options. It is plain DOM with no
 * framework, because the hosts disagree on React versions (Framer's SDK wants
 * React 18) and none of them needs one for a panel this size.
 *
 * Each host supplies the image (tab capture, selected layer…) and decides
 * what the primary button does with the result (download, insert…).
 */
import { devices, type DeviceDefinition } from '@everyscreen/devices';
import { getFinish, measure, render, renderToBlob, type RenderOptions } from '@everyscreen/engine';

export type ImageType = 'image/png' | 'image/webp' | 'image/jpeg';

export interface ExportRequest {
  device: DeviceDefinition;
  /** Options for the full-size render, including `scale`. */
  options: RenderOptions;
  /** Output size in pixels. */
  width: number;
  height: number;
  /** Renders the mockup at full size. `quality` applies to lossy types only. */
  toBlob(type?: ImageType, quality?: number): Promise<Blob>;
  /** Small PNG preview whose longer side is at most `maxSide` px. */
  thumbnail(maxSide: number): Promise<Blob>;
}

export interface PanelOptions {
  primaryLabel: string;
  onPrimary(request: ExportRequest): Promise<void> | void;
  secondaryLabel?: string;
  onSecondary?(request: ExportRequest): Promise<void> | void;
  /** Device id to start with. */
  defaultDevice?: string;
  /** Let users choose, drop or paste a file too. Default true. */
  allowFile?: boolean;
  /** Shown in the source row when there is no image. */
  emptyHint?: string;
  /** Largest output side the host accepts; output scales down to fit. */
  maxOutputSize?: number;
  /** Called when the user supplies an image themselves (file, drop, paste). */
  onUserImage?(): void;
}

export interface PanelHandle {
  /** Replaces the screenshot. The panel takes ownership and closes the previous bitmap. */
  setImage(image: ImageBitmap | null, sourceLabel?: string): void;
  notify(message: string, tone?: 'info' | 'error'): void;
  destroy(): void;
}

const BACKGROUNDS: { label: string; value: string | null }[] = [
  { label: 'Transparent', value: null },
  { label: 'White', value: '#ffffff' },
  { label: 'Light gray', value: '#eef0f3' },
  { label: 'Ink', value: '#16181d' },
];

const CATEGORY_LABELS: Record<DeviceDefinition['category'], string> = {
  phone: 'Phones',
  tablet: 'Tablets',
  laptop: 'Laptops',
  desktop: 'Desktops',
  watch: 'Watches',
};

/** Minimal element builder. */
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {},
  ...children: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { class: cls, ...rest } = props;
  if (cls) el.className = cls;
  Object.assign(el, rest);
  for (const c of children) if (c !== null) el.append(c);
  return el;
}

export function createMockupPanel(root: HTMLElement, opts: PanelOptions): PanelHandle {
  const state = {
    device: devices.find((d) => d.id === opts.defaultDevice) ?? devices[0]!,
    finish: '',
    background: null as string | null,
    shadow: true,
    fit: 'cover' as 'cover' | 'contain',
    image: null as ImageBitmap | null,
    source: '',
    busy: false,
  };
  state.finish = getFinish(state.device).id;

  // --- Elements -----------------------------------------------------------
  const canvas = h('canvas', { class: 'es-canvas' });
  const preview = h('div', { class: 'es-preview' }, canvas);

  const deviceSelect = h('select', { class: 'es-select', ariaLabel: 'Device' });
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const d of devices) {
    let g = groups.get(d.category);
    if (!g) {
      g = h('optgroup', { label: CATEGORY_LABELS[d.category] });
      groups.set(d.category, g);
      deviceSelect.append(g);
    }
    g.append(h('option', { value: d.id, textContent: d.name }));
  }

  const swatches = h('div', { class: 'es-swatches', role: 'radiogroup', ariaLabel: 'Finish' });

  const bgSelect = h('select', { class: 'es-select', ariaLabel: 'Background' });
  BACKGROUNDS.forEach((b, i) => bgSelect.append(h('option', { value: String(i), textContent: b.label })));

  const shadowBox = h('input', { type: 'checkbox', checked: true });
  const fitButtons = (['cover', 'contain'] as const).map((f) =>
    h('button', { type: 'button', class: 'es-seg-btn', textContent: f === 'cover' ? 'Fill' : 'Fit' }),
  );

  const sourceText = h('span', { class: 'es-source-text' });
  const fileInput = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const fileButton = h('button', { type: 'button', class: 'es-btn', textContent: 'Choose file' });
  const allowFile = opts.allowFile ?? true;

  const status = h('p', { class: 'es-status', role: 'status' });
  const primary = h('button', { type: 'button', class: 'es-btn es-btn-primary', textContent: opts.primaryLabel });
  const secondary =
    opts.secondaryLabel && opts.onSecondary
      ? h('button', { type: 'button', class: 'es-btn', textContent: opts.secondaryLabel })
      : null;
  const sizeText = h('p', { class: 'es-size' });

  const field = (label: string, ...children: Node[]) =>
    h('div', { class: 'es-field' }, h('span', { class: 'es-label', textContent: label }), ...children);

  const panel = h(
    'div',
    { class: 'es-panel' },
    preview,
    h(
      'div',
      { class: 'es-controls' },
      field('Device', deviceSelect),
      field('Finish', swatches),
      h(
        'div',
        { class: 'es-row' },
        field('Background', bgSelect),
        field('Screenshot', h('div', { class: 'es-seg' }, ...fitButtons)),
      ),
      h('label', { class: 'es-check' }, shadowBox, ' Drop shadow'),
      h(
        'div',
        { class: 'es-source' },
        sourceText,
        allowFile ? fileButton : null,
        allowFile ? fileInput : null,
      ),
    ),
    h('div', { class: 'es-actions' }, status, primary, secondary, sizeText),
  );
  root.append(panel);

  // --- Rendering ----------------------------------------------------------
  const renderOptions = (): RenderOptions => ({
    finish: state.finish,
    background: state.background,
    shadow: state.shadow,
    fit: state.fit,
  });

  const exportScale = (): number => {
    const full = measure(state.device, renderOptions());
    const max = opts.maxOutputSize;
    return max ? Math.min(1, max / Math.max(full.width, full.height)) : 1;
  };

  let frame = 0;
  const draw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const o = renderOptions();
      const full = measure(state.device, o);
      const dpr = window.devicePixelRatio || 1;
      const box = preview.getBoundingClientRect();
      const scale = Math.min(1, (box.width * dpr) / full.width, (box.height * dpr) / full.height);
      const size = measure(state.device, { ...o, scale });
      canvas.width = size.width;
      canvas.height = size.height;
      render(ctx, state.device, state.image, { ...o, scale });
    });
  };

  const sync = () => {
    deviceSelect.value = state.device.id;
    swatches.replaceChildren(
      ...state.device.finishes.map((f) => {
        const b = h('button', {
          type: 'button',
          class: 'es-swatch',
          title: f.name,
          ariaLabel: f.name,
          role: 'radio',
        });
        b.setAttribute('aria-checked', String(f.id === state.finish));
        b.style.background = f.frame;
        b.onclick = () => {
          state.finish = f.id;
          sync();
        };
        return b;
      }),
    );
    fitButtons.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === (state.fit === 'cover'))));
    preview.classList.toggle('es-checker', state.background === null);
    preview.style.background = state.background ?? '';

    sourceText.textContent = state.image
      ? state.source || `${state.image.width} × ${state.image.height}`
      : (opts.emptyHint ?? 'No screenshot yet');
    sourceText.classList.toggle('es-muted', !state.image);

    const scale = exportScale();
    const out = measure(state.device, { ...renderOptions(), scale });
    sizeText.textContent = `${out.width} × ${out.height} px${scale < 1 ? ' (scaled to fit)' : ''}`;
    primary.disabled = state.busy;
    if (secondary) secondary.disabled = state.busy;
    draw();
  };

  const notify = (message: string, tone: 'info' | 'error' = 'info') => {
    status.textContent = message;
    status.dataset.tone = tone;
  };

  const request = (): ExportRequest => {
    const options = { ...renderOptions(), scale: exportScale() };
    const { width, height } = measure(state.device, options);
    const device = state.device;
    const image = state.image;
    return {
      device,
      options,
      width,
      height,
      toBlob: (type, quality) => renderToBlob(device, image, options, type, quality),
      thumbnail: (maxSide) => {
        const scale = (options.scale ?? 1) * Math.min(1, maxSide / Math.max(width, height));
        return renderToBlob(device, image, { ...options, scale });
      },
    };
  };

  const run = async (action: (r: ExportRequest) => Promise<void> | void) => {
    state.busy = true;
    notify('');
    sync();
    try {
      await action(request());
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Something went wrong.', 'error');
    } finally {
      state.busy = false;
      sync();
    }
  };

  const setImage = (image: ImageBitmap | null, sourceLabel = '') => {
    if (state.image && state.image !== image) state.image.close();
    state.image = image;
    state.source = sourceLabel;
    if (image) notify('');
    sync();
  };

  const loadFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return notify('That file is not an image.', 'error');
    try {
      setImage(await createImageBitmap(file), file.name);
      opts.onUserImage?.();
    } catch {
      notify('Could not read that image.', 'error');
    }
  };

  // --- Events -------------------------------------------------------------
  deviceSelect.onchange = () => {
    state.device = devices.find((d) => d.id === deviceSelect.value) ?? state.device;
    state.finish = getFinish(state.device, state.finish).id;
    sync();
  };
  bgSelect.onchange = () => {
    state.background = BACKGROUNDS[Number(bgSelect.value)]?.value ?? null;
    sync();
  };
  shadowBox.onchange = () => {
    state.shadow = shadowBox.checked;
    sync();
  };
  fitButtons.forEach((b, i) => {
    b.onclick = () => {
      state.fit = i === 0 ? 'cover' : 'contain';
      sync();
    };
  });
  primary.onclick = () => void run(opts.onPrimary);
  if (secondary && opts.onSecondary) secondary.onclick = () => void run(opts.onSecondary!);

  const cleanups: (() => void)[] = [];
  if (allowFile) {
    fileButton.onclick = () => fileInput.click();
    fileInput.onchange = () => {
      void loadFile(fileInput.files?.[0]);
      fileInput.value = '';
    };
    panel.ondragover = (e) => {
      e.preventDefault();
      panel.classList.add('es-dragging');
    };
    panel.ondragleave = () => panel.classList.remove('es-dragging');
    panel.ondrop = (e) => {
      e.preventDefault();
      panel.classList.remove('es-dragging');
      void loadFile(e.dataTransfer?.files[0]);
    };
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
      if (item) void loadFile(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    cleanups.push(() => window.removeEventListener('paste', onPaste));
  }

  const resize = new ResizeObserver(draw);
  resize.observe(preview);
  cleanups.push(() => resize.disconnect());

  sync();

  return {
    setImage,
    notify,
    destroy() {
      cleanups.forEach((c) => c());
      cancelAnimationFrame(frame);
      state.image?.close();
      panel.remove();
    },
  };
}

/** Saves a blob as a file via a temporary link. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image'));
    reader.readAsDataURL(blob);
  });
}
