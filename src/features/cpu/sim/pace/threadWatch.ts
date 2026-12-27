// What one thread of a pipeline does, for the timing map (watch.ts): the cycles and the instructions of a stretch, as a whole and in each part of its code.

import type { Core } from '../core';
import { spaceOf } from './lane';
import { regionOf } from './regions';
import type * as regionTypes from './regions';
import type * as tableTypes from './table';

const NOBODY = -3;

/** The address space of core `c`, or `NOBODY` while it is parked. */
const spaceNow = (c: Core): number => (c.intc.parked ? NOBODY : spaceOf(c));

export class ThreadWatch {
  /** What it runs in this stretch, or null while it is parked. */
  run: tableTypes.Workload | null = null;
  private regions: regionTypes.Regions | null = null;
  /** The pace that the map has for the thread in this stretch. */
  private pace = 0;
  private space = NOBODY;
  /** Its instructions at the start of the stretch. */
  private from = 0;
  /** The part of the code that it is in, since which cycle of the stretch, and its instructions up to then. */
  private region = 0;
  private since = 0;
  private before = 0;

  constructor(readonly core: Core) {}

  /** The instructions of the stretch so far. */
  get instructions(): number {
    return this.core.retired - this.from;
  }

  /** A stretch starts: what the thread runs in it. */
  open(workload: (c: Core) => tableTypes.Workload): void {
    const { core } = this;
    this.space = spaceNow(core);
    this.run = this.space === NOBODY ? null : workload(core);
    this.regions = null;
    this.from = core.retired;
    this.region = regionOf(core.at);
    this.since = 0;
    this.before = this.from;
  }

  /** The company of the thread in this stretch. Its parts are looked at when the map has a pace for it already. */
  place(table: tableTypes.PaceTable, place: number): void {
    const entry = this.run && table.entry(this.run.name);
    if (this.run && entry && entry.mean !== null) {
      this.regions = entry.regions;
      this.pace = table.pace(this.run, place);
    }
  }

  /** After a cycle, the one with number `now` in the stretch: true when the thread changed its address space, parked or woke. */
  look(now: number): boolean {
    if (this.space !== spaceNow(this.core)) {
      return true;
    }
    if (this.regions !== null && this.region !== regionOf(this.core.at)) {
      this.leave(now);
    }
    return false;
  }

  /** It goes to another part of its code: what it did in the last one goes into the map. */
  leave(now: number): void {
    const { at, retired } = this.core;
    this.regions?.add(this.region, { cycles: now - this.since, instructions: retired - this.before }, this.pace);
    this.region = regionOf(at);
    this.since = now;
    this.before = retired;
  }
}
