// The tooltips of the racks: a rack, a device in it, a server by its name.
import { expect, test } from 'vitest';
import type { SnapSite } from '../../worker/game/typesSite';
import { describeRack } from './logicRack';
import { roomAccount } from './testdata.fleet';

const SITE: SnapSite = {
  ...roomAccount(),
  racks: [{ id: 'half', units: 9, depth: 400, gear: [{ id: 1, kind: 'patch', unit: 9, units: 1 }] }],
};

test('names a rack with its free units, and each device by what it does', () => {
  expect(describeRack('rack.half', SITE, [])).toStrictEqual({ title: 'Half rack', plain: '8 of its 9 units are free' });
  expect(describeRack('rack.half.u9', SITE, [])?.title).toBe('Patch panel');
});

test('has nothing to say of what the game does not have', () => {
  for (const id of ['rack.full', 'rack.half.u3', 'rack.half.rear', 'cpu']) {
    expect(describeRack(id, SITE, [])).toBeNull();
  }
  expect(describeRack('rack.half', undefined, [])).toBeNull();
});

test('says what a click opens on the server in view', () => {
  for (const what of ['slide', 'lid', 'guide', 'riser', 'arm']) {
    expect(describeRack(`server.${what}`, SITE, [])?.plain).toMatch(/^Click to /u);
  }
  expect(describeRack('server.body', SITE, [])).toBeNull();
});
