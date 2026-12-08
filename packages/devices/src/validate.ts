import type { DeviceCategory, DeviceDefinition } from './types';

const CATEGORIES: readonly DeviceCategory[] = ['phone', 'tablet', 'laptop', 'desktop', 'watch'];
const SIDES = ['top', 'right', 'bottom', 'left'] as const;

type Obj = Record<string, unknown>;

class DeviceError extends Error {
  constructor(path: string, message: string) {
    super(`Invalid device definition at ${path}: ${message}`);
    this.name = 'DeviceError';
  }
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new DeviceError(path, 'expected object');
  return v as Obj;
}

function num(o: Obj, key: string, path: string, min = 0): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min) {
    throw new DeviceError(`${path}.${key}`, `expected number >= ${min}`);
  }
  return v;
}

function str(o: Obj, key: string, path: string): string {
  const v = o[key];
  if (typeof v !== 'string' || v.length === 0) throw new DeviceError(`${path}.${key}`, 'expected non-empty string');
  return v;
}

/**
 * Checks untrusted JSON (bundled files, user uploads, community submissions)
 * and returns it typed. Throws a DeviceError naming the first bad field.
 */
export function defineDevice(input: unknown): DeviceDefinition {
  const d = obj(input, 'device');
  const id = str(d, 'id', 'device');
  const p = id;
  str(d, 'name', p);

  const category = d.category;
  if (!CATEGORIES.includes(category as DeviceCategory)) {
    throw new DeviceError(`${p}.category`, `expected one of ${CATEGORIES.join(', ')}`);
  }

  const screen = obj(d.screen, `${p}.screen`);
  num(screen, 'width', `${p}.screen`, 1);
  num(screen, 'height', `${p}.screen`, 1);
  num(screen, 'radius', `${p}.screen`);

  const bezel = obj(d.bezel, `${p}.bezel`);
  for (const side of SIDES) num(bezel, side, `${p}.bezel`);

  const frame = obj(d.frame, `${p}.frame`);
  num(frame, 'thickness', `${p}.frame`);
  num(frame, 'radius', `${p}.frame`);

  if (d.cutout !== undefined) {
    const c = obj(d.cutout, `${p}.cutout`);
    if (c.shape === 'pill') {
      num(c, 'width', `${p}.cutout`, 1);
      num(c, 'height', `${p}.cutout`, 1);
    } else if (c.shape === 'circle') {
      num(c, 'diameter', `${p}.cutout`, 1);
    } else {
      throw new DeviceError(`${p}.cutout.shape`, "expected 'pill' or 'circle'");
    }
    num(c, 'top', `${p}.cutout`);
  }

  if (d.buttons !== undefined) {
    if (!Array.isArray(d.buttons)) throw new DeviceError(`${p}.buttons`, 'expected array');
    d.buttons.forEach((b, i) => {
      const bp = `${p}.buttons[${i}]`;
      const button = obj(b, bp);
      if (!SIDES.includes(button.side as (typeof SIDES)[number])) {
        throw new DeviceError(`${bp}.side`, `expected one of ${SIDES.join(', ')}`);
      }
      num(button, 'offset', bp);
      num(button, 'length', bp, 1);
      num(button, 'depth', bp, 1);
    });
  }

  if (d.base !== undefined) {
    const base = obj(d.base, `${p}.base`);
    for (const k of ['height', 'overhang', 'scoopWidth', 'scoopDepth']) num(base, k, `${p}.base`);
  }

  if (d.cornerSmoothing !== undefined) {
    const k = num(d, 'cornerSmoothing', p);
    if (k > 1) throw new DeviceError(`${p}.cornerSmoothing`, 'expected number between 0 and 1');
  }

  if (!Array.isArray(d.finishes) || d.finishes.length === 0) {
    throw new DeviceError(`${p}.finishes`, 'expected at least one finish');
  }
  d.finishes.forEach((f, i) => {
    const fp = `${p}.finishes[${i}]`;
    const finish = obj(f, fp);
    for (const k of ['id', 'name', 'frame', 'bezel']) str(finish, k, fp);
  });

  return d as unknown as DeviceDefinition;
}
