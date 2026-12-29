// The stick for a job that needs so much memory (docs/UI.md "The next step"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import type { Snapshot } from '@/worker/protocol';
import { ladderFor } from '../../shop/pickerLadder';
import type { LadderStep } from '../../shop/pickerTypes';
import { slotFor } from './fitFix';
import { goesIn } from './goesIn';

const KIB = 1024;

/** What a stick holds, in K. */
const size = (id: string): number => {
  const spec = getSpec(id);
  return spec?.kind === 'ram' ? spec.sizeBytes / KIB : 0;
};

/** The smallest stick that brings the memory to this size, on top of the ones that stay. */
export function ramOf(s: Snapshot, kib: number): LadderStep | null {
  const enough = (specId: string): boolean => {
    const slotId = slotFor(s, specId),
      rest = s.devices.filter((d) => d.kind === 'ram' && !d.burnt && d.slot !== slotId);
    return rest.reduce((sum, d) => sum + size(d.spec), size(specId)) >= kib;
  };
  return (
    ladderFor(s, 'ram')
      .filter((r) => (r.state === 'ready' || r.state === 'crate') && goesIn(s, r) && enough(r.specId))
      .toSorted((x, y) => size(x.specId) - size(y.specId) || y.tier - x.tier)[0] ?? null
  );
}
