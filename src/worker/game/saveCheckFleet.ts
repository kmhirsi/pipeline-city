// The checks of a business with several machines: the machines after the first one, and what the business keeps about them.

import { checkBalancer } from '../../features/network/sim/balancerSave';
import { CLIENT_PORTS } from '../../features/network/sim/ports';
import { MACHINE_NAME_MAX, MACHINE_PLACES } from './machineKinds';
import { checkDisks } from './saveCheckDisks';
import { checkVideo } from './saveCheckGame';
import { checkKeys, checkPlugged } from './saveCheckKeys';
import { checkBoard, checkCables, checkOs } from './saveCheckMachine';
import { checkServer } from './saveCheckServer';
import { isAmount, isNat, isObj, isUint32 } from './saveGuards';

type Raw = Readonly<Record<string, unknown>>;

const isName = (x: unknown): boolean => typeof x === 'string' && x.length > 0 && x.length <= MACHINE_NAME_MAX;

const isKind = (x: unknown): x is keyof typeof MACHINE_PLACES =>
  typeof x === 'string' && Object.hasOwn(MACHINE_PLACES, x);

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

function checkMachine(m: unknown, where: string): { id: number; kind: string } {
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
  return { id: Number(m['id']), kind: String(m['kind']) };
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
  const { focus } = fleet;
  if (focus !== undefined && !(isNat(focus) && ids.has(focus))) {
    throw new Error('save: "fleet.focus" must be the id of a machine');
  }
  checkBalancer(fleet['balancer'], ids);
}

/** Checks `machines` and `fleet`, and gives back the ids of all machines (the first one is 1). */
export function checkFleet(s: Raw): ReadonlySet<number> {
  const { machines = [], fleet } = s;
  if (!Array.isArray(machines)) {
    throw new TypeError('save: "machines" must be a list');
  }
  const all = [{ id: 1, kind: 'pc' }, ...machines.map((m, i) => checkMachine(m, `machines[${i}]`))];
  const ids = new Set(all.map((m) => m.id));
  if (ids.size !== all.length) {
    throw new Error('save: two machines have the same id');
  }
  for (const [kind, places] of Object.entries(MACHINE_PLACES)) {
    if (all.filter((m) => m.kind === kind).length > places) {
      throw new Error(`save: more than ${places} machines of the kind "${kind}"`);
    }
  }
  if (fleet !== undefined || machines.length > 0) {
    checkFleetBlock(fleet, ids);
  }
  return ids;
}
