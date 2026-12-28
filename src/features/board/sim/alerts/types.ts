// One thing that is wrong with a machine. The game and Build my PC show the same list (`alerts.ts`).
import type { DeviceKind } from '../specs';

/** `bad`: the machine does not start, stops, or breaks a part. `warn`: it runs, but badly. */
export type AlertLevel = 'bad' | 'warn';

export interface Alert {
  /** What is wrong (`fan-out`, `no-cpu`, `psu-trip`, `hot-throttle`...). Two parts with the same trouble have the same id and another `at`. */
  id: string;
  level: AlertLevel;
  /** A few words: what happens. */
  title: string;
  /** The sentence that says why, and what the machine does. */
  text: string;
  /** What the player does about it. */
  fix: string;
  /** The device it is about (a click picks it); null when no fitted part is. */
  part: string | null;
  /** Where the mark stands: a world id (a device, an empty socket, a region of the board) or `seat.<cable>`, the socket of a cable. Null: nowhere, the lists say it. */
  at: string | null;
  /** A part that is not fitted yet or a cable that is not plugged yet: the build in progress. */
  unfinished: boolean;
  /** The cable that is out, when the mark stands at another thing (a fan that does not turn). */
  cable?: string;
  /** The kind of part that is missing. */
  wants: DeviceKind | null;
}
