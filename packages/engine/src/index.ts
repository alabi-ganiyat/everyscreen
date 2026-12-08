import type { DeviceDefinition, Finish } from '@everyscreen/devices';
import { smoothRectPath, type Radii } from './squircle';

export { smoothRectPath, type PathSink, type Radii } from './squircle';

/** Corner smoothing used when a device doesn't set `cornerSmoothing`. Close to modern phone hardware. */
export const DEFAULT_CORNER_SMOOTHING = 0.6;

/**
 * Any 2D context: CanvasRenderingContext2D (page) or
 * OffscreenCanvasRenderingContext2D (worker, plugin sandbox). Omitting
 * `canvas` lets both types match, because they differ only in that field.
 */
export type Canvas2D = Omit<OffscreenCanvasRenderingContext2D, 'canvas'>;

/** Any drawable with known pixel size: ImageBitmap, OffscreenCanvas, HTMLImageElement, HTMLCanvasElement. */
export type ScreenImage = CanvasImageSource & { readonly width: number; readonly height: number };

export interface RenderOptions {
  /** Finish id; defaults to the device's first finish. */
  finish?: string;
  /** Output pixels per device pixel. 1 = native screen resolution. Default 1. */
  scale?: number;
  /** Empty space around the device, in device pixels. Defaults to 8% of the body size when shadow is on, else 0. */
  padding?: number;
  /** CSS color for the background; null or omitted leaves it transparent. */
  background?: string | null;
  /** Soft drop shadow under the device. Default true. */
  shadow?: boolean;
  /** How the screenshot fills the screen. Default 'cover'. */
  fit?: 'cover' | 'contain';
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Geometry in device pixels, plus the final canvas size in output pixels. */
export interface Layout {
  width: number;
  height: number;
  scale: number;
  body: Rect;
  bezel: Rect;
  screen: Rect;
  base: Rect | null;
}

export function layout(device: DeviceDefinition, options: RenderOptions = {}): Layout {
  const scale = options.scale ?? 1;
  const shadow = options.shadow ?? true;
  const { screen, bezel, frame } = device;
  const t = frame.thickness;

  const bodyW = screen.width + bezel.left + bezel.right + 2 * t;
  const bodyH = screen.height + bezel.top + bezel.bottom + 2 * t;
  const pad = options.padding ?? (shadow ? Math.round(Math.max(bodyW, bodyH) * 0.08) : 0);

  // Space needed outside the body for buttons and the laptop base.
  const ext = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const b of device.buttons ?? []) ext[b.side] = Math.max(ext[b.side], b.depth);
  if (device.base) {
    ext.left = Math.max(ext.left, device.base.overhang);
    ext.right = Math.max(ext.right, device.base.overhang);
    ext.bottom = Math.max(ext.bottom, device.base.height);
  }

  const body: Rect = { x: pad + ext.left, y: pad + ext.top, w: bodyW, h: bodyH };
  const bezelRect: Rect = { x: body.x + t, y: body.y + t, w: bodyW - 2 * t, h: bodyH - 2 * t };
  const screenRect: Rect = {
    x: bezelRect.x + bezel.left,
    y: bezelRect.y + bezel.top,
    w: screen.width,
    h: screen.height,
  };
  const base = device.base
    ? {
        x: body.x - device.base.overhang,
        y: body.y + bodyH,
        w: bodyW + 2 * device.base.overhang,
        h: device.base.height,
      }
    : null;

  return {
    width: Math.round((bodyW + ext.left + ext.right + 2 * pad) * scale),
    height: Math.round((bodyH + ext.top + ext.bottom + 2 * pad) * scale),
    scale,
    body,
    bezel: bezelRect,
    screen: screenRect,
    base,
  };
}

/** Output size in pixels for these options; use it to size the canvas before calling render(). */
export function measure(device: DeviceDefinition, options: RenderOptions = {}): { width: number; height: number } {
  const { width, height } = layout(device, options);
  return { width, height };
}

export function getFinish(device: DeviceDefinition, id?: string): Finish {
  const finish = device.finishes.find((f) => f.id === id) ?? device.finishes[0];
  if (!finish) throw new Error(`Device ${device.id} has no finishes`);
  return finish;
}

/**
 * Draws the device (and screenshot, if given) into ctx, starting at the origin.
 * The canvas must be at least measure(device, options) in size.
 */
