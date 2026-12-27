// The shapes of the Performance overlay's model: one reading for each installed part. Pure data, no drawing.

type PerfKind = 'cpu' | 'ram' | 'storage' | 'gpu' | 'nic' | 'helper';

/**
 * What a part does now. `off`: no power. `dead`: burnt out. `measuring`: there is no time between two snapshots yet (after a power-on, a load or a counter that
 * started again). `idle`: it runs and has nothing to do. `active`: its numbers mean something.
 */
export type PerfState = 'off' | 'dead' | 'measuring' | 'idle' | 'active';

export interface PerfMetric {
  key: string;
  label: string;
  /** The number in `unit`; null when there is none to give (the text says why). Rates are per second of game time. */
  value: number | null;
  /** The most the part can do, in `unit`; null when the number has no limit. */
  limit: number | null;
  /** `value` as a share of `limit`, 0 to 1. */
  share: number | null;
  unit: string;
  /** The value with its unit, as the player reads it: "0.82 IPC", "146 B/s". */
  text: string;
}

export interface PerfReading {
  /** The device id. `ram` is all the sticks together (they work as one memory); `lan` is the jack on the motherboard. */
  id: string;
  kind: PerfKind;
  name: string;
  /** The devices it reads: every stick for `ram`, none for the motherboard's jack. */
  deviceIds: string[];
  state: PerfState;
  main: PerfMetric;
  details: PerfMetric[];
  /** The share of the window in which the running program needed this part, or waited for it, 0 to 1. `BottleneckWatch` compares these. */
  strain: number;
  /** The processor only: where core 0's time went, as shares that add up to 1 (`timeOf`). */
  time?: PerfMetric[];
}
