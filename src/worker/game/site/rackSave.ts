// The racks in the save: which ones stand in the room, and the gear of each by its unit.

import { isNat, isObj } from '../saveGuards';
import { GEAR, RACK_IDS, Racks } from './racks';
import type * as racksTypes from './racks';

export interface SavedRacks extends Partial<Record<racksTypes.RackId, racksTypes.RackGear[]>> {
  /** The id of the next piece of gear. */
  nextId: number;
}

/** Nothing before the first rack. */
export function savedRacks(racks: Racks): SavedRacks | undefined {
  const out: SavedRacks = { nextId: racks.nextId };
  for (const id of RACK_IDS) {
    const list = racks.gear[id];
    if (list) {
      out[id] = structuredClone(list);
    }
  }
  return out.half ? out : undefined;
}

export function restoreRacks(racks: Racks, saved: SavedRacks): void {
  racks.nextId = saved.nextId;
  for (const id of RACK_IDS) {
    const list = saved[id];
    if (list) {
      racks.gear[id] = structuredClone(list);
    }
  }
}

const isKind = (x: unknown): x is racksTypes.GearKind => typeof x === 'string' && Object.hasOwn(GEAR, x);

function gearOf(x: unknown, where: string): racksTypes.RackGear {
  if (!isObj(x) || !isNat(x['id']) || !isKind(x['kind']) || !isNat(x['unit'])) {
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

/** Checks the racks by standing the gear in empty ones, by the rules of the game. `depthOf`: a server's chassis, mm; undefined for a machine that is no server. */
export function checkRacks(raw: unknown, depthOf: (machine: number) => number | undefined): void {
  if (!isObj(raw) || !isNat(raw['nextId'])) {
    throw new Error('save: "site.racks" must have a nextId');
  }
  const racks = new Racks((machine) => depthOf(machine) ?? 0),
    ids = new Set<number>(),
    machines = new Set<number>();
  for (const rack of RACK_IDS.filter((r) => raw[r] !== undefined)) {
    const list = raw[rack],
      placed = racks.place(rack);
    if (!Array.isArray(list) || !placed.ok) {
      throw new Error(`save: "site.racks.${rack}": ${placed.ok ? 'must be a list' : placed.reason}`);
    }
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
