// The memory of a machine with two processors (docs: features/cpu/SOCKETS.md). Each socket has a memory system of its own: its shared cache, its port and its memory sticks.
// An address has one home: the sticks of one socket. The other socket reaches it over the link (socketLink.ts), which takes longer.

import { Ev, EventLog } from '../../cpu/sim/engines/events';
import { MemSystem } from './memsys';
import type * as memsysTypes from './memsys';
import { Crossing, HOME_SHIFT } from './socketLink';
import type * as linkTypes from './socketLink';

/** The rows of the other socket's sticks are not in this processor's log: its die shows its own banks. */
const NO_LOG = new EventLog();

/** The memory system of one socket of two. */
export class SocketMem extends MemSystem {
  /** The other socket's. */
  private peer: SocketMem | null = null;

  constructor(
    s: memsysTypes.MemSettings,
    readonly socket: number,
    readonly link: linkTypes.SocketLink,
  ) {
    super(s);
    this.shared = true;
  }

  /** The two memory systems of a machine, which know each other. */
  static pair(s: memsysTypes.MemSettings, link: linkTypes.SocketLink): readonly [SocketMem, SocketMem] {
    const a = new SocketMem(s, 0, link),
      b = new SocketMem(s, 1, link);
    a.peer = b;
    b.peer = a;
    return [a, b];
  }

  override reset(): void {
    super.reset();
    this.link.reset();
  }

  /** Near memory costs what it does on one socket. Far memory adds the link: the wait for it, and the way there and back. */
  protected override dramCost(addr: number, cycle: number, asker: Required<memsysTypes.Asker>): number {
    const { peer, link } = this;
    if (!peer || link.homeOf(addr) === this.socket) {
      return super.dramCost(addr, cycle, asker);
    }
    const wait = link.carry(this.socket, cycle),
      there = cycle + wait + Math.floor(link.s.latency / 2);
    asker.events.record({
      cycle: asker.logCycle,
      kind: Ev.Link,
      a: Crossing.Line,
      b: this.socket,
      c: addr >>> HOME_SHIFT,
      d: wait,
    });
    return wait + link.s.latency + peer.sticks(addr, there, { ...asker, events: NO_LOG });
  }

  /** What this socket's own sticks cost for a request of the other socket. */
  private sticks(addr: number, cycle: number, asker: Required<memsysTypes.Asker>): number {
    return super.dramCost(addr, cycle, asker);
  }

  /** A store drops the line from the other cores of this socket, and from the other socket's shared cache and cores. */
  override storeLanded(writer: memsysTypes.CoreCaches, addr: number, logCycle: number): void {
    super.storeLanded(writer, addr, logCycle);
    if (this.peer?.dropFor(writer, addr, logCycle) !== true) {
      return;
    }
    this.link.drop(this.socket);
    writer.events.record({
      cycle: logCycle,
      kind: Ev.Link,
      a: Crossing.Drop,
      b: this.socket,
      c: addr >>> HOME_SHIFT,
      d: 0,
    });
  }

  /** The other socket stored to `addr`: true when this one held the line. The shared cache holds every line its cores do, unless it dropped one early. */
  private dropFor(writer: memsysTypes.CoreCaches, addr: number, logCycle: number): boolean {
    const held = this.l2?.drop(addr) ?? false;
    return this.dropFromCores(writer, addr, logCycle) || held;
  }
}
