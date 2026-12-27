// What the room does to a machine, in its warnings (`MachineSummary`).

import type { Game } from '@/worker/game/game';
import { isRackId } from '@/worker/game/site/racks';
import type { MachineWarning } from '@/worker/game/typesFleet';
import { ticksLeft } from './battery';
import { CIRCUITS } from './circuits';
import { HOT_ROOM_C } from './climate';
import { consumerOf, inParts } from './machines';
import { sumW } from './power';

/** The machine lives on the battery supply of its rack alone: how long still. */
function onBattery(g: Game): MachineWarning[] {
  const { power } = g.biz.site;
  const m = consumerOf(g);
  const battery = power.battery(m.place);
  const live = power.liveBays(m);
  if (!battery || !isRackId(m.place) || battery.storeW >= 0 || live.some((bay) => power.feedOf(m, bay) !== 'battery')) {
    return [];
  }
  const left = ticksLeft(battery, sumW(power.loads[m.place] ?? [])) ?? 0;
  const minutes = Math.max(1, Math.round(left / 60));
  return [{ kind: 'circuit', text: `runs on the battery supply: about ${minutes} min left` }];
}

/** Its outlets are dead. In Parts that is no fault. */
export function cutWarnings(g: Game): MachineWarning[] {
  const cut = inParts(g) ? null : g.cutReason();
  return cut === null ? [] : [{ kind: 'power', text: cut }];
}

export function siteWarnings(g: Game): MachineWarning[] {
  const { power, climate } = g.biz.site;
  if (!g.powered) {
    return [];
  }
  const m = consumerOf(g);
  const warm = CIRCUITS.filter((c) => power.warm.has(c.id) && m.supplies.some((s) => power.feedOf(m, s.bay) === c.id));
  return [
    ...onBattery(g),
    ...warm.map((c): MachineWarning => ({
      kind: 'circuit',
      text: `the wire of the ${c.name.toLowerCase()} is warm: it carries too much`,
    })),
    ...(climate.airC >= HOT_ROOM_C
      ? [{ kind: 'room', text: `the room is ${Math.round(climate.airC)} °C: every part runs hotter` } as const]
      : []),
  ];
}
