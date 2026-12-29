// Does a part of the shop work in this machine as it is? (docs/UI.md "The next step") Pure.
import { caseFor, getSpec } from '@/features/board/sim/specs';
import { NET } from '@/features/network/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import type { Snapshot } from '@/worker/protocol';
import { fits } from '../../shop/choice/fit';
import type { LadderStep } from '../../shop/pickerTypes';

export const tierOf = (spec: string): number => getSpec(spec)?.tier ?? 0;

/** Parts that the player can put in now. */
export const HAVE: ReadonlySet<LadderStep['state']> = new Set(['installed', 'ready', 'crate']);

const BOARD = /^board(?<tier>\d+)$/u;

/** The board goes into the case, the system finds its memory and its drive, and a part finds its place, its power and its leads. */
export function goesIn(s: Snapshot, { specId, warn, state, invId }: LadderStep): boolean {
  if (state === 'installed') {
    return true;
  }
  // (an OS in place of another one goes in by the "Set up" sheet)
  const isSystem = getOsSpec(specId) !== undefined;
  if (state === 'crate' && !isSystem && s.inventory.find((i) => i.id === invId)?.installable !== true) {
    return false;
  }
  const tier = BOARD.exec(specId)?.groups?.['tier'];
  if (tier !== undefined) {
    return s.caseTier >= caseFor(Number(tier));
  }
  if (isSystem && s.storage.length === 0) {
    return false;
  }
  // (a used part is no step: it wears out before it has paid)
  return warn === undefined && getSpec(specId)?.used === undefined && fits(s, specId);
}

/** Is this much memory enough for the OS that is installed, and for the network? */
export const osHas = ({ os }: Snapshot, bytes: number): boolean =>
  bytes >= Math.max(1, os === null ? 0 : NET.minRamBytes, getOsSpec(os?.spec ?? '')?.minRamBytes ?? 0);
