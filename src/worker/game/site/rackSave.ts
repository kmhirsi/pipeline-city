// The racks in the save: which ones the player has, where they stand, and the gear of each by its unit.

import { isNat, isObj } from '../saveGuards';
import { GEAR, isRackId, RACK_HOME, RACKS, Racks } from './racks';
import type * as racksTypes from './racks';

/** A rack without its gear, which is under its id. */
type SavedStand = Omit<racksTypes.Rack, 'gear'>;

export interface SavedRacks extends Partial<Record<racksTypes.RackId, racksTypes.RackGear[]>> {
  /** The id of the next piece of gear. */
  nextId: number;
  /** Which rack is what, and where, in the order they came. Absent: the ones that are here are `half` and `full`, each at its first place. */
  stands?: SavedStand[];
}

type Raw = Readonly<Record<string, unknown>>;

const KINDS = ['half', 'full'] as const;
const atHome = (kind: racksTypes.RackKind): SavedStand => ({ id: kind, kind, place: RACK_HOME[kind] });

/** Nothing before the first rack. */
export function savedRacks(racks: Racks): SavedRacks | undefined {
  const { list } = racks;
  if (list.length === 0) {
    return undefined;
  }
  const stands = list.map(({ id, kind, place }): SavedStand => ({ id, kind, place })),
    plain = KINDS.filter((k) => racks.has(k)).map((k) => atHome(k)),
    out: SavedRacks = {
      nextId: racks.nextId,
      ...(JSON.stringify(stands) === JSON.stringify(plain) ? {} : { stands }),
    };
  for (const { id, gear } of list) {
    out[id] = structuredClone(gear);
  }
  return out;
}

export function restoreRacks(racks: Racks, saved: SavedRacks): void {
  racks.nextId = saved.nextId;
  for (const stand of saved.stands ?? KINDS.filter((k) => saved[k]).map((k) => atHome(k))) {
    racks.stands.set(stand.id, { ...stand, gear: structuredClone(saved[stand.id] ?? []) });
  }
}

const isGear = (x: unknown): x is racksTypes.GearKind => typeof x === 'string' && Object.hasOwn(GEAR, x);

function standOf(x: unknown): { id: racksTypes.RackId; kind: racksTypes.RackKind; place: unknown } {
  const { id, kind, place } = isObj(x) ? x : {};
  const known = KINDS.find((k) => k === kind);
  // (the first rack of a kind has the kind for its id)
  if (!isRackId(id) || !known || (id in RACKS && id !== known)) {
    throw new Error('save: "site.racks.stands" must be a list of {id, kind, place}');
  }
  return { id, kind: known, place };
}

/** The racks of a file that is not checked yet: throws at one that is no rack. The places are as the file has them. */
export function savedStands(raw: Raw): ReturnType<typeof standOf>[] {
  const { stands } = raw;
  if (stands === undefined) {
    return KINDS.filter((k) => raw[k] !== undefined).map((k) => atHome(k));
  }
  if (!Array.isArray(stands)) {
    throw new TypeError('save: "site.racks.stands" must be a list of {id, kind, place}');
  }
  const list = stands.map((x) => standOf(x));
  if (new Set(list.map((r) => r.id)).size !== list.length) {
    throw new Error('save: two racks have the same id');
  }
  return list;
}

function gearOf(x: unknown, where: string): racksTypes.RackGear {
  if (!isObj(x) || !isNat(x['id']) || !isGear(x['kind']) || !isNat(x['unit'])) {
    throw new Error(`save: ${where} must be {id, kind, unit}`);
  }
  const { id, kind, unit, machine, links, fast } = x;
  if ((kind === 'server') !== isNat(machine)) {
    throw new Error(`save: ${where} must name its machine, and only a server has one`);
  }
  if ((links !== undefined && links !== 2) || (fast !== undefined && fast !== true)) {
    throw new Error(`save: ${where} has a bad uplink`);
  }
  if (kind !== 'switch' && (links ?? fast) !== undefined) {
    throw new Error(`save: ${where} has an uplink, and only a switch has one`);
  }
  return { id, kind, unit, ...(isNat(machine) ? { machine } : {}) };
}

/** Checks the racks by standing the gear in empty ones, by the rules of the game. `depthOf`: a server's chassis, mm; undefined for a machine that is no server. Where the racks stand: `placeSave.ts`. */
export function checkRacks(raw: unknown, depthOf: (machine: number) => number | undefined): void {
  if (!isObj(raw) || !isNat(raw['nextId'])) {
    throw new Error('save: "site.racks" must have a nextId');
  }
  const racks = new Racks((machine) => depthOf(machine) ?? 0),
    ids = new Set<number>(),
    machines = new Set<number>();
  for (const { id: rack, kind } of savedStands(raw)) {
    const { [rack]: list } = raw;
    if (!Array.isArray(list)) {
      throw new TypeError(`save: "site.racks.${rack}" must be a list`);
    }
    racks.stands.set(rack, { id: rack, kind, place: null, gear: [] });
    for (const [i, x] of list.entries()) {
      const where = `site.racks.${rack}[${i}]`,
        gear = gearOf(x, where),
        { id, machine } = gear;
      if (ids.has(id) || id >= raw['nextId']) {
        throw new Error(`save: ${where} has a bad id`);
      }
      if (machine !== undefined && (machines.has(machine) || depthOf(machine) === undefined)) {
        throw new Error(`save: ${where} is not a server of its own`);
      }
      const stood = racks.add(machine === undefined ? { kind: gear.kind } : { kind: gear.kind, machine }, {
        rack,
        unit: gear.unit,
      });
      if (!stood.ok) {
        throw new Error(`save: ${where}: ${stood.reason}`);
      }
      ids.add(id);
      machines.add(machine ?? 0);
    }
  }
}
