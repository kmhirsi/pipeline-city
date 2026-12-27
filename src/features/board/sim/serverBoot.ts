// What stops a server from starting, in the order it finds it (`bootcheck.ts` has a PC's). It has two of what a PC has one of, so one good supply and one good
// processor are enough; but a processor with no heatsink stops it, and so does a fan wall that stands still.
import { findDevices } from './board';
import type * as boardTypes from './board';
import { coolerOver, installedSupplies, workingCpus, workingSupplies } from './boardPower';
import { noPost, noPower } from './bootcheckTypes';
import type * as bootTypes from './bootcheckTypes';
import { cordOf } from './cableList';
import type * as cableListTypes from './cableList';

/** The supply bays whose cord is in. */
export const cordedBays = (board: boardTypes.Board, cables: cableListTypes.Cables): Set<string> =>
  new Set(
    installedSupplies(board)
      .map((s) => s.dev.slot)
      .filter((bay) => cables[cordOf(bay)] === true),
  );

function supplyFault(board: boardTypes.Board, cables: cableListTypes.Cables): bootTypes.BootFault[] {
  if (installedSupplies(board).length === 0) {
    return [noPower('no-psu', 'no power supply in the bays')];
  }
  if (workingSupplies(board).length === 0) {
    return [noPower('psu-burnt', 'every power supply is dead')];
  }
  return workingSupplies(board, cordedBays(board, cables)).length === 0
    ? [noPower('mains-out', 'no good power supply has its cord in')]
    : [];
}

function processorFault(board: boardTypes.Board): bootTypes.BootFault[] {
  const good = workingCpus(board);
  if (good.length === 0) {
    return findDevices(board, 'cpu').length === 0
      ? [noPost('no-cpu', 'no processor installed', 'NO CPU')]
      : [noPost('cpu-burnt', 'every processor is burnt out', 'CPU FAILED')];
  }
  return good.some((cpu) => !coolerOver(board, cpu))
    ? [noPost('no-cooler', 'a processor has no heatsink on it', 'NO CPU HEATSINK')]
    : [];
}

export function serverFaults(board: boardTypes.Board, cables: cableListTypes.Cables): bootTypes.BootFault[] {
  const fans = findDevices(board, 'fan').some((d) => d.burnt !== true);
  return [
    ...supplyFault(board, cables),
    ...processorFault(board),
    ...(fans ? [] : [noPost('no-fans', 'no fan turns in the fan wall', 'NO FANS')]),
  ];
}
