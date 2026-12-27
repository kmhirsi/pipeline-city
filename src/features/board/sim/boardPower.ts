// The board's power: what its parts draw, what its supplies give, and which processors work. Pure, like board.ts.
import type * as boardTypes from './board';
import { deviceSpec, findDevices, isServer, specOfDevice } from './board';
import type * as specsTypes from './specs';
import { BOARD_TIERS, CASE_TIERS, cardLeads } from './specs';

/** What the board takes for itself while it runs, W: only a server's. */
export const boardOwnW = ({ tier }: Pick<boardTypes.Board, 'tier'>): number => BOARD_TIERS[tier]?.ownW ?? 0;

/** Rated load (W, at base clocks) of everything except the PSU. */
export function ratedLoadW(board: boardTypes.Board, extra?: specsTypes.DeviceSpec): number {
  let w = boardOwnW(board) + (extra && extra.kind !== 'psu' ? extra.loadW : 0);
  for (const d of board.devices) {
    const s = deviceSpec(d);
    if (s.kind !== 'psu') {
      w += s.loadW;
    }
  }
  return w;
}

/** PCIe power leads the working GPUs and NPUs on the board take together (burnt cards count out). */
export function pcieLeadsNeeded(board: boardTypes.Board): number {
  let n = 0;
  for (const d of board.devices) {
    const s = deviceSpec(d);
    n += d.burnt !== true && (s.kind === 'gpu' || s.kind === 'npu') ? cardLeads(s) : 0;
  }
  return n;
}

export interface Supply {
  dev: boardTypes.InstalledDevice;
  spec: specsTypes.PsuSpec;
}

/** Every supply that is fitted, burnt ones too, in the order of their bays. */
export const installedSupplies = (board: boardTypes.Board): Supply[] =>
  findDevices(board, 'psu')
    .toSorted((a, b) => a.slot.localeCompare(b.slot))
    .map((dev) => ({ dev, spec: specOfDevice(dev, 'psu') }));

/** The supply of a PC; of a server, the first one. */
export const installedPsu = (board: boardTypes.Board): Supply | null => installedSupplies(board)[0] ?? null;

/**
 * The supplies that work: not burnt, and with power at their cord. `fed` is the bays whose cord has power (absent: all of them). A PC has one supply;
 * those of a server share its load, and one is enough to run it.
 */
export const workingSupplies = (board: boardTypes.Board, fed?: ReadonlySet<string>): Supply[] =>
  installedSupplies(board).filter((s) => s.dev.burnt !== true && fed?.has(s.dev.slot) !== false);

export const supplyWatts = (supplies: readonly Supply[]): number => supplies.reduce((w, s) => w + s.spec.watts, 0);

/** The PCIe power leads there are: the PC supply's own, or those of a server's power board. */
export const pcieLeadsHave = (board: boardTypes.Board): number =>
  CASE_TIERS[board.caseTier]?.rack?.pcieLeads ?? installedPsu(board)?.spec.pcieLeads ?? 0;

/** The processors that work, in the order of their sockets. A PC has one socket; a server runs with one of its two. The machine is built from this list (`apply.ts`). */
export const workingCpus = (board: boardTypes.Board): boardTypes.InstalledDevice[] =>
  findDevices(board, 'cpu')
    .filter((d) => d.burnt !== true)
    .toSorted((a, b) => a.slot.localeCompare(b.slot));

/** Is this the cooler of this processor? A PC has one cooler, a server's socket has a heatsink of its own. */
export const cooledBy = (
  board: boardTypes.Board,
  cpu: Pick<boardTypes.InstalledDevice, 'slot'>,
  cooler: Pick<boardTypes.InstalledDevice, 'slot'>,
): boolean => !isServer(board) || cooler.slot === cpu.slot.replace('socket', 'heatsink');

/** The working cooler over a processor. */
export const coolerOver = (
  board: boardTypes.Board,
  cpu: boardTypes.InstalledDevice,
): boardTypes.InstalledDevice | undefined =>
  findDevices(board, 'cooler').find((c) => c.burnt !== true && cooledBy(board, cpu, c));

/** The parts of a server that come out and go in while it runs. */
const HOT_SLOTS: ReadonlySet<string> = new Set(['psu-bay', 'fan-bay']);
export const hotSwap = (spec: specsTypes.DeviceSpec): boolean => spec.kind === 'storage' || HOT_SLOTS.has(spec.slot);
