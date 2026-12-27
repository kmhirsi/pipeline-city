// The room the machines stand in, part of the business (`business.ts`).

import { NetworkSource } from '../../features/network/sim';
import type { PortTable } from '../../features/network/sim/ports';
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
  readonly offersQ: NetworkSource<gameInternal.Key>;

  constructor(queueCap: number) {
    this.offersQ = new NetworkSource<gameInternal.Key>(queueCap);
  }
}
