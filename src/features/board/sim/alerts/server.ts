// The words of what stops a server from starting (`serverBoot.ts`), and of its loose cords. A PC's are in `setup.ts`. Pure.
import { deviceSpec } from '../board';
import { coolerOver, installedSupplies, workingCpus } from '../boardPower';
import { bootFaults } from '../bootcheck';
import { cordOf } from '../cableList';
import type { Board, BootFaultId, Cables, DeviceKind, InstalledDevice } from '../index';
import { nounOf, placeName } from '../serverWear';
import type { Alert } from './types';
import { alertOf, sentence } from './words';

type Words = Pick<Alert, 'title' | 'text' | 'fix'> & Partial<Alert>;

const missing = (wants: Alert['wants'], at: string, words: Words): Words => ({ ...words, wants, at, unfinished: true });

/** The empty heatsink seat over the first processor that has none. */
const bareSeat = (board: Board): string => {
  const bare = workingCpus(board).find((cpu) => !coolerOver(board, cpu));
  return bare === undefined ? 'heatsink-s0' : bare.slot.replace('socket', 'heatsink');
};

const FAULTS: Partial<Record<BootFaultId, (board: Board) => Words>> = {
  'board-dead': () => ({
    title: 'Board is dead',
    text: "The board's voltage regulators burnt out. Nothing powers on.",
    fix: 'Fit a new server board.',
    at: 'vrm',
  }),
  'no-psu': () =>
    missing('psu', 'psu-bay0', {
      title: 'No power supply',
      text: 'Without a power supply the server does not start.',
      fix: 'Push a power supply into a bay at the back.',
    }),
  'mains-out': (board) => {
    const supply = installedSupplies(board)[0]?.dev,
      dev = supply?.id ?? null;
    return {
      title: 'No power cord is in',
      text: 'The power supplies get nothing from the wall, so the server does not start.',
      fix: 'Plug a cord into each power supply.',
      part: dev,
      at: dev,
      ...(supply === undefined ? {} : { cable: cordOf(supply.slot) }),
      unfinished: true,
    };
  },
  'no-cpu': () =>
    missing('cpu', 'socket-s0', {
      title: 'No processor',
      text: 'Without a processor the server does not start. One is enough.',
      fix: 'Fit a server processor in a socket.',
    }),
  'no-cooler': (board) =>
    missing('cooler', bareSeat(board), {
      title: 'No heatsink on a processor',
      text: 'Each processor needs its own heatsink, or the server does not start.',
      fix: 'Fit a server heatsink on it.',
    }),
  'no-fans': () =>
    missing('fan', 'fan-bay0', {
      title: 'No fan turns',
      text: 'Only the fan wall cools a server, so it does not start without a fan.',
      fix: 'Push the fans into their bays.',
    }),
  'no-ram': () =>
    missing('ram', 'dimm0', {
      title: 'No memory',
      text: 'Without memory that works the server does not start.',
      fix: 'Fit a stick of ECC memory.',
    }),
};

/** The words for a fault that stops the start of a server, or undefined when another alert says it. */
export const serverFault = (board: Board, id: BootFaultId): Words | undefined => FAULTS[id]?.(board);

/** How the player changes a part that wears out: all but the memory comes out while the server runs. */
export const changeIt = (kind: DeviceKind): string =>
  kind === 'ram'
    ? 'Turn the server off and fit a new one.'
    : 'Pull it out and push a new one in. The server can stay on.';

/** A part that wore out, among the dead parts of a machine (`burntAlerts`). */
export function wornOut(d: InstalledDevice): Alert {
  const noun = nounOf(d);
  return alertOf({
    id: 'burnt',
    level: 'warn',
    title: `${sentence(noun)} is dead`,
    text: `The ${noun} in ${placeName(d.slot)} wore out.`,
    fix: changeIt(deviceSpec(d).kind),
    part: d.id,
    at: d.id,
  });
}

/** A supply that works but has no cord, while another one runs the server: it does not share the load, and cannot help if the other one fails. */
export function cordAlerts(board: Board, cables: Cables): Alert[] {
  if (bootFaults(board, cables).some((f) => f.id === 'mains-out')) {
    return [];
  }
  return installedSupplies(board)
    .filter(({ dev }) => dev.burnt !== true && cables[cordOf(dev.slot)] !== true)
    .map(({ dev }) =>
      alertOf({
        id: 'cord-out',
        level: 'warn',
        title: 'Power cord not plugged in',
        text: 'This power supply gives nothing. If the other one fails, the server stops.',
        fix: 'Plug its cord in.',
        part: dev.id,
        at: dev.id,
        cable: cordOf(dev.slot),
        unfinished: true,
      }),
    );
}
