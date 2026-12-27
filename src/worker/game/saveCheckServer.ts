// The checks of what only a server saves: its drive sets, its hot spares and the clock of its wear (persistServer.ts).

import { DRIVE_BAYS } from '../../core/sim/memmap';
import * as boardSim from '../../features/board/sim';
import { SET_IDS } from '../../features/storage/sim/driveSet';
import { isNat, isObj, isUint32 } from './saveGuards';

const isBay = (x: unknown): x is string => typeof x === 'string' && DRIVE_BAYS.some((b) => b === x);

function checkSet(s: unknown, where: string): { id: string; spec: string; slot: string; bays: string[] } {
  if (!isObj(s) || typeof s['id'] !== 'string' || !SET_IDS.includes(s['id'])) {
    throw new Error(`save: ${where} must be a drive set`);
  }
  const { id, kind, spec, port, bays, built, failed } = s,
    least = kind === 'mirror' ? 2 : 3;
  if (typeof spec !== 'string' || boardSim.getSpec(spec)?.kind !== 'storage') {
    throw new Error(`save: ${where}.spec is not a drive`);
  }
  if ((kind !== 'mirror' && kind !== 'parity') || (failed !== undefined && typeof failed !== 'boolean')) {
    throw new Error(`save: ${where} has no known kind`);
  }
  if (!isBay(port) || !Array.isArray(bays) || !bays.every((b) => isBay(b)) || bays.length < least) {
    throw new Error(`save: ${where} must name its drive bays`);
  }
  if (!Array.isArray(built) || built.length !== bays.length || !built.every((n) => isNat(n))) {
    throw new Error(`save: ${where}.built must have a number for each bay`);
  }
  return { id, spec, slot: port, bays };
}

/** Checks the `server` block and gives back the board as the OS sees it: with each set as one more drive. */
export function checkServer(server: unknown, board: boardSim.BoardJson, where: string): boardSim.BoardJson {
  if (server === undefined) {
    return board;
  }
  if (!isObj(server)) {
    throw new Error(`save: ${where}.server must be an object`);
  }
  const { sets = [], spares = [], wear } = server;
  if (!Array.isArray(sets) || !Array.isArray(spares) || !spares.every((b) => isBay(b))) {
    throw new Error(`save: ${where}.server must have lists of sets and spare bays`);
  }
  if (wear !== undefined && !(isObj(wear) && isNat(wear['left']) && isUint32(wear['rng']))) {
    throw new Error(`save: ${where}.server.wear must be {left, rng}`);
  }
  const list = sets.map((s, i) => checkSet(s, `${where}.server.sets[${i}]`)),
    bays = [...spares, ...list.flatMap((s) => s.bays)];
  if (new Set(bays).size !== bays.length || new Set(list.map((s) => s.id)).size !== list.length) {
    throw new Error(`save: ${where}.server names a bay or a set two times`);
  }
  return { ...board, devices: [...board.devices, ...list.map(({ id, spec, slot }) => ({ id, spec, slot }))] };
}
