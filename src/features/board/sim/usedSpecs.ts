// The second-hand parts (maker tsugi, docs/BRAND_CHOICE.md "tsugi"): the standard line's own part, one or two levels early and for less than half of its price. It does
// all that the new one does until it is worn out (`usedParts.ts`). BALANCE IS A PLACEHOLDER, to be tuned by playing.

import { CARD_SPECS } from './cardSpecs';
import { CPU_SPECS } from './cpuSpecs';
import type { DeviceSpec } from './specTypes';
import { STORAGE_SPECS } from './storageNicSpecs';

/** Ticks with power that a part works after it is bought: 80 and 120 minutes of game time, 20 and 30 at 1x. */
const SHORT = 4800,
  LONG = 7200;

function secondHand(
  id: string,
  own: Pick<DeviceSpec, 'name' | 'price'> & Required<Pick<DeviceSpec, 'used'>>,
): DeviceSpec {
  const spec = [...CPU_SPECS, ...STORAGE_SPECS, ...CARD_SPECS].find((s) => s.id === own.used.of);
  if (spec === undefined) {
    throw new Error(`no part "${own.used.of}" to sell second-hand`);
  }
  return { ...spec, ...own, id, maker: 'tsugi' };
}

export const USED_SPECS: DeviceSpec[] = [
  secondHand('cpu3u', {
    name: 'Used Tiny-5F2 (2-wide in-order)',
    price: 5400,
    used: { of: 'cpu3', ticks: LONG },
  }),
  secondHand('nvme2u', { name: 'Used NVMe 128K', price: 1900, used: { of: 'nvme2', ticks: SHORT } }),
  secondHand('gpu2u', { name: 'Used GPU 16 lanes', price: 12_000, used: { of: 'gpu2', ticks: SHORT } }),
];
