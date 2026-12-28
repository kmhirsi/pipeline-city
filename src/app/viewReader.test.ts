// What the worker leaves out of a view, the page still has: after any message it knows the same as from a full one.

import { describe, expect, it } from 'vitest';
import { must } from '../core/sim/must';
import { fleetRig } from '../worker/game/fleet.testkit';
import type { Business } from '../worker/game/business';
import { viewMessage } from '../worker/host';
import type { ViewMessage } from '../worker/protocol';
import { ViewSender } from '../worker/viewSender';
import { ViewReader } from './viewReader';

/** The line between the two threads. */
class Line {
  readonly sender = new ViewSender();
  private readonly reader = new ViewReader();
  last: ViewMessage | null = null;

  /** Sends a message. What comes out on the page: the copy that the browser makes of it, put together. */
  read(m: ViewMessage) {
    this.last = structuredClone(m);
    return this.reader.read(this.last);
  }

  /** All that the last message had in it. */
  get sent(): string[] {
    const { parts, machines } = must(this.last, 'a message');
    return [...Object.keys(parts), ...machines.map((a) => `machine ${a.id}`)];
  }
}

/** A whole message, a line for each part. The picture of the memory is too long for that. */
function facts({ machine, machines, snapshot }: ReturnType<typeof viewMessage>): string[] {
  const { ram: _, ...rest } = snapshot;
  return Object.entries({ ...rest, machine, machines })
    .map(([key, part]) => `${key} ${JSON.stringify(part)}`)
    .toSorted();
}

const business = (): Business => must(fleetRig(['pc', 'server'])[0], 'a machine').biz;

describe('the view on the page', () => {
  it('is the whole one after every message, while the business runs and the player looks elsewhere', () => {
    const biz = business(),
      line = new Line();
    const looks = [1, 3, 1, 3].flatMap((id) => Array.from({ length: 12 }, () => id));
    for (const id of looks) {
      biz.focus = id;
      biz.first.enqueue({ template: 'cli.log', cls: 'cli', net: true });
      biz.advanceBaseTick();
      const full = viewMessage(biz),
        read = line.read(line.sender.next(biz, 1000));
      expect(facts(read)).toStrictEqual(facts(full));
      expect(line.sent).toContain('ram');
    }
  });

  it('has nothing new in it while nothing happens but what moves by itself', () => {
    const biz = business(),
      line = new Line(),
      first = line.read(line.sender.next(biz, 1000)),
      second = line.read(line.sender.next(biz, 1000));
    expect(line.sent).toStrictEqual(['pipe', 'cores', 'ram'].filter((k) => line.sent.includes(k)));
    expect(second.machines).toBe(first.machines);
    expect(second.snapshot.board).toBe(first.snapshot.board);
  });

  it('has the accounts of the machines out of view in turns, but of one that goes off at once', () => {
    const biz = business(),
      line = new Line();
    line.read(line.sender.next(biz, 1000));
    must(biz.machine(3), 'the server').powerButton();
    const { machines } = line.read(line.sender.next(biz, 0));
    // (a new list: the copy between the threads can come with the array type of another realm)
    expect(Array.from(machines, (a) => a.powered)).toStrictEqual([true, true, false]);
  });
});
