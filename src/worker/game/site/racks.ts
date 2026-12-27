// The racks of the room and what stands in them, unit by unit (docs/SERVER_RACK.md "The places"). Rules and data only: `rackGame.ts` has the player's
// actions and their prices, `rackSave.ts` the save. The units count from 1 at the foot.

import type { Result } from '../types';

/** The half rack under the desk comes first, the full one on the back wall later; both stay. */
export type RackId = 'half' | 'full';

interface RackSpec {
  id: RackId;
  name: string;
  units: number;
  /** The deepest chassis that it takes, mm. */
  depth: number;
}

export const RACKS: Readonly<Record<RackId, RackSpec>> = {
  half: { id: 'half', name: 'half rack', units: 9, depth: 400 },
  full: { id: 'full', name: 'full rack', units: 36, depth: 610 },
};
export const RACK_IDS: readonly RackId[] = ['half', 'full'];

export type GearKind = 'patch' | 'switch' | 'server' | 'battery' | 'blank';

interface GearSpec {
  name: string;
  units: number;
  /** Placeholder prices. A server has its own (`machineOffers.ts`). */
  price: number;
  /** Its usual place: cables come from above, weight goes to the foot. */
  from: 'top' | 'foot';
}

export const GEAR: Readonly<Record<GearKind, GearSpec>> = {
  patch: { name: 'patch panel', units: 1, price: 400, from: 'top' },
  switch: { name: 'switch', units: 1, price: 6000, from: 'top' },
  server: { name: 'server', units: 2, price: 0, from: 'foot' },
  battery: { name: 'battery supply', units: 2, price: 15_000, from: 'foot' },
  blank: { name: 'blanking panel', units: 1, price: 40, from: 'top' },
};

export interface RackGear {
  /** Never used again, in either rack. */
  id: number;
  kind: GearKind;
  /** The lowest unit it takes. */
  unit: number;
  /** The machine that this gear is (a server). */
  machine?: number;
  /** A switch: two cables join it to the router, not one. */
  links?: 2;
  /** A switch: its uplink has modules in the 10 Gbit/s cages. */
  fast?: true;
}

export interface GearPlace {
  rack: RackId;
  /** The lowest unit; absent: the first free place from the gear's usual end. */
  unit?: number | undefined;
}

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

export class Racks {
  /** The gear of each rack that stands in the room; a rack that is not here was not bought. */
  readonly gear: Partial<Record<RackId, RackGear[]>> = {};
  nextId = 1;

  /** `depthOf`: how deep the chassis of a machine is, mm. */
  constructor(private readonly depthOf: (machine: number) => number) {}

  has(rack: RackId): boolean {
    return this.gear[rack] !== undefined;
  }

  /** Puts an empty rack in the room. */
  place(rack: RackId): Result {
    if (this.has(rack)) {
      return refuse(`the ${RACKS[rack].name} is already here`);
    }
    if (rack === 'full' && !this.has('half')) {
      return refuse('the half rack comes first');
    }
    this.gear[rack] = [];
    return { ok: true };
  }

  where(id: number): { rack: RackId; gear: RackGear } | null {
    for (const rack of RACK_IDS) {
      const gear = this.gear[rack]?.find((g) => g.id === id);
      if (gear) {
        return { rack, gear };
      }
    }
    return null;
  }

  /** Where a server stands, or null. */
  serverAt(machine: number): { rack: RackId; gear: RackGear } | null {
    for (const rack of RACK_IDS) {
      const gear = this.gear[rack]?.find((g) => g.machine === machine);
      if (gear) {
        return { rack, gear };
      }
    }
    return null;
  }

  /** What stands in a unit, or null. */
  at(rack: RackId, unit: number): RackGear | null {
    return this.gear[rack]?.find((g) => unit >= g.unit && unit < g.unit + GEAR[g.kind].units) ?? null;
  }

  add(what: { kind: GearKind; machine?: number }, place: GearPlace): Result<{ id: number; unit: number }> {
    const list = this.gear[place.rack];
    const spot = this.spot(what, place);
    if (!spot.ok || !list) {
      return spot.ok ? refuse(`there is no ${RACKS[place.rack].name}`) : spot;
    }
    const id = this.nextId++;
    list.push({ id, unit: spot.unit, ...what });
    return { ok: true, id, unit: spot.unit };
  }

  move(id: number, place: GearPlace): Result<{ unit: number }> {
    const now = this.where(id);
    if (!now) {
      return refuse(`no gear ${id} in the racks`);
    }
    const spot = this.spot(now.gear, place);
    if (!spot.ok) {
      return spot;
    }
    this.gear[now.rack] = this.gear[now.rack]?.filter((g) => g.id !== id) ?? [];
    this.gear[place.rack]?.push({ ...now.gear, unit: spot.unit });
    return spot;
  }

  remove(id: number): Result<{ kind: GearKind }> {
    const now = this.where(id);
    if (!now) {
      return refuse(`no gear ${id} in the racks`);
    }
    if (now.gear.kind === 'server') {
      return refuse('a server stays in its rack: move it to another unit');
    }
    this.gear[now.rack] = this.gear[now.rack]?.filter((g) => g.id !== id) ?? [];
    return { ok: true, kind: now.gear.kind };
  }

  /** The unit where this gear can stand, or why it cannot. The gear's own units count as free: it can move by one. */
  spot(what: { id?: number; kind: GearKind; machine?: number }, { rack, unit }: GearPlace): Result<{ unit: number }> {
    const { name, depth, units } = RACKS[rack];
    if (!this.has(rack)) {
      return refuse(`there is no ${name}`);
    }
    const deep = what.machine === undefined ? 0 : this.depthOf(what.machine);
    if (deep > depth) {
      return refuse(`this server is ${deep} mm deep: too deep for the ${name}, which takes ${depth} mm`);
    }
    const last = units - GEAR[what.kind].units + 1;
    if (unit !== undefined) {
      const why =
        unit >= 1 && unit <= last ? this.blocked(what, { rack, unit }) : `the ${name} has units 1 to ${units}`;
      return why === null ? { ok: true, unit } : refuse(why);
    }
    const all = Array.from({ length: last }, (_, k) => k + 1);
    const free = (GEAR[what.kind].from === 'top' ? all.toReversed() : all).find(
      (u) => this.blocked(what, { rack, unit: u }) === null,
    );
    return free === undefined
      ? refuse(`the ${name} has no free place for a ${GEAR[what.kind].name} (${GEAR[what.kind].units} units)`)
      : { ok: true, unit: free };
  }

  /** What stands in the way in the units from `unit` up, or null. */
  private blocked(
    what: { id?: number; kind: GearKind },
    { rack, unit }: { rack: RackId; unit: number },
  ): string | null {
    for (let u = unit; u < unit + GEAR[what.kind].units; u++) {
      const other = this.at(rack, u);
      if (other && other.id !== what.id) {
        return `unit ${u} has a ${GEAR[other.kind].name} in it`;
      }
    }
    return null;
  }
}
