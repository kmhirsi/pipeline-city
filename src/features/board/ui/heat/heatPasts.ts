// The last minutes of every machine for the Airflow overlay, on one clock. Main thread only, never saved.
import { HeatHistory, HOLE } from './heatHistory';

/** Each machine counts its own ticks from the day it was bought. */
export class HeatPasts {
  private readonly all = new Map<number, HeatHistory>();
  private clock = 0;
  private machine: number | null = null;
  private tick = 0;

  of(machine: number): HeatHistory {
    const own = this.all.get(machine) ?? new HeatHistory();
    this.all.set(machine, own);
    return own;
  }

  /** A snapshot of the machine in view came, at its own tick: the time on the common clock. */
  time(machine: number, tick: number): number {
    if (machine === this.machine) {
      // (another game was loaded: every plot starts over)
      this.clock += tick < this.tick ? HOLE + 1 : tick - this.tick;
    }
    this.machine = machine;
    this.tick = tick;
    return this.clock;
  }
}
