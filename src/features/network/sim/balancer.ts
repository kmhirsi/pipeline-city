// The load balancer (docs/SERVER_RACK.md "Sharing the work"): an app on one machine that the player picks. The router alone gives each client to the next machine in turn.
// This app knows what each machine still has to do, and how long each kind of job takes there. So it gives a client to the machine that ends his job first. It tells the
// router where a client goes: the files take the straight way. Rules and numbers; `balancerGame.ts` has the player's actions, `balancerDesk.ts` what it reads.

import type { ClientType } from './ports';
import { RunTimes } from './runTimes';

/** `fewest`: the least busy machine, the one that ends the job first. `turn`: one after the other, as the router does. (A save has these words.) */
export type Balancing = 'fewest' | 'turn';
export const SHARE_WAYS: readonly Balancing[] = ['fewest', 'turn'];

/** PLACEHOLDER BALANCE. */
export const BALANCER = {
  name: 'Load balancer',
  /** Bought once; it moves to another machine for nothing. */
  price: 300,
  level: 11,
  osTier: 2,
  /** The memory it holds from the start of its machine: the app, and a place for each job it can follow. The small size leaves a PC with 128K the 96K that a Data job needs. */
  baseKib: 16,
  connKib: 1,
  places: { small: 16, large: 64 },
  /** The large size needs an OS that runs programs side by side. */
  largeOsTier: 3,
  /** Cycles a tick that each open job takes. */
  connCycles: 0.3,
  /** It never takes more than this part of the processor. */
  mostShare: 0.75,
  /** It asks each machine if it is alive every so many ticks. After `fall` bad answers in a row it leaves the machine out, after `rise` good ones it takes it back. */
  checkEvery: 5,
  fall: 2,
  rise: 2,
} as const;

/** What the app holds of its machine's memory with so many places, bytes. */
export const balancerBytes = (places: number): number =>
  places === 0 ? 0 : (BALANCER.baseKib + BALANCER.connKib * places) * 1024;

/** How many jobs it can follow on a machine with this OS and so much memory beside the OS; 0: it does not fit. */
export function placesIn(osTier: number, freeBytes: number): number {
  const { small, large } = BALANCER.places;
  if (osTier >= BALANCER.largeOsTier && freeBytes >= balancerBytes(large)) {
    return large;
  }
  return osTier >= BALANCER.osTier && freeBytes >= balancerBytes(small) ? small : 0;
}

/** The part of the processor (0 to `mostShare`) that it takes: `cycles` is what the processor has in a tick. */
export const balancerShare = (open: number, cycles: number): number =>
  cycles <= 0 ? 0 : Math.min(BALANCER.mostShare, (open * BALANCER.connCycles) / cycles);

interface Look {
  /** Left out until it answers again. */
  out: boolean;
  /** Answers in a row that say the opposite of `out`. */
  against: number;
}

/** A machine as the app sees it when a client comes. */
export interface Member {
  id: number;
  /** Ticks until it ends the job of this client. */
  ends: number;
}

/** A client that it has sent to a machine. `sooner`: the ticks that he waits less than on the machine whose turn it was. */
export interface Sent {
  tick: number;
  machine: number;
  sooner: number;
}

/** What it did counts for so many ticks. */
export const MINUTE = 60;

export class Balancer {
  /** The player has the app. */
  owned = false;
  /** The machine it runs on, or null. */
  machine: number | null = null;
  /** The player has switched it off: it stays on its machine and does nothing. */
  off = false;
  how: Balancing = 'fewest';
  /** The machines of each type that is shared in a split by hand, two or more. */
  groups: Partial<Record<ClientType, number[]>> = {};
  /** The jobs that it follows now. Not saved. */
  open = 0;
  /** What it did in the last minute: the clients that it sent, and the jobs that it took from machines that went down. Not saved. */
  sent: Sent[] = [];
  saved: { tick: number; jobs: number }[] = [];
  readonly times = new RunTimes();
  private readonly looks = new Map<number, Look>();

  /** Asks a machine if it is alive. True when that changes what the app does with it. */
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

  /** The machine that ends the job first, out of those that take it, or null. `turn`: the one whose turn it is. */
  pick(members: readonly Member[], turn: number | null): number | null {
    const live = members.filter((m) => !this.isOut(m.id));
    if (this.how === 'turn' && live.some((m) => m.id === turn)) {
      return turn;
    }
    const soonest = Math.min(...live.map((m) => m.ends));
    return live.find((m) => m.ends === soonest)?.id ?? null;
  }

  /** Forgets what is older than a minute. */
  tidy(now: number): void {
    const [old] = this.sent,
      [oldest] = this.saved;
    if (old !== undefined && old.tick <= now - MINUTE) {
      this.sent = this.sent.filter((s) => s.tick > now - MINUTE);
    }
    if (oldest !== undefined && oldest.tick <= now - MINUTE) {
      this.saved = this.saved.filter((s) => s.tick > now - MINUTE);
    }
  }
}
