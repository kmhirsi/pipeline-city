// Shared rigs with several machines in one business (not a test file).

import type { EconomyConfig } from '../../features/economy/sim/economy';
import { Game } from './game';
import { netRig } from './testkit';
import type { MachineKind, Result } from './types';

function accepted<T>(r: Result<T>, what: string): { ok: true } & T {
  if (!r.ok) {
    throw new Error(`${what}: ${r.reason}`);
  }
  return r;
}

const PARTS = ['board1', 'board2', 'psu1', 'cpu1', 'cooler0', 'fan92', 'ram1', 'ram2', 'ssd1', 'os1'];

/** Fits a bare machine out like `netRig` does the first one, with its ethernet cable in the router, and switches it on. */
export function fitOut(g: Game): void {
  for (const id of PARTS) {
    const { invId } = accepted(g.purchase(id), `purchase ${id}`);
    accepted(g.install(invId), `install ${id}`);
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  accepted(g.connectCable('lan'), 'lan');
  accepted(g.powerButton(), 'power');
}

export interface FleetOptions {
  isp?: string;
  router?: string;
  seed?: number;
  economy?: Partial<EconomyConfig>;
}

/** A business with a machine of each of these kinds, all fitted out, on and linked to the router. The first is always a PC. */
export function fleetRig(more: readonly MachineKind[], opts: FleetOptions = {}): Game[] {
  const first = netRig('ssd1', opts);
  for (const [i, kind] of more.entries()) {
    fitOut(Game.join(first.biz, { id: i + 2, kind, name: `${kind} ${i + 2}` }));
  }
  const { machines } = first.biz;
  for (let i = 0; i < 4000 && !machines.every((g) => g.linkUsable); i++) {
    first.advanceBaseTick();
  }
  const down = machines.find((g) => !g.linkUsable);
  if (down) {
    throw new Error(`${down.name} has no link: ${down.link.reason}`);
  }
  return machines;
}
