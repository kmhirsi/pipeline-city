// The room the machines stand in, part of the business (`business.ts`).

import { NetworkSource } from '../../features/network/sim';
import { Balancer } from '../../features/network/sim/balancer';
import type { PortTable } from '../../features/network/sim/ports';
import type { Sharing } from '../../features/network/sim/sharing';
import type { Traffic } from '../../features/network/sim/traffic';
import { Turns } from '../../features/network/sim/turns';
import { UplinkMeters } from '../../features/network/sim/uplinkMeter';
import type * as gameInternal from './internal';

/** What stands in the room and serves every machine: the router, the internet plan with the offers on it, and the wall. */
export class Room {
  /** Tier of the router standing in its spot (0 none) and of the ISP plan bought (0 none). */
  routerTier = 0;
  ispTier = 0;
  /** The link has been up once: USB keys retired (sticky, saved). */
  networkLinked = false;
  /** A machine had a usable link at the end of the last tick (a transition into it retires the USB keys). Not saved. */
  linkWasUsable = false;
  /** Ticks since a machine had a usable link. */
  deadTicks = 0;
  /** The power company has cut the wall for an unpaid bill. */
  powerCut = false;
  /** The router's port table: which machine each type of client goes to. */
  ports: PortTable = {};
  /** The program that shares a type of client among several machines. Saved once the player has it. */
  readonly balancer = new Balancer();
  /** Whether the router shares all clients out, or the port table and the groups count (`sharing.ts`). Saved with the table. */
  sharing: Sharing = 'wait';
  /** Whose turn it is while the router shares. Not saved. */
  readonly turns = new Turns();
  /** What the cables of the rack carried in the last tick; null while no machine shares one (`traffic.ts`). Not saved. */
  traffic: Traffic | null = null;
  readonly uplinks = new UplinkMeters();
  /** The servers whose identify light is on, by id. Not saved. */
  readonly lights = new Set<number>();
  readonly offersQ: NetworkSource<gameInternal.Key>;

  constructor(queueCap: number) {
    this.offersQ = new NetworkSource<gameInternal.Key>(queueCap);
  }

  /** The groups of the load balancer that count now: while the router shares all clients they wait for the player to split by hand again. */
  get groups(): Balancer['groups'] {
    return this.sharing === 'on' ? {} : this.balancer.groups;
  }
}
