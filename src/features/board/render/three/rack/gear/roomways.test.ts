// The half rack's leads in the room (docs/render/rack.md "The gear"): they end in the free mains socket and in a jack of the router that nothing else takes.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { quietCanvas } from '../../testutil';
import { roomPlates, shelfJack } from '../../roomwall';
import { mm } from '../plan';
import { leastInside } from './bends';
import { HALF_PLAN } from './layout';
import { leadsOf } from './leads';
import { roomWays } from './roomways';
import { sharpest } from './testbends';

quietCanvas();

/** The rack's place under the desk (`RACK_SPOT`). */
const FOOT = { x: 3350, y: -20_000, z: 500 },
  inRoom = ([x, y, z]: readonly [number, number, number]) => [FOOT.x + mm(x), FOOT.y + mm(y), FOOT.z + mm(z)];

describe('the ways of the half rack in the room', () => {
  it('takes the mains socket that is free', () => {
    const { sockets, outlet } = roomPlates().mains,
      at = inRoom(roomWays(FOOT, { router: 1 }).ways.a.at).map((v) => Math.round(v)),
      same = (o: readonly number[]): boolean => o.every((v, i) => Math.round(v) === at[i]);
    expect(sockets.some((s) => same(s.at))).toBe(true);
    expect(Object.values(outlet).some((o) => same(o))).toBe(false);
  });

  it.each([1, 2, 3, 4])('ends in the third jack of the router of tier %i', (router) => {
    const { ways, plug } = roomWays(FOOT, { router }),
      { at } = shelfJack(router, 2),
      [x = 0, y = 0, z = 0] = inRoom(ways.data.at);
    expect(plug).not.toBeNull();
    expect(Math.abs(x - at[0])).toBeLessThan(mm(3));
    expect(Math.abs(y - at[1])).toBeLessThan(mm(3));
    expect(z).toBeGreaterThan(at[2]);
    expect(z - at[2]).toBeLessThan(mm(90));
  });

  it.each([1, 2, 3, 4, null])('bends no tighter than the cable takes on its way to the router of tier %s', (router) => {
    const { ways } = roomWays(FOOT, { router }),
      house = must(
        leadsOf({ ...HALF_PLAN, ways }).find((l) => l.name === 'uplink'),
        'the uplink',
      ),
      { way } = house.shape({ servers: [0, 0], switch: 0, battery: 0 });
    expect(sharpest(way, house.bend) - house.r).toBeGreaterThan(leastInside(house) - 0.05);
  });

  it('has no plug without a router', () => {
    expect(roomWays(FOOT, { router: null }).plug).toBeNull();
  });
});
