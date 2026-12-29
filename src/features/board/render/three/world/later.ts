// The programs of all that may come later: the parts' (`part-kit.ts`), the far PCs' (`far/ahead.ts`) and the airflow lens's (`air/kit.ts`). They link while the player looks at the menu or plays, a
// little a frame, so the first picture does not wait for them (docs/render/load.md). The parts' not at Low, which draws cheaper materials, made once the parts stand.
import { ProgramGate } from '@/core/render/three/linkwait';
import { spareTime } from '@/core/render/three/spare';
import { airPrograms } from '../air/kit';
import { farPrograms } from '../far/ahead';
import { kitSteps } from './part-kit';
import { buildsAside } from './pcs';
import type { World } from './world';

/** What a frame may take for them (ms). */
const LATER_MS = 4;

export const laterPrograms = ({ held, stage }: World): ProgramGate =>
  new ProgramGate(
    () => [],
    function* more(add): Generator<void> {
      if (held.machine && held.cheaps.size === 0) {
        yield* kitSteps(stage, held.machine, add);
        add(farPrograms(stage));
        yield;
      }
      add(airPrograms(stage));
    },
    LATER_MS,
  );

/** One frame of them, once the room shows and nothing else is built. */
export function laterStep({ held, clock }: World): void {
  if (held.later && clock.revealed && !held.linking && !buildsAside(held) && spareTime() && held.later.ready()) {
    held.later = null;
  }
}
