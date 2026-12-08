/**
 * Rounded rectangles with smooth ("continuous") corners.
 *
 * A circular corner jumps from zero curvature on the straight edge to full
 * curvature at the start of the arc, which the eye reads as a slight kink.
 * Smooth corners ease in: a cubic Bézier, then a shorter circular arc, then a
 * mirrored Bézier. `smoothing` 0 is an ordinary circular corner; 0.6 is close
 * to the corners of modern phone hardware; 1 has no circular part at all.
 *
 * The geometry follows the corner-smoothing construction Figma published
 * ("Desperately seeking squircles", 2018).
 */

/** Any context with the path methods we need (page canvas, OffscreenCanvas, Path2D). */
export interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, start: number, end: number, anticlockwise?: boolean): void;
  closePath(): void;
}

export type Radii = number | [tl: number, tr: number, br: number, bl: number];

interface CornerParams {
  /** Distance from the corner point along each edge where the curve starts. */
  p: number;
  a: number;
  b: number;
  c: number;
  d: number;
  radius: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

function cornerParams(radius: number, smoothing: number, budget: number): CornerParams {
  const r = Math.min(Math.max(0, radius), budget);
  if (r === 0) return { p: 0, a: 0, b: 0, c: 0, d: 0, radius: 0 };

  // Smoothing makes the corner reach further along each edge (p = (1 + s) * r).
  // When the shape is too small for that, reduce smoothing rather than the radius.
  const s = Math.min(Math.max(0, smoothing), budget / r - 1);
  const p = Math.min((1 + s) * r, budget);

  const arcMeasure = 90 * (1 - s);
  const arcSectionLength = Math.sin(rad(arcMeasure / 2)) * r * Math.SQRT2;
  const angleAlpha = (90 - arcMeasure) / 2;
  const p3ToP4 = r * Math.tan(rad(angleAlpha / 2));
  const angleBeta = 45 * s;
  const c = p3ToP4 * Math.cos(rad(angleBeta));
  const d = c * Math.tan(rad(angleBeta));
  const b = (p - arcSectionLength - c - d) / 3;
  return { p, a: 2 * b, b, c, d, radius: r };
}

/**
 * Corners in clockwise order. `u` points along the incoming edge toward the
 * corner, `v` along the outgoing edge away from it (y grows downward).
 */
const CORNERS = [
  { u: [1, 0], v: [0, 1] }, // top-right
  { u: [0, 1], v: [-1, 0] }, // bottom-right
  { u: [-1, 0], v: [0, -1] }, // bottom-left
  { u: [0, -1], v: [1, 0] }, // top-left
] as const;

/**
 * Adds a closed smooth rounded-rect subpath. Call ctx.beginPath() first if needed.
 * Radii larger than half the shorter side are clamped.
 */
export function smoothRectPath(
  ctx: PathSink,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: Radii,
  smoothing: number,
): void {
  const budget = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = typeof radii === 'number' ? [radii, radii, radii, radii] : radii;
  const params = [tr, br, bl, tl].map((r) => cornerParams(r, smoothing, budget));
  const points = [
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
    [x, y],
  ] as const;

  // Start where the top-left corner ends, on the top edge.
  ctx.moveTo(x + params[3]!.p, y);

  CORNERS.forEach(({ u, v }, i) => {
    const [cx, cy] = points[i]!;
    const { p, a, b, c, d, radius } = params[i]!;
    // Local corner coordinates: m along u (negative = before the corner), n along v.
    const at = (m: number, n: number): [number, number] => [cx + m * u[0] + n * v[0], cy + m * u[1] + n * v[1]];

    ctx.lineTo(...at(-p, 0));
    if (radius === 0) return;

    // Ease-in curve, from the edge to the start of the arc.
    ctx.bezierCurveTo(...at(-p + a, 0), ...at(-p + a + b, 0), ...at(-p + a + b + c, d));

    // Circular middle section; the curve is mirrored across the corner diagonal,
    // so the arc ends at the mirror image of where it started.
    const [ox, oy] = at(-radius, radius);
    const [sx, sy] = at(-p + a + b + c, d);
    const [ex, ey] = at(-d, p - a - b - c);
    ctx.arc(ox, oy, radius, Math.atan2(sy - oy, sx - ox), Math.atan2(ey - oy, ex - ox), false);

    // Ease-out curve onto the next edge.
    ctx.bezierCurveTo(...at(0, p - a - b), ...at(0, p - a), ...at(0, p));
  });

  ctx.closePath();
}
