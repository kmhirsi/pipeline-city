// The load balancer in the save (`Save.fleet.balancer`, src/worker/SAVE.md): there once the player has the program.

import { isNat, isObj } from '@/worker/game/saveGuards';
import { SHARE_WAYS } from './balancer';
import type * as balancerTypes from './balancer';
import { CLIENT_PORTS } from './ports';

export interface SavedBalancer {
  machine: number | null;
  how: balancerTypes.Balancing;
  groups: balancerTypes.Balancer['groups'];
  /** The machine that got the last client of each type (it says who is next in turn). */
  last: balancerTypes.Balancer['last'];
}

export function savedBalancer(b: balancerTypes.Balancer): { balancer?: SavedBalancer } {
  const { owned, machine, how, groups, last } = b;
  return owned ? { balancer: structuredClone({ machine, how, groups, last }) } : {};
}

export function restoreBalancer(b: balancerTypes.Balancer, saved: SavedBalancer | undefined): void {
  if (saved) {
    Object.assign(b, structuredClone(saved), { owned: true });
  }
}

const byType = (x: unknown, isValue: (v: unknown) => boolean): boolean =>
  isObj(x) && Object.entries(x).every(([type, v]) => CLIENT_PORTS.some((p) => p.id === type) && isValue(v));

/** `ids`: the machines of the business. */
export function checkBalancer(raw: unknown, ids: ReadonlySet<number>): void {
  if (raw === undefined) {
    return;
  }
  const isMachine = (x: unknown): x is number => isNat(x) && ids.has(x);
  const isGroup = (x: unknown): boolean =>
    Array.isArray(x) && x.length > 1 && new Set(x).size === x.length && x.every((id) => isMachine(id));
  if (
    !isObj(raw) ||
    (raw['machine'] !== null && !isMachine(raw['machine'])) ||
    !SHARE_WAYS.some((how) => how === raw['how']) ||
    !byType(raw['groups'], isGroup) ||
    !byType(raw['last'], isNat)
  ) {
    throw new Error('save: "fleet.balancer" must be {machine, how, groups, last}, with machines of the business');
  }
}
