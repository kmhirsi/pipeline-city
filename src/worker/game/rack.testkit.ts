// A business with a rack of servers, for the tests (not a test file).

import { Game } from './game';
import { fitServer, SERVER_PARTS } from './server.testkit';
import type { FleetOptions } from './fleet.testkit';
import { netRig } from './testkit';

export interface RackOptions extends FleetOptions {
  /** Servers in the half rack. */
  servers: number;
  /** No switch in it. */
  noSwitch?: boolean;
  /** Leaves the servers bare, and off. */
  bare?: boolean;
  /** Parts for each server beside the kit that it needs to serve. */
  more?: readonly string[];
}

/** A PC on the network and a half rack with its switch and these servers: machine 1, then 2, 3 and so on. */
export function rackRig(opts: RackOptions): Game[] {
  const first = netRig('ssd1', opts),
    { biz } = first;
  first.money = 1_000_000;
  biz.site.racks.place('half');
  if (opts.noSwitch !== true) {
    biz.site.racks.add({ kind: 'switch' }, { rack: 'half' });
  }
  for (let id = 2; id < 2 + opts.servers; id++) {
    const g = Game.join(biz, { id, kind: 'server', name: `Server ${id - 1}`, chassis: 4 });
    biz.site.racks.add({ kind: 'server', machine: id }, { rack: 'half' });
    if (opts.bare !== true) {
      fitServer(g, [...SERVER_PARTS, ...(opts.more ?? [])]);
    }
  }
  return [...biz.machines];
}

/** Runs until every machine that can have a link has one. */
export function untilLinked(fleet: readonly Game[], ticks = 4000): void {
  for (let i = 0; i < ticks && !fleet.every((g) => g.linkUsable || g.link.state === 'no-cable'); i++) {
    fleet[0]?.advanceBaseTick();
  }
  const down = fleet.find((g) => !g.linkUsable && g.link.state !== 'no-cable');
  if (down) {
    throw new Error(`${down.name} has no link: ${down.link.reason}`);
  }
}

/** A PC, and servers that share the web clients; the load balancer runs on the first server. */
export function sharedRig(opts: Partial<RackOptions> = {}): { fleet: Game[]; first: Game; host: Game } {
  const fleet = rackRig({ servers: 2, router: 'router3', isp: 'isp4', more: ['ram3'], ...opts }),
    [first, host] = fleet;
  if (!first || host?.installBalancer().ok !== true) {
    throw new Error('the load balancer needs its machine');
  }
  untilLinked(fleet);
  first.setGroup(
    'web',
    fleet.slice(1).map((g) => g.id),
  );
  return { fleet, first, host };
}
