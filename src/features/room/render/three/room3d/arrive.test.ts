import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { arriveStep } from './arrive';
import { RoomParts } from './parts';
import type { RoomFrame } from './types';

const DT = 1 / 60;

/** A room with a router that stands at a height of 100, and what steps it to a game's tick. */
function stand() {
  const room = new RoomParts();
  room.routerBody = new Group();
  room.routerBody.position.y = 100;
  const frame = (tick: number | null, on: boolean) => {
    const f: RoomFrame = {
      hour: 12,
      lamp: false,
      blind: false,
      screen: { live: false, text: '' },
      router: on ? 1 : 0,
      isp: 0,
      t: 0,
      tick,
    };
    return { ...arriveStep(room, f, DT), y: room.routerBody.position.y };
  };
  return { frame };
}

const REST = { router: true, status: 1, y: 100 };

describe('the router comes and goes', () => {
  it('a loaded game shows it on its place at once, with its light', () => {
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
    expect(all[0]?.status).toBeLessThan(0.05);
    expect(all[9]?.status).toBeGreaterThan(0.3);
    expect(all.at(-1)).toStrictEqual(REST);
  });

  it('one that leaves lifts off and is gone in 0.2 s', () => {
    const { frame } = stand();
    frame(1, true);
    const all = Array.from({ length: 20 }, () => frame(2, false));
    expect(all[0]).toMatchObject({ router: true });
    expect(all[8]?.y).toBeGreaterThan(200);
    expect(all[14]).toMatchObject({ router: false });
    expect(all.at(-1)).toMatchObject({ status: 0 });
  });
});
