// Buying and naming machines. Not on sale yet: the shop has no price for one, so both are refused unless the game was started with the dev flag
// (`GameOptions.fleet`, `init {fleet: true}`). A save with several machines loads and runs without the flag.

import type { Business } from './business';
import { Game } from './game';
import { MACHINE_NAME_MAX, MACHINE_PLACES } from './machineKinds';
import type { MachineKind, Result } from './types';

const LABEL: Readonly<Record<MachineKind, string>> = { pc: 'PC', server: 'Server' };

const NOT_ON_SALE = 'machines are not on sale yet';

/** The name as it is kept, or null when it is empty or too long. */
function cleanName(name: string): string | null {
  const text = name.trim();
  return text.length > 0 && text.length <= MACHINE_NAME_MAX ? text : null;
}

/** One more machine: a case with its board and two fans, off, in the next free place for its kind. The player fits it out from the shelf. */
export function buyMachine(biz: Business, kind: MachineKind, name?: string): Result<{ machine: number }> {
  if (!biz.fleet) {
    return { ok: false, reason: NOT_ON_SALE };
  }
  if (!Object.hasOwn(MACHINE_PLACES, kind)) {
    return { ok: false, reason: `unknown kind of machine "${kind}"` };
  }
  const have = biz.machines.filter((g) => g.kind === kind).length;
  if (have >= MACHINE_PLACES[kind]) {
    return { ok: false, reason: `no place for another one: the room holds ${MACHINE_PLACES[kind]} of this kind` };
  }
  const called = cleanName(name ?? `${LABEL[kind]} ${have + 1}`);
  if (called === null) {
    return { ok: false, reason: `a name has 1 to ${MACHINE_NAME_MAX} characters` };
  }
  return { ok: true, machine: Game.join(biz, { id: biz.nextMachineId, kind, name: called }).id };
}

export function nameMachine(g: Game, name: string): Result {
  if (!g.biz.fleet) {
    return { ok: false, reason: NOT_ON_SALE };
  }
  const called = cleanName(name);
  if (called === null) {
    return { ok: false, reason: `a name has 1 to ${MACHINE_NAME_MAX} characters` };
  }
  g.name = called;
  return { ok: true };
}
