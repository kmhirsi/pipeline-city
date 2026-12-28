// The tooltips of the racks: a rack, a device in it, a server by its name.
import { expect, test } from 'vitest';
import type { SnapSite } from '../../worker/game/typesSite';
import { describeRack } from './logicRack';
import { machineAccount, roomAccount } from './testdata.fleet';
import { machinesView } from '../../app/machinesView';

const SITE: SnapSite = {
  ...roomAccount(),
  racks: [
    {
      id: 'half',
      kind: 'half',
      place: 'under',
      units: 9,
      depth: 400,
      gear: [{ id: 1, kind: 'patch', unit: 9, units: 1 }],
    },
  ],
};

test('names a rack with its free units, and each device by what it does', () => {
  expect(describeRack('rack.half', SITE, [])).toStrictEqual({ title: 'Half rack', plain: '8 of its 9 units are free' });
  expect(describeRack('rack.half.u9', SITE, [])?.title).toBe('Patch panel');
});

test('names the later racks by their number', () => {
  const racks = SITE.racks.map((r) => ({ ...r, id: 'rack3' as const }));
  expect(describeRack('rack.rack3', { ...SITE, racks }, [])?.title).toBe('3rd rack');
});

test('says what a click does on a server: go to it, or open the one in view', () => {
  const m = machineAccount({ id: 7, kind: 'server' });
  const site = {
    ...SITE,
    racks: [
      {
        id: 'half',
        kind: 'half',
        place: 'under',
        units: 9,
        depth: 400,
        gear: [{ id: 1, kind: 'server', unit: 1, units: 2, machine: m.id }],
      },
    ],
  } satisfies SnapSite;
  const says = [7, 1].map((id) => {
    machinesView.value = { ...machinesView.peek(), inView: id };
    return describeRack('rack.half.u1', site, [m])?.plain;
  });
  expect(says).toStrictEqual([expect.stringMatching(/click to open it/u), expect.stringMatching(/click to go to it/u)]);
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
