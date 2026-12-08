/** Messages between the plugin sandbox (code.ts) and the UI iframe (ui.ts). */

export type ToUI =
  | { type: 'selection'; bytes: Uint8Array; name: string; width: number }
  | { type: 'selection-empty'; reason: string }
  | { type: 'inserted' }
  | { type: 'error'; message: string };

export type ToCode = {
  type: 'insert';
  bytes: Uint8Array;
  /** Size of the node to create, in canvas units. */
  width: number;
  height: number;
  name: string;
};
