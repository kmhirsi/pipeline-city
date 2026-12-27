// How the parts of a server wear out (features/storage/STORAGE.md "Parts that wear out"). One part at a time starts to fail, it says so for a long while, and then
// it dies as a burnt part does. All the numbers are here; `game/serverCare.ts` runs them. A PC has none of this. Pure. BALANCE IS A PLACEHOLDER, to be tuned by playing.

import { Prng } from '@/core/sim/prng';
import * as boards from './board';
import type { DeviceKind } from './specs';

const { deviceSpec } = boards;
type InstalledDevice = boards.InstalledDevice;

/** THE RATE: on average this many ticks with power pass before one more part of a server starts to wear out (8 hours of game time, 2 hours at 1x). */
const MEAN_TICKS = 28_800;
/** The wait is this share of it at least, and as much over 1 at most: never two close together. */
const LEAST = 0.5;
/** The first wait of the first server: 40 to 55 minutes at 1x. Who builds the rack early sees the first sign before the room is full. */
const FIRST_WAIT = { least: 9600, most: 13_200 };
/** From the first sign to the end, ticks with power (30 minutes at 1x). */
export const WARN_TICKS = 7200;

/** The kinds that wear out, and how often each is the one. The processors, the board and the heatsinks last. */
const CHANCES: Partial<Record<DeviceKind, number>> = { storage: 3, fan: 2, psu: 2, ram: 1 };

/** Steps of new bad blocks on a drive that wears out. */
export const BAD_STEPS = 5;
/** Errors that a dying memory stick has at its end. */
const LAST_ERRORS = 120;
/** A supply's ripple when it is good, what it gains to its end, and the most that the parts allow, mV. */
const RIPPLE_MV = { good: 30, gain: 90, limit: 120 };
/** The part of its air that a dying fan loses. */
const FAN_LOSS = 0.5;

/** The clock of the next event of one server, and its own random stream. */
export interface WearClock {
  /** Ticks with power until the next part starts to wear out. */
  left: number;
  rng: number;
}

function wait(rng: Prng): number {
  return Math.round(MEAN_TICKS * (LEAST + (2 - 2 * LEAST) * rng.next()));
}

/** The clock of a new server. `first`: of the first one of the business, whose player has to see one time what wear is. */
export function wearClock(seed: number, first = false): WearClock {
  const rng = new Prng(seed),
    left = first ? Math.round(FIRST_WAIT.least + (FIRST_WAIT.most - FIRST_WAIT.least) * rng.next()) : wait(rng);
  return { left, rng: rng.getState() };
}

export const wearsOut = (d: InstalledDevice): boolean => CHANCES[deviceSpec(d).kind] !== undefined;

/** It starts to fail, or it failed from wear. */
export const isWorn = (d: Pick<InstalledDevice, 'worn'>): boolean => d.worn !== undefined;

/** Does a part that lasts longer (`life`) let this event pass? One of 4 in place of 4 of 4 hits a part that lasts 4 times as long. (Any other part draws no number.) */
const passes = (d: InstalledDevice | undefined, rng: Prng): boolean => {
  const life = d === undefined ? 1 : (deviceSpec(d).life ?? 1);
  return life > 1 && rng.next() * life >= 1;
};

/**
 * The wait is over: which of these parts is the next one, and the clock from here on. None: there is no such part, or the event passed by one that lasts longer. The kind
 * comes first, so more drives do not mean more events.
 */
export function nextWorn(
  clock: WearClock,
  parts: readonly InstalledDevice[],
): { clock: WearClock; part: InstalledDevice | undefined } {
  const rng = new Prng(0);
  rng.setState(clock.rng);
  const kinds = [...new Set(parts.map((d) => deviceSpec(d).kind))].toSorted((a, b) => a.localeCompare(b)),
    all = kinds.reduce((n, k) => n + (CHANCES[k] ?? 0), 0);
  let at = rng.next() * all;
  const kind = kinds.find((k) => (at -= CHANCES[k] ?? 0) < 0),
    same = parts.filter((d) => deviceSpec(d).kind === kind),
    hit = same[Math.floor(rng.next() * same.length)],
    part = passes(hit, rng) ? undefined : hit;
  return { part, clock: { left: wait(rng), rng: rng.getState() } };
}

/** The errors that a stick this far gone had to correct. */
export const errorsAt = (worn: number): number => Math.round(LAST_ERRORS * worn ** 2);

/** The part of its air that a fan still moves. */
export const fanShare = (d: Pick<InstalledDevice, 'worn'>): number => 1 - FAN_LOSS * (d.worn ?? 0);

const NOUN: Partial<Record<DeviceKind, string>> = { storage: 'drive', fan: 'fan', psu: 'supply', ram: 'memory stick' };
export const nounOf = (d: InstalledDevice): string => NOUN[deviceSpec(d).kind] ?? 'part';

const SIGNS: Partial<Record<DeviceKind, (worn: number) => string>> = {
  storage: () => 'its self-test finds more and more bad cells',
  fan: (worn) => `it turns ${Math.round(100 * FAN_LOSS * worn)}% too slow`,
  psu: (worn) =>
    `its ripple is ${Math.round(RIPPLE_MV.good + RIPPLE_MV.gain * worn)} mV of the ${RIPPLE_MV.limit} mV allowed`,
  ram: (worn) => `it had ${errorsAt(worn)} errors, all corrected`,
};

/** What the management controller reads on a part that wears out, or null for a good one. */
export const signOf = (d: InstalledDevice): string | null =>
  d.worn === undefined ? null : (SIGNS[deviceSpec(d).kind]?.(d.worn) ?? null);

const PLACE: Record<string, string> = {
  'fan-bay': 'fan bay',
  'psu-bay': 'supply bay',
  'drive-bay': 'drive bay',
  dimm: 'memory slot',
  'socket-s': 'processor socket',
  'heatsink-s': 'heatsink place',
};

/** Where the player finds a part: "drive bay 3" for `drive-bay2`. */
export function placeName(slot: string): string {
  const at = /\d+$/u.exec(slot)?.index ?? slot.length,
    type = slot.slice(0, at);
  return `${PLACE[type] ?? type} ${Number(slot.slice(at)) + 1}`;
}
