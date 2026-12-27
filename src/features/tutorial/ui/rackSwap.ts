// Which part of a server the player should change, as its management controller tells it: a dead one first, then one that dies soon. Only the parts that are
// changed while the server runs (the card in rackGuide.ts is about them). Pure.

import type { Snapshot } from '@/worker/protocol';

type Controllers = NonNullable<Snapshot['rackNet']>['controllers'];
type Sensors = NonNullable<Controllers[number]['sensors']>;

/** Memory is not changed while the server runs. */
const LIVE = /^(?:fan|supply|drive) /u;

function deadIn({ supplies, drives, fans }: Sensors): string | null {
  if (supplies.some((x) => !x.ok)) {
    return 'A power supply is dead.';
  }
  if (drives.some((x) => x.state === 'dead')) {
    return 'A drive is dead.';
  }
  return fans.dead > 0 ? 'A fan is dead.' : null;
}

function soonIn({ failing }: Sensors): string | null {
  const part = failing.find((f) => LIVE.test(f.place));
  return part ? `Look at ${part.place}: ${part.sign}.` : null;
}

export function changeOf(net: Snapshot['rackNet']): { machine: number; what: string } | null {
  for (const read of [deadIn, soonIn]) {
    for (const { machine, sensors } of net?.controllers ?? []) {
      const what = sensors && read(sensors);
      if (what !== null) {
        return { machine, what };
      }
    }
  }
  return null;
}
