// How the things of a rack stand (docs/render/rack.md "The gear"), and what follows from it: which devices are off their place, how far the leads are pulled. Pure.
import type * as batteryTypes from './battery';
import type * as leadTypes from './lead';
import { keyOf, serversOf } from './layout';
import type * as layoutTypes from './layout';

/** 0: at home and shut, 1: all the way. What is left out is at home. */
export interface GearPose {
  /** Each server's way out on its rails, the lowest first: its arm and its leads follow. */
  servers?: readonly number[];
  /** Each server's cable arm, and its power cords (`LeadPose`). */
  cords?: leadTypes.LeadPose['cords'];
  /** The switch: its way out of the rack, its lid. Its leads are unplugged in the first third of the way out. */
  switch?: { out?: number; open?: number };
  /** The battery supply, in the same way; its cover and its trays come off while it runs. */
  battery?: batteryTypes.BatteryPose;
  /** The blanking panels that are off, by their unit. */
  blanks?: Readonly<Record<number, number>>;
}

const clip = (u: number): number => Math.min(1, Math.max(0, u));
/** The most of some ways out. */
const most = (...u: readonly (number | undefined)[]): number => Math.max(0, ...u.map((v) => v ?? 0));

/** The share of a device's way in which a hand takes its leads off; the device moves after it. */
const UNPLUG = 1 / 3;
const plugsOut = (out: number): number => clip(out / UNPLUG);
export const slideOut = (out: number): number => clip((out - UNPLUG) / (1 - UNPLUG));

/** How the leads' ends stand. */
export const leadPose = (plan: layoutTypes.GearPlan, p: GearPose): leadTypes.LeadPose => ({
  servers: serversOf(plan).map((_, j) => p.servers?.[j] ?? 0),
  switch: plugsOut(p.switch?.out ?? 0),
  battery: plugsOut(p.battery?.out ?? 0),
  ...(p.cords ? { cords: p.cords } : {}),
});

/** How far each kind of device is off its place, or open. */
function awayOf(p: GearPose): Partial<Record<layoutTypes.GearKind, (unit: number) => number>> {
  const { switch: sw = {}, battery: b = {}, blanks = {} } = p;
  return {
    switch: () => most(sw.out, sw.open),
    battery: () => most(b.out, b.open, b.cover, ...(b.trays ?? [])),
    blank: (unit) => blanks[unit] ?? 0,
  };
}
/** The keys (`keyOf`) of the devices that are off their place, or open. */
export function movedKeys(plan: layoutTypes.GearPlan, p: GearPose): Set<string> {
  const away = awayOf(p),
    own = plan.gear.filter((g) => (away[g.kind]?.(g.unit) ?? 0) > 0),
    out = serversOf(plan).filter((_, j) => (p.servers?.[j] ?? 0) > 0);
  return new Set([...own, ...out].map((g) => keyOf(g)));
}
