// What stops the machine from starting: the power button's check and the self-test (POST) read the first fault, the alerts (`alerts/`) read them all.
import { findDevices, specOfDevice } from './board';
import { installedPsu, pcieLeadsNeeded } from './boardPower';
import type * as boardTypes from './board';
import { PCIE_LEADS } from './cableList';
import type * as cableListTypes from './cableList';
import { reachableRamBytes, socketCpus } from './sockets';

type Board = boardTypes.Board;
type Cables = cableListTypes.Cables;

export type BootFaultId =
  | 'board-dead'
  | 'no-psu'
  | 'psu-burnt'
  | 'atx-out'
  | 'mains-out'
  | 'no-cpu'
  | 'cpu-burnt'
  | 'no-cooler'
  | 'pump-out'
  | 'cpu-power-out'
  | 'no-ram'
  | 'leads-out';

/** One thing that stops the start. `power`: the machine gets no power at all; else the self-test fails, and `short` is the line the PCH shows on the monitor. */
export interface BootFault {
  id: BootFaultId;
  power: boolean;
  reason: string;
  short: string;
}

export interface BootCheck {
  /** Set if the machine gets no power at all (the power button does nothing). */
  noPower: string | null;
  /** Set if it powers on but POST cannot pass; `short` is the line the PCH shows on the monitor. */
  post: { reason: string; short: string } | null;
}

const noPower = (id: BootFaultId, reason: string): BootFault => ({ id, power: true, reason, short: '' });
const noPost = (id: BootFaultId, reason: string, short: string): BootFault => ({ id, power: false, reason, short });

/** The PCIe leads that the fitted cards need and that are not plugged. */
export const leadsOut = (board: Board, cables: Cables): cableListTypes.PcieLeadId[] =>
  PCIE_LEADS.slice(0, pcieLeadsNeeded(board)).filter((id) => cables[id] !== true);

function powerFaults(board: Board, cables: Cables): BootFault[] {
  const out: BootFault[] = [],
    psu = installedPsu(board);
  if (board.burnt === true) {
    out.push(noPower('board-dead', 'board dead: replace the board'));
  }
  if (!psu) {
    return [...out, noPower('no-psu', 'no PSU installed')];
  }
  if (psu.dev.burnt === true) {
    out.push(noPower('psu-burnt', 'the PSU is burnt out'));
  }
  if (cables['atx'] !== true) {
    out.push(noPower('atx-out', 'the 24-pin ATX cable is not connected'));
  }
  if (cables['pcmains'] !== true) {
    out.push(noPower('mains-out', 'the PC power cord is not plugged into the wall'));
  }
  return out;
}

/** The processor, its cooler and its power. With no processor the rest has nothing to serve. */
function cpuFaults(board: Board, cables: Cables): BootFault[] {
  const cpu = socketCpus(board)[0] ?? findDevices(board, 'cpu')[0]; // a server starts on the processor that works
  if (!cpu) {
    return [noPost('no-cpu', 'no CPU installed', 'NO CPU')];
  }
  const out: BootFault[] = [],
    coolers = findDevices(board, 'cooler');
  if (cpu.burnt === true) {
    out.push(noPost('cpu-burnt', 'the CPU is burnt out', 'CPU FAILED'));
  }
  if (!coolers.some((d) => d.burnt !== true)) {
    out.push(noPost('no-cooler', 'no CPU cooler installed: it mounts on the CPU', 'NO CPU COOLER'));
  }
  // an air heatsink still cools without its fans (the CPU runs hot); a liquid loop's pump must run
  else if (cables['cpufan'] !== true && coolers.some((d) => specOfDevice(d, 'cooler').loop !== undefined)) {
    out.push(noPost('pump-out', 'the pump cable is not connected: plug it into the CPU_FAN header', 'NO CPU FAN'));
  }
  if (cables['cpu'] !== true) {
    out.push(noPost('cpu-power-out', 'the 8-pin CPU power cable is not connected', 'NO CPU POWER'));
  }
  return out;
}

/** Everything that stops this board with these cables from starting, in the order the machine finds it (burnt parts count as missing). */
export function bootFaults(board: Board, cables: Cables): BootFault[] {
  const out = [...powerFaults(board, cables), ...cpuFaults(board, cables)];
  if (!findDevices(board, 'ram').some((d) => d.burnt !== true)) {
    out.push(noPost('no-ram', 'no working RAM installed', 'NO RAM'));
  } else if (reachableRamBytes(board) === 0) {
    out.push(noPost('no-ram', 'all the RAM is in the slots of the empty processor socket: move it', 'NO RAM'));
  }
  const missing = leadsOut(board, cables).length;
  if (missing > 0) {
    out.push(
      noPost(
        'leads-out',
        `a card needs PCIe power and ${missing} lead${missing === 1 ? ' is' : 's are'} not connected`,
        'GPU power cable',
      ),
    );
  }
  return out;
}

/** What stops the machine booting with this board and these cables: the first fault of each stage. */
export function bootCheck(board: Board, cables: Cables): BootCheck {
  const all = bootFaults(board, cables),
    post = all.find((f) => !f.power);
  return {
    noPower: all.find((f) => f.power)?.reason ?? null,
    post: post ? { reason: post.reason, short: post.short } : null,
  };
}
