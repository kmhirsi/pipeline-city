// What the worker sends of a running game (docs/ARCHITECTURE.md "The view message"): the parts of the snapshot and the short accounts of the machines that
// have changed since the last message. `app/viewReader.ts` puts them together again on the page.

import type { Business } from './game/business';
import type { SlowParts } from './game/snapshot';
import { viewMessage } from './host';
import type { MachineSummary, ViewMessage } from './protocol';

/** Big or in motion in every message: they are sent and not compared. */
const ALWAYS: ReadonlySet<string> = new Set(['ram', 'cores', 'pipe']);
/** Each machine out of view is looked at again within so many milliseconds. */
const ROUND_MS = 500;

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** Whether two values of a message are the same for the page. */
function same(a: unknown, b: unknown): boolean {
  if (a === b || (Number.isNaN(a) && Number.isNaN(b))) {
    return true;
  }
  if (!isObject(a) || !isObject(b)) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k]));
}

/** A copy that nobody writes to. (`structuredClone` is some times dearer for so many small objects.) */
function copyOf(x: unknown): unknown {
  if (Array.isArray(x)) {
    return x.map((y) => copyOf(y));
  }
  if (!isObject(x)) {
    return x;
  }
  const copy: Record<string, unknown> = {};
  for (const k of Object.keys(x)) {
    copy[k] = copyOf(x[k]);
  }
  return copy;
}

export class ViewSender {
  /** What the page has. The parts are copies: those of the sim may change after they were sent. */
  private readonly parts = new Map<string, unknown>();
  private accounts = new Map<number, MachineSummary>();
  private order: number[] = [];
  /** The slow parts of the last snapshot, and how long ago they were made, ms. */
  private slow: SlowParts | undefined;
  private age = 0;
  /** The place in the list of machines where the next round of accounts goes on. */
  private turn = 0;

  /** The message after a time of play. `ms`: since the last one; the machine in view is always looked at, the others and the slow parts in turns. */
  next(biz: Business, ms: number): ViewMessage {
    const { machines, inView } = biz,
      due = Math.ceil(machines.length * Math.min(1, ms / ROUND_MS)),
      inTurn = new Set(Array.from({ length: due }, (_, k) => machines[(this.turn + k) % machines.length]));
    this.turn = (this.turn + due) % machines.length;
    this.age += ms;
    return this.pack(
      viewMessage(biz, {
        slow: this.age < ROUND_MS ? this.slow : undefined,
        account: (g) => {
          const old = this.accounts.get(g.id);
          return old === undefined || g === inView || inTurn.has(g) || old.powered !== g.powered
            ? g.machineSummary()
            : old;
        },
      }),
    );
  }

  /** What is new in a full message. */
  pack(m: ReturnType<typeof viewMessage>): ViewMessage {
    const { business = null, rackNet } = m.snapshot;
    if (rackNet !== this.slow?.rackNet || business !== this.slow?.business) {
      this.slow = { business, ...(rackNet === undefined ? {} : { rackNet }) };
      this.age = 0;
    }
    const parts: Record<string, unknown> = {},
      gone: string[] = [];
    for (const [key, value] of Object.entries(m.snapshot)) {
      if (ALWAYS.has(key)) {
        parts[key] = value;
      } else if (!this.parts.has(key) || !same(this.parts.get(key), value)) {
        this.parts.set(key, copyOf(value));
        parts[key] = value;
      }
    }
    for (const key of this.parts.keys()) {
      if (!(key in m.snapshot)) {
        this.parts.delete(key);
        gone.push(key);
      }
    }
    return { type: 'view', machine: m.machine, parts, gone, ...this.accountsOf(m.machines) };
  }

  private accountsOf(machines: readonly MachineSummary[]): Pick<ViewMessage, 'machines' | 'order'> {
    const changed = machines.filter((a) => !same(this.accounts.get(a.id), a)),
      order = machines.map((a) => a.id),
      moved = !same(this.order, order);
    this.accounts = new Map(machines.map((a) => [a.id, a]));
    this.order = order;
    return { machines: changed, order: moved ? order : null };
  }
}
