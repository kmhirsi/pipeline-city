// The load balancer in the save (`Save.fleet.balancer`, src/worker/SAVE.md): there once the player has the program.

import { isNat, isObj } from '@/worker/game/saveGuards';
import { SHARE_WAYS } from './balancer';
import type * as balancerTypes from './balancer';
import { CLIENT_PORTS } from './ports';

export interface SavedBalancer {
  machine: number | null;
  how: balancerTypes.Balancing;
  groups: balancerTypes.Balancer['groups'];
  /** The player has switched it off. Optional and additive: absent means on. (An older save also has `last`, whose turn it was: nobody reads it.) */
  off?: true;
}

export function savedBalancer(b: balancerTypes.Balancer): { balancer?: SavedBalancer } {
  const { owned, machine, how, groups, off } = b;
  return owned ? { balancer: structuredClone({ machine, how, groups, ...(off ? { off } : {}) }) } : {};
}

export function restoreBalancer(b: balancerTypes.Balancer, saved: SavedBalancer | undefined): void {
  if (saved) {
    const { machine, how, groups, off = false } = structuredClone(saved);
    Object.assign(b, { owned: true, machine, how, groups, off });
  }
}

/** `ids`: the machines of the business. */
export function checkBalancer(raw: unknown, ids: ReadonlySet<number>): void {
  if (raw === undefined) {
    return;
  }
  const isMachine = (x: unknown): x is number => isNat(x) && ids.has(x);
  const isGroup = (x: unknown): boolean =>
    Array.isArray(x) && x.length > 1 && new Set(x).size === x.length && x.every((id) => isMachine(id));
  const hasGroups = (x: unknown): boolean =>
    isObj(x) && Object.entries(x).every(([type, v]) => CLIENT_PORTS.some((p) => p.id === type) && isGroup(v));
  if (
    !isObj(raw) ||
    (raw['machine'] !== null && !isMachine(raw['machine'])) ||
    !SHARE_WAYS.some((how) => how === raw['how']) ||
    !hasGroups(raw['groups']) ||
    (raw['off'] !== undefined && raw['off'] !== true)
  ) {
    throw new Error('save: "fleet.balancer" must be {machine, how, groups}, with machines of the business');
  }
}
