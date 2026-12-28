// The temperatures of the last minutes of the machine in view, for the plot of the Airflow overlay. Main thread only, never saved.
import * as parts from '../../sim/heat/parts';
import type { HeatIn, HeatKind, MachineHeat } from '../../sim/heat/types';
import * as models from './heatModel';

/** How far the plot looks back, and how often it looks (ticks: one is a second of game time). */
const SPAN = 300;
const EVERY = 5;
/** A hole this long (a loaded game, another machine for a while) starts the plot over. */
export const HOLE = 60;

export interface Sample {
  tick: number;
  /** By the id of the tag; of a machine out of view by the kind of its hottest part. */
  temps: ReadonlyMap<string, number>;
  /** The water of a liquid loop. */
  waterC: number | null;
  /** The air by the area of the case; null of a machine out of view. */
  airC: (kind: HeatKind) => number | null;
}

/** What a sample is read from. */
export interface Read {
  items: models.HeatModel['items'];
  from: Pick<HeatIn, 'airC' | 'air' | 'loop'>;
}

/** The air round a part, °C. */
const airAt =
  ({ airC, air }: Read['from']) =>
  (kind: HeatKind): number =>
    airC + air[parts.areaOf(kind)].riseC;

export class HeatHistory {
  private list: readonly Sample[] = [];

  /** The samples, the oldest first. A new list each time one comes in. */
  get samples(): readonly Sample[] {
    return this.list;
  }

  /** The machine in view, all its parts. True: a sample came in. */
  add(tick: number, { items, from }: Read): boolean {
    return this.sample(tick, () => ({
      temps: new Map(items.map((p) => [models.tagOf(p), p.tempC])),
      waterC: from.loop?.coolantC ?? null,
      airC: airAt(from),
    }));
  }

  /** A machine out of view: the hottest part of its short account, so that its plot has a line when the player goes there. */
  glance(tick: number, { kind, tempC }: Pick<MachineHeat, 'kind' | 'tempC'>): boolean {
    return this.sample(tick, () => ({ temps: new Map([[kind, tempC]]), waterC: null, airC: () => null }));
  }

  private sample(tick: number, read: () => Omit<Sample, 'tick'>): boolean {
    const last = this.list.at(-1)?.tick ?? -Infinity,
      gone = tick < last || tick - last > HOLE;
    if (!gone && tick - last < EVERY) {
      return false;
    }
    const now = { tick, ...read() };
    this.list = gone ? [now] : [...this.list.filter((x) => x.tick >= tick - SPAN), now];
    return true;
  }
}
