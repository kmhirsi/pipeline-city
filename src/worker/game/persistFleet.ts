// Putting the business's part of a save back (`Save.fleet`, SAVE.md "Machines"): the machines' numbers, the router's ports and the load balancer. A plain helper, not a `Game` method.

import { Prng } from '../../core/sim/prng';
import { restoreBalancer } from '../../features/network/sim/balancerSave';
import type { Business } from './business';
import type { Game } from './game';
import { FIRST_PLACE } from './machineKinds';
import type { Save } from './save';

/** What the business keeps about its machines (a one-PC save has none of it). */
export function restoreFleet(g: Game, s: Save): void {
  if (!s.fleet) {
    return;
  }
  const { biz } = g;
  g.name = s.fleet.firstName;
  g.place = s.fleet.firstPlace === undefined ? FIRST_PLACE : s.fleet.firstPlace;
  biz.nextMachineId = s.fleet.nextId;
  biz.focus = s.fleet.focus ?? biz.focus;
  biz.marketRng = s.fleet.clientRng === null ? null : new Prng(s.fleet.clientRng);
  biz.room.ports = { ...s.fleet.ports };
  // (a save from before the sharing with more than one machine has a split that the player made: it stays)
  biz.room.sharing = s.fleet.sharing ?? ((s.machines ?? []).length > 0 ? 'hand' : 'wait');
  restoreBalancer(biz.room.balancer, s.fleet.balancer);
}

/** The machines that took no clients still take none, once all of them are back: each one until it starts. */
export function restoreDrained(biz: Business, s: Save): void {
  for (const g of biz.machines) {
    g.draining = s.fleet?.drained?.includes(g.id) === true;
  }
}
