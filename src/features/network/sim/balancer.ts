// The load balancer (docs/SERVER_RACK.md "Sharing the work"): a program on one machine that the player picks. The router reads only the port of a client, so it can
// send a type to one machine and no more. It sends it to this program, which takes the connection and hands it to a machine of the group. All bytes of
// those clients go through it, both ways, and when its machine is down nobody reaches the group. Rules and numbers; `balancerGame.ts` has the player's actions.

import type { ClientType } from './ports';

/** `fewest`: the machine with the fewest open connections. `turn`: one after the other, however busy they are. */
export type Balancing = 'fewest' | 'turn';
export const SHARE_WAYS: readonly Balancing[] = ['fewest', 'turn'];

/** PLACEHOLDER BALANCE. */
export const BALANCER = {
  name: 'Load balancer',
  /** Bought once; it moves to another machine for nothing. */
  price: 6000,
  level: 14,
  /** It runs beside the jobs, so the OS must share a core between programs. */
  osTier: 3,
  /** The memory it holds from the start of its machine: the program, and a place for each connection it can have open. */
  baseKib: 32,
  connKib: 1,
  connections: 64,
  /** Cycles a tick that an open connection takes, and each megabyte that goes through. */
  connCycles: 0.3,
  mbCycles: 0.03,
  /** It never takes more than this part of the processor. */
  mostShare: 0.75,
  /** It asks each machine of its groups if it is alive every so many ticks. After `fall` bad answers in a row it leaves the machine out, after `rise` good ones it takes it back. */
  checkEvery: 5,
  fall: 2,
  rise: 2,
} as const;

/** What the program holds of its machine's memory, bytes. */
export const BALANCER_BYTES = (BALANCER.baseKib + BALANCER.connKib * BALANCER.connections) * 1024;

/** The part of the processor (0 to `mostShare`) that it takes: `cycles` is what the processor has in a tick. */
export function balancerShare(load: { open: number; mb: number }, cycles: number): number {
  const need = load.open * BALANCER.connCycles + load.mb * BALANCER.mbCycles;
  return cycles <= 0 ? 0 : Math.min(BALANCER.mostShare, need / cycles);
}

interface Look {
  /** Left out of the group until it answers again. */
  out: boolean;
  /** Answers in a row that say the opposite of `out`. */
  against: number;
}

/** A machine as the program sees it when a client comes. */
export interface Member {
  id: number;
  /** Connections that the program has open to it. */
  open: number;
}

export class Balancer {
  /** The player has the program. */
  owned = false;
  /** The machine it runs on, or null. */
  machine: number | null = null;
  how: Balancing = 'fewest';
  /** The machines of each type that is shared, two or more. */
  groups: Partial<Record<ClientType, number[]>> = {};
  /** The machine that got the last client of each type. */
  last: Partial<Record<ClientType, number>> = {};
  /** Megabytes that went through it in the last tick, both ways, and its open connections: what it costs its machine. Not saved. */
  load = { open: 0, mb: 0 };
  private readonly looks = new Map<number, Look>();

  /** Asks a machine if it is alive. True when that changes what the program does with it. */
  check(id: number, answers: boolean): boolean {
    const look = this.looks.get(id) ?? { out: false, against: 0 };
    this.looks.set(id, look);
    look.against = answers === look.out ? look.against + 1 : 0;
    if (look.against < (look.out ? BALANCER.rise : BALANCER.fall)) {
      return false;
    }
    look.out = !look.out;
    look.against = 0;
    return true;
  }

  isOut(id: number): boolean {
    return this.looks.get(id)?.out === true;
  }

  /** The machine for the next client of a type, out of those that take it (`members`, in the order of the group), or null. */
  pick(type: ClientType, members: readonly Member[]): number | null {
    const live = members.filter((m) => !this.isOut(m.id));
    const [first] = live;
    if (first === undefined) {
      return null;
    }
    if (this.how === 'turn') {
      const group = this.groups[type] ?? [];
      const from = group.indexOf(this.last[type] ?? 0) + 1;
      const turn = [...group.slice(from), ...group.slice(0, from)];
      return turn.find((id) => live.some((m) => m.id === id)) ?? first.id;
    }
    const fewest = Math.min(...live.map((m) => m.open));
    return live.find((m) => m.open === fewest)?.id ?? first.id;
  }
}