export function render(
  ctx: Canvas2D,
  device: DeviceDefinition,
  image: ScreenImage | null,
  options: RenderOptions = {},
): void {
  const L = layout(device, options);
  const s = L.scale;
  const finish = getFinish(device, options.finish);
  const { body, bezel, screen, base } = L;
  const frameR = device.frame.radius;
  const k = device.cornerSmoothing ?? DEFAULT_CORNER_SMOOTHING;

  ctx.save();
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, L.width / s, L.height / s);

  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, L.width / s, L.height / s);
  }

  // Shadow pass: fill the silhouette with a shadow once, then draw details on top without one.
  // shadowBlur/offset ignore the transform, so they are given in output pixels.
  if (options.shadow ?? true) {
    const size = Math.max(body.w, body.h) * s;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
    ctx.shadowBlur = size * 0.035;
    ctx.shadowOffsetY = size * 0.012;
    ctx.fillStyle = finish.frame;
    roundRect(ctx, body, frameR, k);
    ctx.fill();
    if (base) {
      roundRect(ctx, base, baseRadii(base), k);
      ctx.fill();
    }
    ctx.restore();
  }

  // Buttons sit behind the body; each rect extends inward so only `depth` shows.
  ctx.fillStyle = finish.buttons ?? finish.frame;
  for (const b of device.buttons ?? []) {
    roundRect(ctx, buttonRect(body, b), b.depth * 0.6, k);
    ctx.fill();
  }

  // Body with a diagonal sheen so flat colors read as a solid object.
  roundRect(ctx, body, frameR, k);
  ctx.fillStyle = finish.frame;
  ctx.fill();
  const sheen = ctx.createLinearGradient(body.x, body.y, body.x + body.w, body.y + body.h);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = sheen;
  ctx.fill();

  roundRect(ctx, bezel, Math.max(0, frameR - device.frame.thickness), k);
  ctx.fillStyle = finish.bezel;
  ctx.fill();

  // Screen content, clipped to the display shape.
  ctx.save();
  roundRect(ctx, screen, device.screen.radius, k);
  ctx.clip();
  if (image) {
    ctx.fillStyle = '#000';
    ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
    drawFitted(ctx, image, screen, options.fit ?? 'cover');
  } else {
    const g = ctx.createLinearGradient(screen.x, screen.y, screen.x, screen.y + screen.h);
    g.addColorStop(0, '#2a2d34');
    g.addColorStop(1, '#14161a');
    ctx.fillStyle = g;
    ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
  }
  ctx.restore();

  drawCutout(ctx, device, screen);
  if (base && device.base) drawBase(ctx, base, device.base.scoopWidth, device.base.scoopDepth, finish, k);

  ctx.restore();
}

/** Renders off-screen and encodes the result. Needs OffscreenCanvas (all current browsers, workers, plugin iframes). */
export async function renderToBlob(
  device: DeviceDefinition,
  image: ScreenImage | null,
  options: RenderOptions = {},
  type: 'image/png' | 'image/webp' | 'image/jpeg' = 'image/png',
  /** 0–1, for lossy types only. */
  quality?: number,
): Promise<Blob> {
  const { width, height } = measure(device, options);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  render(ctx, device, image, options);
  return canvas.convertToBlob(quality === undefined ? { type } : { type, quality });
}

// ---------------------------------------------------------------------------

/** Smooth-corner rounded rect; begins a new path. */
function roundRect(ctx: Canvas2D, r: Rect, radii: Radii, smoothing: number): void {
  ctx.beginPath();
  smoothRectPath(ctx, r.x, r.y, r.w, r.h, radii, smoothing);
}

function buttonRect(body: Rect, b: NonNullable<DeviceDefinition['buttons']>[number]): Rect {
  const d = b.depth;
  switch (b.side) {
    case 'left':
      return { x: body.x - d, y: body.y + b.offset, w: d * 2, h: b.length };
    case 'right':
      return { x: body.x + body.w - d, y: body.y + b.offset, w: d * 2, h: b.length };
    case 'top':
      return { x: body.x + b.offset, y: body.y - d, w: b.length, h: d * 2 };
    case 'bottom':
      return { x: body.x + b.offset, y: body.y + body.h - d, w: b.length, h: d * 2 };
  }
}

function drawFitted(ctx: Canvas2D, image: ScreenImage, box: Rect, fit: 'cover' | 'contain'): void {
  const k =
    fit === 'cover'
      ? Math.max(box.w / image.width, box.h / image.height)
      : Math.min(box.w / image.width, box.h / image.height);
  const w = image.width * k;
  const h = image.height * k;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
}

function drawCutout(ctx: Canvas2D, device: DeviceDefinition, screen: Rect): void {
  const c = device.cutout;
  if (!c) return;
  const cx = screen.x + screen.w / 2;
  ctx.fillStyle = '#000';
  if (c.shape === 'pill') {
    const r: Rect = { x: cx - c.width / 2, y: screen.y + c.top, w: c.width, h: c.height };
    roundRect(ctx, r, c.height / 2, 0);
    ctx.fill();
    lens(ctx, r.x + r.w - c.height / 2, r.y + c.height / 2, c.height * 0.2);
  } else {
    const radius = c.diameter / 2;
    const cy = screen.y + c.top + radius;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    lens(ctx, cx, cy, radius * 0.45);
  }
}

/** Faint camera lens so cutouts don't read as flat holes. */
function lens(ctx: Canvas2D, x: number, y: number, r: number): void {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  g.addColorStop(0, '#2b3445');
  g.addColorStop(1, '#0a0c12');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function baseRadii(base: Rect): Radii {
  return [base.h * 0.12, base.h * 0.12, base.h * 0.5, base.h * 0.5];
}

function drawBase(ctx: Canvas2D, base: Rect, scoopW: number, scoopD: number, finish: Finish, k: number): void {
  roundRect(ctx, base, baseRadii(base), k);
  ctx.fillStyle = finish.base ?? finish.frame;
  ctx.fill();
  const g = ctx.createLinearGradient(0, base.y, 0, base.y + base.h);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  g.addColorStop(0.35, 'rgba(255, 255, 255, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
  ctx.fillStyle = g;
  ctx.fill();

  if (scoopW > 0 && scoopD > 0) {
    roundRect(ctx, { x: base.x + (base.w - scoopW) / 2, y: base.y, w: scoopW, h: scoopD }, [0, 0, scoopD, scoopD], k);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fill();
  }
}
