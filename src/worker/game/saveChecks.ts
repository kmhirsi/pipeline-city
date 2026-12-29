// Validation of a migrated save (untrusted input): one check per block. The order decides which error a bad save reports.

import { checkBusiness } from '../../features/business/sim/businessSave';
import { checkOrders } from '../../features/economy/sim/orders/ordersSave';
import { checkContracts } from './saveCheckContracts';
import { checkDisks } from './saveCheckDisks';
import { checkFleet } from './saveCheckFleet';
import {
  checkCounters,
  checkLastCompleted,
  checkLevels,
  checkRecords,
  checkSandbox,
  checkVideo,
} from './saveCheckGame';
import { checkKeys, checkNet, checkPlugged } from './saveCheckKeys';
import {
  checkBill,
  checkBoard,
  checkCables,
  checkInventory,
  checkOs,
  checkProgress,
  checkWaiting,
} from './saveCheckMachine';
import type { Save } from './saveTypes';
import { checkPlaces, checkSite } from './site/siteSave';

/** Throws an Error with a clear message at the first bad field. */
export function checkSave(s: Readonly<Record<string, unknown>>): asserts s is Readonly<Record<string, unknown>> & Save {
  checkVideo(s['video']);
  checkWaiting(s['waiting']);
  checkNet(s['net']);
  checkSandbox(s);
  checkLevels(s);
  checkRecords(s);
  checkCounters(s);
  const board = checkBoard(s['board']);
  checkInventory(s['inventory']);
  checkCables(s['cables']);
  checkProgress(s['progress']);
  checkKeys(s['tray'], 'tray');
  checkPlugged(s['plugged']);
  checkOs(s['os'], board);
  checkBill(s['bill']);
  checkDisks(s['disks'], board);
  checkContracts(s['contracts'], checkFleet(s));
  checkOrders(s['orders']);
  checkSite(s);
  checkPlaces(s);
  checkLastCompleted(s['lastCompleted']);
  checkBusiness(s['business']);
}
