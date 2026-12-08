/**
 * Device definitions are pure data. Every length is in *screen pixels* at the
 * device's native resolution, so rendering at scale 1 places a screenshot
 * pixel-for-pixel with no resampling.
 */

export type DeviceCategory = 'phone' | 'tablet' | 'laptop' | 'desktop' | 'watch';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Screen {
  width: number;
  height: number;
  /** Corner radius of the visible display area. */
  radius: number;
}

export interface Frame {
  /** Width of the outer band (metal/plastic edge) around the bezel. */
  thickness: number;
  /** Outer corner radius of the whole body. */
  radius: number;
}

export type Cutout =
  /** Pill-shaped cutout centered horizontally, `top` px below the screen's top edge. */
  | { shape: 'pill'; width: number; height: number; top: number }
  /** Circular punch-hole centered horizontally, `top` px below the screen's top edge. */
  | { shape: 'circle'; diameter: number; top: number };

export interface Button {
  side: 'top' | 'right' | 'bottom' | 'left';
  /** Distance from the body's top edge (left/right sides) or left edge (top/bottom). */
  offset: number;
  length: number;
  /** How far the button sticks out from the body. */
  depth: number;
}

/** Keyboard deck drawn below the lid, for laptops. */
export interface Base {
  height: number;
  /** How far the base extends past the lid on each side. */
  overhang: number;
  /** Size of the thumb scoop at the top center of the base. */
  scoopWidth: number;
  scoopDepth: number;
}

export interface Finish {
  id: string;
  name: string;
  frame: string;
  bezel: string;
  buttons?: string;
  base?: string;
}

export interface DeviceDefinition {
  id: string;
  name: string;
  category: DeviceCategory;
  screen: Screen;
  bezel: Insets;
  frame: Frame;
  cutout?: Cutout;
  buttons?: Button[];
  base?: Base;
  /**
   * How gradually corners curve, 0 (plain circular arcs) to 1. Applies to the
   * body, bezel and screen. Omit to use the engine default (0.6).
   */
  cornerSmoothing?: number;
  /** The first finish is the default. */
  finishes: Finish[];
}
