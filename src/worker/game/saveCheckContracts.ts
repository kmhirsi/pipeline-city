// The checks of the saved cloud-storage contracts: the open offers and the running ones.

import * as contractBook from '../../features/economy/sim/contracts';
import { isAmount, isNat, isObj, isUint32 } from './saveGuards';

const TERM_NUMBERS = [
  'seed',
  'blocks',
  'duration',
  'readEvery',
  'readDeadline',
  'readTicks',
  'minDriveTier',
  'maxMisses',
];

/** The terms that an offer and a running contract share. */
function checkTerms(c: Record<string, unknown>, where: string): void {
  if (!contractBook.CONTRACT_KINDS.some((k) => k.id === c['kind'])) {
    throw new Error(`save: ${where}.kind is not a contract kind`);
  }
  if (typeof c['client'] !== 'string') {
    throw new TypeError(`save: ${where}.client must be a string`);
  }
  for (const k of TERM_NUMBERS) {
    if (!isNat(c[k])) {
      throw new Error(`save: ${where}.${k} must be a non-negative integer`);
    }
  }
  if (['blocks', 'duration', 'readEvery'].some((k) => Number(c[k]) < 1)) {
    throw new Error(`save: ${where} has empty terms`);
  }
  if (!isAmount(c['levelPay']) || c['levelPay'] === 0) {
    throw new Error(`save: ${where}.levelPay must be a positive number`);
  }
}

/** What a running contract is: which file on which drive, and for how long. */
function hasContractFields(a: Record<string, unknown>): boolean {
  return (
    isNat(a['id']) &&
    typeof a['deviceId'] === 'string' &&
    typeof a['drive'] === 'string' &&
    isNat(a['fileId']) &&
    isNat(a['startedAt']) &&
    isNat(a['endsAt']) &&
    typeof a['mirrored'] === 'boolean'
  );
}

/** The money, the random stream and the reads of a running contract. */
function hasContractTotals(a: Record<string, unknown>): boolean {
  const { rate, owed, rng, pending } = a;
  return (
    isAmount(rate) &&
    typeof owed === 'number' &&
    Number.isFinite(owed) &&
    isUint32(rng) &&
    ['nextRead', 'served', 'missed'].every((k) => isNat(a[k])) &&
    ['earned', 'fees'].every((k) => isAmount(a[k])) &&
    Array.isArray(pending) &&
    pending.every((p) => isObj(p) && isNat(p['due']) && isAmount(p['left']))
  );
}

function checkOffer(o: unknown, where: string): void {
  if (!isObj(o) || !['id', 'offeredAt', 'expiresAt'].every((k) => isNat(o[k]))) {
    throw new Error(`save: ${where} must be an offer`);
  }
  checkTerms(o, where);
}

/** The last read and who took it: absent in older saves. */
const hasReadFields = (a: Record<string, unknown>): boolean =>
  ['lastRead', 'readAt'].every((k) => a[k] === undefined || isNat(a[k])) &&
  ['late', 'auto'].every((k) => a[k] === undefined || typeof a[k] === 'boolean');

/** The data on its way to another drive; absent while it stays. */
function checkMove(m: unknown, where: string, machines: ReadonlySet<unknown>): void {
  if (m === undefined) {
    return;
  }
  if (!isObj(m) || typeof m['deviceId'] !== 'string' || !isNat(m['fileId']) || !isAmount(m['done'])) {
    throw new Error(`save: ${where}.move must be {deviceId, fileId, done}`);
  }
  if (!machines.has(m['machine'] ?? 1)) {
    throw new Error(`save: ${where}.move.machine is not a machine of this save`);
  }
}

function checkRunning(a: unknown, where: string, machines: ReadonlySet<unknown>): void {
  if (!isObj(a) || !hasContractFields(a) || !hasContractTotals(a) || !hasReadFields(a)) {
    throw new Error(`save: ${where} must be a running contract`);
  }
  if (!machines.has(a['machine'] ?? 1)) {
    throw new Error(`save: ${where}.machine is not a machine of this save`);
  }
  checkMove(a['move'], where, machines);
  checkTerms(a, where);
}

function isContractsBlock(c: unknown): c is { offers: unknown[]; active: unknown[] } {
  return (
    isObj(c) &&
    isNat(c['nextId']) &&
    c['nextId'] >= 1 &&
    isUint32(c['rng']) &&
    Array.isArray(c['offers']) &&
    Array.isArray(c['active'])
  );
}

/** `machines` holds the ids of the machines in the save (a contract that names none is on the first one). */
export function checkContracts(c: unknown, machines: ReadonlySet<unknown>): void {
  if (c === undefined) {
    return;
  }
  if (!isContractsBlock(c)) {
    throw new Error('save: "contracts" must be {nextId, rng, offers, active}');
  }
  for (const [i, o] of c.offers.entries()) {
    checkOffer(o, `contracts.offers[${i}]`);
  }
  for (const [i, a] of c.active.entries()) {
    checkRunning(a, `contracts.active[${i}]`, machines);
  }
}
