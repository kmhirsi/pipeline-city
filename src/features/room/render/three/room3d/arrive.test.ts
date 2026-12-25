import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { arriveStep } from './arrive';
import { RoomParts } from './parts';
import type { RoomFrame } from './types';

const DT = 1 / 60;

/** A room with a monitor and a router that stand at a height of 100, and what steps it to a game's tick. */
function stand() {
  const room = new RoomParts(),
    monitor = { root: new Group() };
  room.routerBody = new Group();
  monitor.root.position.y = 100;
  room.routerBody.position.y = 100;
  Object.assign(room, { monitor });
  const frame = (tick: number | null, on: boolean) => {
    const f: RoomFrame = {
      hour: 12,
      lamp: false,
      blind: false,
      screen: { installed: on, powered: on, live: false, text: '' },
      router: on ? 1 : 0,
      isp: 0,
      t: 0,
      tick,
    };
    return { ...arriveStep(room, f, DT), y: monitor.root.position.y, routerY: room.routerBody.position.y };
  };
  return { frame };
}

const REST = { monitor: true, router: true, screen: 1, status: 1, y: 100, routerY: 100 };

describe('the monitor and the router come and go', () => {
  it('a loaded game shows them on their places at once, with their lights', () => {
    const { frame } = stand();
    expect(frame(500, true)).toStrictEqual(REST);
    expect(frame(501, true)).toStrictEqual(REST);
  });

  it('another game loaded over this one shows with no motion, whether its clock is behind or far ahead', () => {
    for (const tick of [3, 90_000]) {
      const { frame } = stand();
      frame(500, false);
      expect(frame(tick, true)).toStrictEqual(REST);
    }
  });

  it('one that is installed settles from a little above, and its light comes up over about 0.3 s', () => {
    const { frame } = stand();
    frame(1, false);
    const all = Array.from({ length: 24 }, () => frame(2, true)),
      ys = all.map((s) => s.y);
    expect(ys[0]).toBeGreaterThan(300);
    expect(ys).toStrictEqual(ys.toSorted((a, b) => b - a));
    expect(all[0]?.screen).toBeLessThan(0.05);
    expect(all[9]?.screen).toBeGreaterThan(0.3);
    expect(all.at(-1)).toStrictEqual(REST);
  });

  it('one that leaves lifts off and is gone in 0.2 s', () => {
    const { frame } = stand();
    frame(1, true);
    const all = Array.from({ length: 20 }, () => frame(2, false));
    expect(all[0]).toMatchObject({ monitor: true, router: true });
    expect(all[8]?.y).toBeGreaterThan(200);
    expect(all[14]).toMatchObject({ monitor: false, router: false });
    expect(all.at(-1)).toMatchObject({ screen: 0, status: 0 });
  });
});
