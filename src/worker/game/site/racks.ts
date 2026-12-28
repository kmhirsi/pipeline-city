// The racks of the room and what stands in them, unit by unit (docs/SERVER_RACK.md "The places"). Rules and data only: `rackGame.ts` has the player's
// actions and their prices, `rackSave.ts` the save. The units count from 1 at the foot.

import type { Result } from '../types';
import type { PlaceId } from './places';

/** What a rack is: how many units it has, and how deep they are. */
export type RackKind = 'half' | 'full';
/** Which rack it is. The first one of a kind has the kind for its name; each other one has its number among all of them: `rack2`, `rack3`... */
export type RackId = RackKind | `rack${number}`;

interface RackSpec {
  name: string;
  units: number;
  /** The deepest chassis that it takes, mm. */
  depth: number;
}

export const RACKS: Readonly<Record<RackKind, RackSpec>> = {
  half: { name: 'half rack', units: 9, depth: 400 },
  full: { name: 'full rack', units: 36, depth: 610 },
};
/** Where the first rack of each kind stands in the shop's room, and in a save that does not say it. */
export const RACK_HOME: Readonly<Record<RackKind, PlaceId>> = { half: 'under', full: 'c' };

const isKind = (x: unknown): x is RackKind => x === 'half' || x === 'full';
export const isRackId = (x: unknown): x is RackId =>
  isKind(x) || (typeof x === 'string' && /^rack[1-9]\d{0,5}$/u.test(x));

const ENDS: Readonly<Partial<Record<string, string>>> = { one: 'st', two: 'nd', few: 'rd' };
const ORDINAL = new Intl.PluralRules('en', { type: 'ordinal' });

/** What the player reads: "half rack", "full rack", then "2nd rack", "3rd rack" as he bought them. */
export function rackName(id: RackId): string {
  if (isKind(id)) {
    return RACKS[id].name;
  }
  const n = Number(id.slice(4));
  return `${n}${ENDS[ORDINAL.select(n)] ?? 'th'} rack`;
}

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

/** A rack of the player's. */
export interface Rack {
  id: RackId;
  kind: RackKind;
  /** Where it stands; null: in Parts, with all that is in it. */
  place: PlaceId | null;
  gear: RackGear[];
}

export interface GearPlace {
  rack: RackId;
  /** The lowest unit; absent: the first free place from the gear's usual end. */
  unit?: number | undefined;
}

const refuse = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

export class Racks {
  /** The racks that were bought, in that order. */
  readonly stands = new Map<RackId, Rack>();
  nextId = 1;

  /** `depthOf`: how deep the chassis of a machine is, mm. */
  constructor(readonly depthOf: (machine: number) => number) {}

  get list(): Rack[] {
    return [...this.stands.values()];
  }

  has(rack: RackId): boolean {
    return this.stands.has(rack);
  }

  /** The gear of a rack: none when there is no such rack. */
  gearOf(rack: RackId): readonly RackGear[] {
    return this.stands.get(rack)?.gear ?? [];
  }

  /** One more rack, empty. It asks nobody if it fits there: `placeGame.ts` and the check of a save do. */
  place(kind: RackKind, place: PlaceId | null = RACK_HOME[kind]): Rack {
    const numbers = [...this.stands.keys()].filter((id) => !isKind(id)).map((id) => Number(id.slice(4))),
      id: RackId = this.has(kind) ? `rack${Math.max(this.stands.size, ...numbers) + 1}` : kind,
      rack: Rack = { id, kind, place, gear: [] };
    this.stands.set(id, rack);
    return rack;
  }

  where(id: number): { rack: RackId; gear: RackGear } | null {
    for (const [rack, { gear: list }] of this.stands) {
      const gear = list.find((g) => g.id === id);
      if (gear) {
        return { rack, gear };
      }
    }
    return null;
  }

  /** Where a server stands, or null. */
  serverAt(machine: number): { rack: RackId; gear: RackGear } | null {
    for (const [rack, { gear: list }] of this.stands) {
      const gear = list.find((g) => g.machine === machine);
      if (gear) {
        return { rack, gear };
      }
    }
    return null;
  }

  /** What stands in a unit, or null. */
  at(rack: RackId, unit: number): RackGear | null {
    return this.gearOf(rack).find((g) => unit >= g.unit && unit < g.unit + GEAR[g.kind].units) ?? null;
  }

  add(what: { kind: GearKind; machine?: number }, place: GearPlace): Result<{ id: number; unit: number }> {
    const rack = this.stands.get(place.rack);
    const spot = this.spot(what, place);
    if (!spot.ok || !rack) {
      return spot.ok ? refuse(`there is no ${rackName(place.rack)}`) : spot;
    }
    const id = this.nextId++;
    rack.gear.push({ id, unit: spot.unit, ...what });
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
    this.take(now.rack, id);
    this.stands.get(place.rack)?.gear.push({ ...now.gear, unit: spot.unit });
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
    this.take(now.rack, id);
    return { ok: true, kind: now.gear.kind };
  }

  private take(from: RackId, id: number): void {
    const rack = this.stands.get(from);
    if (rack) {
      rack.gear = rack.gear.filter((g) => g.id !== id);
    }
  }

  /** The unit where this gear can stand, or why it cannot. The gear's own units count as free: it can move by one. */
  spot(what: { id?: number; kind: GearKind; machine?: number }, { rack, unit }: GearPlace): Result<{ unit: number }> {
    const kind = this.stands.get(rack)?.kind,
      name = rackName(rack);
    if (!kind) {
      return refuse(`there is no ${name}`);
    }
    const { depth, units } = RACKS[kind];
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
