// The desk's monitor: a fixed peripheral, like the keyboard. Each board has it as a device from the start, so the power, the thermal model and the
// snapshot count it. The player does not buy, fit or remove it.
import type { Board, InstalledDevice } from './board';
import { getSpec } from './specs';

/** The monitor's instance id: one stands on the desk of every machine. */
export const MONITOR_ID = 'monitor';

export const builtInMonitor = (): InstalledDevice => ({
  id: MONITOR_ID,
  spec: 'display1',
  slot: 'display0',
  clock: 1,
});

/** The parts of the machine: every device the player fits and takes out (all but the desk's monitor). */
export const machineParts = (board: Board): InstalledDevice[] => board.devices.filter((d) => d.id !== MONITOR_ID);

/** The devices of a save, with the desk's monitor first when the save has none. */
export const withMonitor = (devices: InstalledDevice[]): InstalledDevice[] =>
  devices.some((d) => getSpec(d.spec)?.kind === 'display') ? devices : [builtInMonitor(), ...devices];
