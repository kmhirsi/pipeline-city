import { expect, test } from 'vitest';
import { must } from '@/core/render/must';
import { quietCanvas } from '../testutil';
import { boardOf, fitOf } from './fits';
import { HeldServer } from './heldserver';
import { CHASSIS, RACKS } from './plan';
import { Rack } from './rack';

quietCanvas();

const told = (parts: string) => ({ powered: false, rack: { id: 'half' as const, unit: 1, parts } }),
  FIRST = 'board=4 heatsink-s0=heats1 fan-bay0=fans1 dimm0=rams1 psu-bay0=psus1 drive-bay3=hdds1',
  rack = new Rack(RACKS.half, [{ unit: 1, kind: 'server', chassis: CHASSIS.short }]),
  server = must(rack.servers[0], 'the server'),
  held = new HeldServer(server, rack, told(FIRST));
rack.pose(0, { slide: 1, lid: 1 });
const { parts } = must(server.inside, 'its inside');

test('names the board and the parts from the list of the game', () => {
  expect([boardOf(FIRST), boardOf('board=5'), boardOf('dimm0=rams1')]).toStrictEqual([
    'board-server',
    'board-server-2',
    undefined,
  ]);
  expect([fitOf(FIRST).heatsink, fitOf(FIRST).caddy[3]]).toStrictEqual([['heats1', null], 'hdds1']);
});

test('another tier of a part has its own model in its place, and the rest stays', () => {
  const was = { sinks: [...parts.heatsink], fans: [...parts.fan] },
    seat = must(was.sinks[0], 'a heatsink').root.parent;
  held.tell(told(FIRST.replace('heats1', 'heats3')), false);
  expect(parts.heatsink.map((p, k) => p === was.sinks[k])).toStrictEqual([false, true]);
  expect(Object.is(parts.heatsink[0]?.root.parent, seat)).toBe(true);
  expect(must(was.sinks[0], 'a heatsink').root.parent).toBeNull();
  expect(parts.fan.map((p, k) => p === was.fans[k])).not.toContain(false);
});

test('another board takes the inside with it, which is built again when the lid is off', () => {
  held.tell(told(FIRST.replace('board=4', 'board=5')), false);
  expect(server.inside).toBeNull();
  rack.pose(0, { lid: 1 });
  expect(server.inside).not.toBeNull();
});
