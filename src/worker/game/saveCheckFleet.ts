// The checks of a business with several machines: the machines after the first one, and what the business keeps about them.

import { checkBalancer } from '../../features/network/sim/balancerSave';
import { CLIENT_PORTS } from '../../features/network/sim/ports';
import { SHARING_WAYS } from '../../features/network/sim/sharing';
import { MACHINE_NAME_MAX } from './machineKinds';
import { checkDisks } from './saveCheckDisks';
import { checkVideo } from './saveCheckGame';
import { checkKeys, checkPlugged } from './saveCheckKeys';
import { checkBoard, checkCables, checkOs, checkWaiting } from './saveCheckMachine';
import { checkServer } from './saveCheckServer';
import { isAmount, isNat, isObj, isUint32 } from './saveGuards';

type Raw = Readonly<Record<string, unknown>>;

const isName = (x: unknown): boolean => typeof x === 'string' && x.length > 0 && x.length <= MACHINE_NAME_MAX;

const isKind = (x: unknown): boolean => x === 'pc' || x === 'server';

/** The plain fields of a machine; its parts are checked after. */
const hasMachineFields = (m: Raw): boolean =>
  isNat(m['id']) &&
  m['id'] > 1 &&
  isKind(m['kind']) &&
  isName(m['name']) &&
  isNat(m['seed']) &&
  isUint32(m['prngState']) &&
  isNat(m['errors']) &&
  typeof m['tripped'] === 'boolean' &&
  (m['lan'] === null || typeof m['lan'] === 'string') &&
  isAmount(m['wh']);

function checkMachine(m: unknown, where: string): number {
  if (!isObj(m) || !hasMachineFields(m)) {
    throw new Error(`save: ${where} must be a machine`);
  }
  const board = checkBoard(m['board']);
  checkCables(m['cables']);
  checkVideo(m['video']);
  checkPlugged(m['plugged']);
  const seen = checkServer(m['server'], board, where);
  checkOs(m['os'], seen);
  checkDisks(m['disks'], seen);
  checkKeys(m['spool'], `${where}.spool`);
  checkWaiting(m['waiting']);
  return Number(m['id']);
}

function isPortTable(ports: unknown, ids: ReadonlySet<number>): boolean {
  return (
    isObj(ports) &&
    Object.entries(ports).every(([type, id]) => CLIENT_PORTS.some((p) => p.id === type) && isNat(id) && ids.has(id))
  );
}

function checkFleetBlock(fleet: unknown, ids: ReadonlySet<number>): void {
  if (
    !isObj(fleet) ||
    !isNat(fleet['nextId']) ||
    fleet['nextId'] <= Math.max(...ids) ||
    !isName(fleet['firstName']) ||
    (fleet['clientRng'] !== null && !isUint32(fleet['clientRng']))
  ) {
    throw new Error('save: "fleet" must be {nextId, firstName, clientRng, ports}');
  }
  if (!isPortTable(fleet['ports'], ids)) {
    throw new Error('save: "fleet.ports" must map types of client to machines');
  }
  const { focus, sharing } = fleet;
  if (sharing !== undefined && !SHARING_WAYS.some((x) => x === sharing)) {
    throw new Error('save: "fleet.sharing" must be wait, on or hand');
  }
  if (focus !== undefined && !(isNat(focus) && ids.has(focus))) {
    throw new Error('save: "fleet.focus" must be the id of a machine');
  }
  const { drained } = fleet;
  if (drained !== undefined && !(Array.isArray(drained) && drained.every((id) => isNat(id) && ids.has(id)))) {
    throw new Error('save: "fleet.drained" must be a list of machines');
  }
  checkBalancer(fleet['balancer'], ids);
}

/** Checks `machines` and `fleet`, and gives back the ids of all machines (the first one is 1). */
export function checkFleet(s: Raw): ReadonlySet<number> {
  const { machines = [], fleet } = s;
  if (!Array.isArray(machines)) {
    throw new TypeError('save: "machines" must be a list');
  }
  const all = [1, ...machines.map((m, i) => checkMachine(m, `machines[${i}]`))];
  const ids = new Set(all);
  if (ids.size !== all.length) {
    throw new Error('save: two machines have the same id');
  }
  if (fleet !== undefined || machines.length > 0) {
    checkFleetBlock(fleet, ids);
  }
  return ids;
}
