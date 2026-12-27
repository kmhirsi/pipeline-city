// The room in the save: a block for its power and one for its air, each only when it differs from a new room's (SITE.md "The save").

import { AMBIENT_C } from '../../board/sim/specs';
import { isAmount, isNat, isObj } from '@/worker/game/saveGuards';
import { CIRCUITS, isCircuit } from './circuits';
import { TARGET_MAX_C, TARGET_MIN_C } from './climate';
import type { Site } from './site';
import type { AirCon, CircuitId } from './types';

interface SavedPower {
  /** The wall circuit is bought. */
  wall?: boolean;
  /** The breakers that are off. A wire is cold after a load, as the parts are. */
  off?: CircuitId[];
  /** The circuit of each supply the player has moved, by machine. */
  feeds?: Record<string, Record<string, CircuitId>>;
  /** The servers that lost power while they ran, and start again with it. */
  waiting?: number[];
}

interface SavedClimate {
  airC: number;
  /** What the air conditioner has taken so far (Wh). */
  wh?: number;
  airCon?: Pick<AirCon, 'on' | 'targetC' | 'circuit'>;
}

export interface SavedSite {
  power?: SavedPower;
  climate?: SavedClimate;
}

function savePower(power: Site['power']): Pick<SavedSite, 'power'> {
  const off = CIRCUITS.map((c) => c.id).filter((id) => !power.breakers[id].closed);
  const out: SavedPower = {
    ...(power.wallCircuit ? { wall: true } : {}),
    ...(off.length > 0 ? { off } : {}),
    ...(power.waiting.size > 0 ? { waiting: [...power.waiting] } : {}),
    ...(power.feeds.size > 0 ? { feeds: Object.fromEntries([...power.feeds].map(([id, f]) => [id, { ...f }])) } : {}),
  };
  return Object.keys(out).length > 0 ? { power: out } : {};
}

function saveClimate({ airC, airCon, wattTicks }: Site['climate']): Pick<SavedSite, 'climate'> {
  if (airC === AMBIENT_C && !airCon) {
    return {};
  }
  const { on = false, targetC = AMBIENT_C, circuit = 'room' } = airCon ?? {};
  return { climate: { airC, ...(airCon ? { wh: wattTicks / 3600, airCon: { on, targetC, circuit } } : {}) } };
}

/** The `site` block of a save; nothing for a room as every game starts with it. */
export function saveSite(site: Site): { site?: SavedSite } {
  const out = { ...savePower(site.power), ...saveClimate(site.climate) };
  return Object.keys(out).length > 0 ? { site: out } : {};
}

export function restoreSite(site: Site, saved: SavedSite | undefined): void {
  const { power, climate } = saved ?? {};
  site.power.wallCircuit = power?.wall === true;
  for (const id of power?.off ?? []) {
    site.power.breakers[id].closed = false;
  }
  for (const [id, feeds] of Object.entries(power?.feeds ?? {})) {
    site.power.feeds.set(Number(id), { ...feeds });
  }
  for (const id of power?.waiting ?? []) {
    site.power.waiting.add(id);
  }
  if (climate) {
    site.climate.airC = climate.airC;
    site.climate.wattTicks = (climate.wh ?? 0) * 3600;
    site.climate.airCon = climate.airCon ? { ...climate.airCon, coolingW: 0, drawW: 0 } : null;
  }
}

const isFeeds = (x: unknown): boolean =>
  isObj(x) &&
  Object.entries(x).every(
    ([id, feeds]) =>
      isNat(Number(id)) &&
      isObj(feeds) &&
      Object.entries(feeds).every(([bay, circuit]) => isNat(Number(bay)) && isCircuit(circuit)),
  );

const isPower = (x: unknown): boolean =>
  isObj(x) &&
  (x['wall'] === undefined || typeof x['wall'] === 'boolean') &&
  (x['off'] === undefined || (Array.isArray(x['off']) && x['off'].every((id) => isCircuit(id)))) &&
  (x['waiting'] === undefined || (Array.isArray(x['waiting']) && x['waiting'].every((id) => isNat(id)))) &&
  (x['feeds'] === undefined || isFeeds(x['feeds']));

const isAirCon = (x: unknown): boolean =>
  isObj(x) &&
  typeof x['on'] === 'boolean' &&
  isAmount(x['targetC']) &&
  x['targetC'] >= TARGET_MIN_C &&
  x['targetC'] <= TARGET_MAX_C &&
  isCircuit(x['circuit']);

const isClimate = (x: unknown): boolean =>
  isObj(x) &&
  isAmount(x['airC']) &&
  x['airC'] <= 100 &&
  (x['wh'] === undefined || isAmount(x['wh'])) &&
  (x['airCon'] === undefined || isAirCon(x['airCon']));

export function checkSite(site: unknown): void {
  if (site === undefined) {
    return;
  }
  if (!isObj(site)) {
    throw new Error('save: "site" must be an object');
  }
  if (site['power'] !== undefined && !isPower(site['power'])) {
    throw new Error('save: "site.power" must be {wall, off, waiting, feeds}');
  }
  if (site['climate'] !== undefined && !isClimate(site['climate'])) {
    throw new Error('save: "site.climate" must be {airC, wh, airCon}');
  }
}
