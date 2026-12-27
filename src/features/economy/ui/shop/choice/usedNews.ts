// A second-hand part says once that its end is near, with a way to the shop (`board/sim/usedParts.ts`).
import { effect } from '@preact/signals';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import type { Hint } from '@/core/ui/logicHints';
import { tellTrouble } from '@/core/ui/toastState';
import { usedName } from '@/features/board/sim/alerts/used';
import { getSpec } from '@/features/board/sim/specs';
import { isLate, minutesOf } from '@/features/board/sim/usedParts';
import type { Snapshot } from '@/worker/game/game';

const told = new Set<string>();

/** The messages of the parts that still work and have few minutes left. `machine`: the one that the snapshot is of. */
export const usedHints = (s: Pick<Snapshot, 'devices'>, machine: number): Hint[] =>
  s.devices.flatMap((d) =>
    d.burnt || d.used === undefined || !isLate(d.used) || d.used.ticks === 0
      ? []
      : [
          {
            id: `used:${machine}:${d.id}:${d.spec}`,
            text: `${usedName(d)} has ${minutesOf(d.used.ticks)} minutes left. Then it runs at half speed.`,
            shop: getSpec(d.spec)?.used?.of ?? d.spec,
          },
        ],
  );

effect(() => {
  const s = snapshot.value;
  if (!s) {
    told.clear();
    return;
  }
  for (const hint of usedHints(s, machinesView.peek().inView).filter((h) => !told.has(h.id))) {
    told.add(hint.id);
    tellTrouble(hint);
  }
});
