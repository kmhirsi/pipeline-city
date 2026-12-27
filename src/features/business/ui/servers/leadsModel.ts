// Where the power leads of the racks go, on the Servers page: from the snapshot of the room's power (features/site). Pure.

import type { SnapBattery, SnapPower } from '@/features/site/sim/snapTypes';
import type { Outlet } from '@/features/site/sim/types';
import type { RackId } from '@/worker/game/site/racks';
import type { Snapshot } from '@/worker/protocol';

export interface Lead {
  supply: number;
  /** Where it is, and where it can go. */
  outlet: Outlet;
  outlets: readonly Outlet[];
}

/** The things on each outlet. */
const lists = ({ circuits, batteries }: SnapPower): { outlet: Outlet; loads: SnapBattery['loads'] }[] => [
  ...circuits.map((c) => ({ outlet: c.id, loads: c.loads })),
  ...batteries.map((b) => ({ outlet: 'battery' as const, loads: b.loads })),
];

/** The leads of the supplies of a server, the first one first. A dead supply has none. */
export const leadsOf = (s: Snapshot, machine: number): Lead[] =>
  lists(s.site.power)
    .flatMap(({ outlet, loads }) =>
      loads.flatMap((l) =>
        l.machine === machine && l.supply !== undefined ? [{ supply: l.supply, outlet, outlets: l.outlets }] : [],
      ),
    )
    .toSorted((a, b) => a.supply - b.supply);

export const batteryIn = (s: Snapshot, rack: RackId): SnapBattery | undefined =>
  s.site.power.batteries.find((b) => b.rack === rack);

/** What the leads mean: with both in one place, one fault takes the server down. */
export function leadsNote(leads: readonly Lead[]): string {
  const [first, second] = leads;
  if (!first || !second) {
    return 'With one supply, one fault takes the server down.';
  }
  if (first.outlet !== second.outlet) {
    return 'Two ways for the power: the server lives when one of them goes dark.';
  }
  return first.outlets.length > 1
    ? 'Both are in one place: when it goes dark the server is off. Move one.'
    : 'Both are on one circuit: when it goes dark the server is off.';
}
