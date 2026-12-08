import phoneIsland from './devices/phone-island.json';
import phoneIslandLarge from './devices/phone-island-large.json';
import phonePunchHole from './devices/phone-punch-hole.json';
import tablet11 from './devices/tablet-11.json';
import laptop14 from './devices/laptop-14.json';
import { defineDevice } from './validate';
import type { DeviceDefinition } from './types';

export type * from './types';
export { defineDevice } from './validate';

/** Built-in devices, validated once at load so a bad JSON edit fails loudly. */
export const devices: readonly DeviceDefinition[] = [
  phoneIsland,
  phoneIslandLarge,
  phonePunchHole,
  tablet11,
  laptop14,
].map(defineDevice);

export function getDevice(id: string): DeviceDefinition | undefined {
  return devices.find((d) => d.id === id);
}
