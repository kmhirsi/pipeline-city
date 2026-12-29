// The part that earns more beside a processor that must wait, or before one (docs/UI.md "The next step"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import type { Snapshot } from '@/worker/protocol';
import { ladderFor } from '../../shop/pickerLadder';
import type { PickerKind } from '../../shop/pickerTypes';
import { tierOf } from './goesIn';
import * as partNext from './partNext';

const TWO_CORES = 'runs two jobs at once on a dual core processor';

const NVME = 2;

const isDual = (specId: string): boolean => {
  const spec = getSpec(specId);
  return spec?.kind === 'cpu' && (spec.cores ?? 1) > 1;
};

/** The lowest tier of a kind in the machine; undefined: it has none. */
function lowest(s: Snapshot, kind: PickerKind): number | undefined {
  const tiers = s.devices.filter((d) => d.kind === kind && !d.burnt).map((d) => tierOf(d.spec));
  return tiers.length === 0 ? undefined : Math.min(...tiers);
}

/** OS 1 uses the first core alone, so a better OS comes before the dual core that the player can buy. */
const wastesCores = (s: Snapshot): boolean =>
  s.os?.tier === 1 && ladderFor(s, 'cpu').some((r) => r.state === 'ready' && isDual(r.specId));

/** OS 1 leaves the second core asleep: the better OS comes before a dual core. */
export const sideFirst = (s: Snapshot, kind: PickerKind): partNext.Named | null =>
  kind === 'cpu' && wastesCores(s) ? partNext.named('os', partNext.partNow(s, 'os'), TWO_CORES) : null;

/** The parts that earn clearly more beside a processor that must wait, the best for its price first (measured: GAME.md "While the next CPU waits"). */
const SIDES: readonly { kind: PickerKind; helps: (s: Snapshot) => boolean; does?: string }[] = [
  { kind: 'ram', helps: (s) => lowest(s, 'ram') === 0 },
  { kind: 'storage', helps: (s) => s.os !== null && (lowest(s, 'storage') ?? NVME) < NVME },
  { kind: 'helper', helps: (s) => lowest(s, 'helper') === undefined },
  { kind: 'os', helps: wastesCores, does: TWO_CORES },
];

/** A part that earns clearly more now, or null: nothing in the shop helps. */
export function besideNow(s: Snapshot): partNext.Named | null {
  for (const { kind, helps, does } of SIDES) {
    const part = helps(s) ? partNext.partNow(s, kind) : null;
    if (part) {
      return partNext.named(kind, part, does);
    }
  }
  return null;
}
