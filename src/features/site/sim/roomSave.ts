// The room's power and its air in the save: a block for each, only when it differs from a new room's (SITE.md "The save"). `worker/game/site/siteSave.ts` joins
// them with the racks.

import { AMBIENT_C } from '../../board/sim/specs';
import { isAmount, isNat, isObj } from '@/worker/game/saveGuards';
import type { Site } from '@/worker/game/site/site';
import { FIRST_MODEL, isAirModel } from './airUnits';
import { newBattery } from './battery';
import { CIRCUITS, isCircuit, isOutlet } from './circuits';
import { TARGET_MAX_C, TARGET_MIN_C } from './climate';
import { isInSight } from './full';
import type { AirCon, Battery, CircuitId, Outlet } from './types';

interface SavedPower {
  /** The wall circuit is bought. */
  wall?: boolean;
  /** The breakers that are off. A wire is cold after a load, as the parts are. */
  off?: CircuitId[];
  /** The outlet of each supply the player has moved, by machine. */
  feeds?: Record<string, Record<string, Outlet>>;
  /** The servers that lost power while they ran, and start again with it. */
  waiting?: number[];
  /** The battery supplies, by the id of the gear. */
  batteries?: Record<string, Pick<Battery, 'charge' | 'health' | 'circuit'>>;
  /** The tick at which the last goal was reached (`full.ts`): also in a save from when it was a room that takes 3,000 W. */
  full?: number;
  /** What the room does of the best flat, once the goal is in sight, and for how many ticks it has been enough: a load does not take the player back to zero. */
  part?: number;
  held?: number;
}

interface SavedClimate {
  airC: number;
  /** What the air conditioner has taken so far (Wh). */
  wh?: number;
  /** With no `model` it is the split unit (`FIRST_MODEL`), as in a save from before there were more. */
  airCon?: Pick<AirCon, 'on' | 'targetC' | 'circuit'> & Partial<Pick<AirCon, 'model'>>;
}

export interface SavedRoom {
  power?: SavedPower;
  climate?: SavedClimate;
}

type Raw = Readonly<Record<string, unknown>>;

function savedPower({ power, racks }: Site): Pick<SavedRoom, 'power'> {
  const off = CIRCUITS.map((c) => c.id).filter((id) => !power.breakers[id].closed);
  const batteries = [...power.batteries].filter(([id]) => racks.where(id));
  const part = Math.round(power.part * 1e4) / 1e4;
  const out: SavedPower = {
    ...(power.wallCircuit ? { wall: true } : {}),
    ...(power.fullAt === null ? {} : { full: power.fullAt }),
    ...(part > 0 && isInSight(part, racks.stands.size) ? { part } : {}),
    ...(power.held > 0 ? { held: power.held } : {}),
    ...(off.length > 0 ? { off } : {}),
    ...(power.waiting.size > 0 ? { waiting: [...power.waiting] } : {}),
    ...(power.feeds.size > 0 ? { feeds: Object.fromEntries([...power.feeds].map(([id, f]) => [id, { ...f }])) } : {}),
    ...(batteries.length > 0
      ? {
          batteries: Object.fromEntries(
            batteries.map(([id, { charge, health, circuit }]) => [
              id,
              { charge, health, ...(circuit ? { circuit } : {}) },
            ]),
          ),
        }
      : {}),
  };
  return Object.keys(out).length > 0 ? { power: out } : {};
}

function savedClimate({ climate: { airC, airCon, wattTicks } }: Site): Pick<SavedRoom, 'climate'> {
  if (!airCon) {
    return airC === AMBIENT_C ? {} : { climate: { airC } };
  }
  const { on, targetC, circuit, model } = airCon;
  const named = model === FIRST_MODEL ? {} : { model };
  return { climate: { airC, wh: wattTicks / 3600, airCon: { on, targetC, circuit, ...named } } };
}

/** Nothing for a room as every game starts with it. */
export const savedRoom = (site: Site): SavedRoom => ({ ...savedPower(site), ...savedClimate(site) });

/** How far the room was from the last goal. */
function restoreGoal({ power }: Site, saved: SavedPower | undefined): void {
  power.fullAt = saved?.full ?? null;
  power.part = saved?.part ?? 0;
  power.held = saved?.held ?? 0;
}

export function restoreRoom(site: Site, { power, climate }: SavedRoom): void {
  site.power.wallCircuit = power?.wall === true;
  restoreGoal(site, power);
  for (const id of power?.off ?? []) {
    site.power.breakers[id].closed = false;
  }
  for (const [id, feeds] of Object.entries(power?.feeds ?? {})) {
    site.power.feeds.set(Number(id), { ...feeds });
  }
  for (const id of power?.waiting ?? []) {
    site.power.waiting.add(id);
  }
  for (const [id, battery] of Object.entries(power?.batteries ?? {})) {
    site.power.batteries.set(Number(id), { ...newBattery(), ...battery });
  }
  if (climate) {
    site.climate.airC = climate.airC;
    site.climate.wattTicks = (climate.wh ?? 0) * 3600;
    const { airCon } = climate;
    site.climate.airCon = airCon ? { model: FIRST_MODEL, ...airCon, coolingW: 0, drawW: 0 } : null;
  }
}

const optional = (x: unknown, is: (x: unknown) => boolean): boolean => x === undefined || is(x);

/** A record whose keys are ids. */
const byId = (x: unknown, is: (x: unknown) => boolean): boolean =>
  isObj(x) && Object.entries(x).every(([id, value]) => isNat(Number(id)) && is(value));

const isShare = (x: unknown): boolean => isAmount(x) && x <= 1;

const isBattery = (x: unknown): boolean =>
  isObj(x) && isShare(x['charge']) && isShare(x['health']) && x['health'] !== 0 && optional(x['circuit'], isCircuit);

const listOf =
  (is: (x: unknown) => boolean) =>
  (x: unknown): boolean =>
    Array.isArray(x) && x.every((item) => is(item));

const isPower = (x: unknown): boolean =>
  isObj(x) &&
  optional(x['wall'], (wall) => typeof wall === 'boolean') &&
  optional(x['full'], isNat) &&
  optional(x['part'], isAmount) &&
  optional(x['held'], isNat) &&
  optional(x['off'], listOf(isCircuit)) &&
  optional(x['waiting'], listOf(isNat)) &&
  optional(x['feeds'], (feeds) => byId(feeds, (f) => byId(f, isOutlet))) &&
  optional(x['batteries'], (batteries) => byId(batteries, isBattery));

const isAirCon = (x: unknown): boolean =>
  isObj(x) &&
  typeof x['on'] === 'boolean' &&
  isAmount(x['targetC']) &&
  x['targetC'] >= TARGET_MIN_C &&
  x['targetC'] <= TARGET_MAX_C &&
  isCircuit(x['circuit']) &&
  optional(x['model'], isAirModel);

const isClimate = (x: unknown): boolean =>
  isObj(x) && isAmount(x['airC']) && x['airC'] <= 100 && optional(x['wh'], isAmount) && optional(x['airCon'], isAirCon);

export function checkRoom(site: Raw): void {
  if (!optional(site['power'], isPower)) {
    throw new Error('save: "site.power" must be {wall, off, waiting, feeds, batteries, full, part, held}');
  }
  if (!optional(site['climate'], isClimate)) {
    throw new Error('save: "site.climate" must be {airC, wh, airCon}');
  }
}
