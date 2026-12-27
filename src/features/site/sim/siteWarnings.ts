// What the room does to a machine, in its warnings (`MachineSummary`).

import type { Game } from '@/worker/game/game';
import type { MachineWarning } from '@/worker/game/typesFleet';
import { CIRCUITS } from './circuits';
import { HOT_ROOM_C } from './climate';
import { consumerOf } from './machines';

export function siteWarnings(g: Game): MachineWarning[] {
  const { power, climate } = g.biz.site;
  if (!g.powered) {
    return [];
  }
  const m = consumerOf(g);
  const warm = CIRCUITS.filter((c) => power.warm.has(c.id) && m.supplies.some((s) => power.feedOf(m, s) === c.id));
  return [
    ...warm.map((c): MachineWarning => ({
      kind: 'circuit',
      text: `the wire of the ${c.name.toLowerCase()} is warm: it carries too much`,
    })),
    ...(climate.airC >= HOT_ROOM_C
      ? [{ kind: 'room', text: `the room is ${Math.round(climate.airC)} °C: every part runs hotter` } as const]
      : []),
  ];
}
