// The second PC's lines through the room: they stand while two PCs do, in the room that stands, and the switch box says which PC has the monitor.
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import type { Group } from 'three';
import { setLayoutTier, SHELF_Y } from '../../layout/layout';
import { must } from '@/core/render/must';
import { benchLine } from '../benchline';
import { quietCanvas } from '../testutil';
import { linesFollow } from './lines';
import { isFull, lensRoom } from './pcs';
import { emptyRoom, twoPcs } from './pcs.testkit';

quietCanvas();

beforeEach(() => {
  setLayoutTier(2, 2);
});
afterEach(() => {
  setLayoutTier(0, 0);
});

/** Two PCs in a room, and its lines. */
function two() {
  const { held } = twoPcs().c,
    room = emptyRoom();
  held.room = room;
  linesFollow(held);
  return { held, room };
}
/** Which parts of the lines show. */
const shown = (root: Group | undefined): boolean[] => (root?.children ?? []).map((o) => o.visible);

describe('the lines of the second PC', () => {
  it('come with it, once, and go with it', () => {
    const { held, room } = two(),
      first = held.lines;
    linesFollow(held);
    expect(held.lines).toBe(first);
    expect(room.root.children).toStrictEqual([first?.line.root]);
    held.others = [];
    linesFollow(held);
    expect([held.lines, room.root.children]).toStrictEqual([null, []]);
  });

  it('are there unseen while that PC links, for their programs to link with its own', () => {
    const { held } = two(),
      { others } = held,
      pc = others.find((x) => isFull(x));
    assert(pc);
    held.others = [];
    held.coming = { id: 2, state: 'links', pc, programs: [] };
    linesFollow(held);
    expect(held.lines?.line.root.visible).toBe(false);
    held.coming = null;
    held.others = others;
    linesFollow(held);
    expect(held.lines?.line.root.visible).toBe(true);
  });

  it('stand while the focus is on the second PC, which then has the monitor', () => {
    const { held } = two(),
      root = held.lines?.line.root,
      desk = shown(root);
    held.focus = 2;
    linesFollow(held);
    expect(held.lines?.line.root).toBe(root);
    expect(shown(root)).not.toStrictEqual(desk);
    expect(shown(root).filter(Boolean)).toHaveLength(desk.filter(Boolean).length);
  });

  it('give the network lens the way of the LAN lead, from the router down to the trunk', () => {
    expect(lensRoom(two().held).lan).toBeNull();
    const ys = must(benchLine(1).lan, 'the lead').map(([, y]) => y);
    expect(ys.length).toBeGreaterThan(10);
    expect(ys.at(-1)).toBe(Math.min(...ys));
    expect(ys[0]).toBeGreaterThan(-SHELF_Y);
  });

  it('are built again in a new room, with none left in the old one’s account', () => {
    const { held } = two(),
      next = emptyRoom();
    held.room = next;
    linesFollow(held);
    expect(held.lines?.room).toBe(next);
    expect(next.root.children).toHaveLength(1);
  });
});
