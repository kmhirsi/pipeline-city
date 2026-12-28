/* oxlint-disable import/max-dependencies -- the game's state, a world of two PCs and what follows a server in view */
// A server in view: the PC that was in focus stays the one the world holds, a server is never built as a PC, and the racks come from the game's list.
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { machinesView, NO_MACHINES, opensAt } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { snap } from '@/core/ui/testdata';
import { roomAccount } from '@/core/ui/testdata.fleet';
import { GEAR } from '@/worker/game/site/racks';
import type { SnapSite } from '@/worker/game/typesSite';
import type { MachineSummary } from '@/worker/protocol';
import { GEAR_UNITS } from '../rack/gearlist';
import { CHASSIS } from '../rack/plan';
import { quietCanvas } from '../testutil';
import { twoPcs } from './pcs.testkit';
import { newClock } from './clock';
import * as racks from './racks';
import { flyToRack } from './rackview';
import { followServer, opensLater, openThere } from './serverflight';
import { namedMachine, serverInView, shownPc } from './serverview';
import { followSite, listsOf } from './site';
import type { Scope } from './types';

quietCanvas();

vi.mock<Record<string, unknown>>(import('./racks'), async (real) => ({
  ...(await real()),
  askRacks: vi.fn<() => void>(),
}));
vi.mock<Record<string, unknown>>(import('./rackview'), async (real) => ({
  ...(await real()),
  flyToRack: vi.fn<() => boolean>(() => true),
}));

const isSummary = (x: unknown): x is MachineSummary => typeof x === 'object' && x !== null && 'id' in x;
const isScope = (x: unknown): x is Scope => typeof x === 'object' && x !== null && 'cam' in x;

const SITE: SnapSite = {
  ...roomAccount(),
  racks: [
    {
      id: 'half',
      kind: 'half',
      place: 'under',
      units: 9,
      depth: 400,
      gear: [
        { id: 1, kind: 'patch', unit: 9, units: 1 },
        { id: 3, kind: 'server', unit: 1, units: 2, machine: 3, depth: 400 },
      ],
    },
  ],
};

/** PC 1, PC 2 and server 3 in the half rack; `id` is in view. */
function show(id: number): void {
  const all: unknown[] = [
    { id: 1, kind: 'pc' },
    { id: 2, kind: 'pc' },
    { id: 3, kind: 'server', rack: { id: 'half', unit: 1 } },
  ];
  machinesView.value = { inView: id, machines: all.filter((m) => isSummary(m)) };
}

/** The world of two PCs with a camera in the room. */
function scope(): Scope {
  const { c } = twoPcs(),
    s: unknown = { ...c, cam: { menu: null } };
  assert(isScope(s));
  return s;
}

beforeEach(() => {
  vi.mocked(racks.askRacks).mockClear();
  vi.mocked(flyToRack).mockClear().mockReturnValue(true);
});
afterEach(() => {
  machinesView.value = NO_MACHINES;
  opensAt.value = null;
  snapshot.value = null;
});

describe('a server in view', () => {
  it('leaves the PC in focus in its place, with its own parts and the business of now', () => {
    const { c, s } = twoPcs(),
      server = { ...snap({ caseTier: 0 }), baseTick: 777 };
    show(1);
    snapshot.value = s;
    expect(shownPc(c.held)).toStrictEqual({ id: 1, s });
    show(3);
    snapshot.value = server;
    const now = shownPc(c.held);
    expect([now.id, now.s?.caseTier, now.s?.baseTick]).toStrictEqual([1, 2, 777]);
  });

  it('takes the newest answer about that PC', () => {
    const { c, s } = twoPcs();
    show(3);
    snapshot.value = snap({});
    c.held.aside = { ...s, powered: !s.powered };
    expect(shownPc(c.held).s?.powered).toBe(!s.powered);
  });

  it('gives no part of a PC to an id: a PC in view does', () => {
    const { c, one } = twoPcs();
    show(1);
    expect([serverInView(), namedMachine(c.held)]).toStrictEqual([null, one]);
    show(3);
    expect([serverInView()?.id, namedMachine(c.held)]).toStrictEqual([3, null]);
  });
});

describe('the flight to a server', () => {
  it('starts once, when the focus goes to one', () => {
    const s = scope();
    show(1);
    followServer(s);
    followServer(s);
    expect(flyToRack).not.toHaveBeenCalled();
    show(3);
    followServer(s);
    followServer(s);
    expect(vi.mocked(flyToRack).mock.calls).toStrictEqual([[s, 'rack.half.u1']]);
  });

  it('goes on to the server that a loaded game shows, after its start in the room', () => {
    const s = scope();
    show(3);
    followServer(s);
    expect(flyToRack).not.toHaveBeenCalled();
    followServer(s);
    followServer(s);
    expect(vi.mocked(flyToRack).mock.calls).toStrictEqual([[s, 'rack.half.u1']]);
  });

  it('waits for the rack to stand', () => {
    const s = scope();
    show(1);
    followServer(s);
    show(3);
    vi.mocked(flyToRack).mockReturnValueOnce(false);
    followServer(s);
    followServer(s);
    expect(flyToRack).toHaveBeenCalledTimes(2);
  });
});

/** The half rack stands. */
const stands = (s: Scope): void => {
  Object.assign(s.held.racks, { stands: new Map([['half', {}]]) });
};

describe('a game that opens at a server', () => {
  it('stays in the menu until the server is in view and its rack stands, then flies there once', () => {
    const s = scope();
    opensAt.value = 3;
    show(1);
    expect(opensLater(s)).toBe(true);
    show(3);
    expect(opensLater(s)).toBe(true);
    stands(s);
    expect(opensLater(s)).toBe(false);
    openThere(Object.assign(s, { clock: newClock() }));
    followServer(s);
    followServer(s);
    expect(vi.mocked(flyToRack).mock.calls).toStrictEqual([[s, 'rack.half.u1']]);
    expect(opensAt.value).toBeNull();
  });

  it('waits no longer than some seconds', () => {
    const s = scope(),
      now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    opensAt.value = 3;
    show(1);
    expect(opensLater(s)).toBe(true);
    now.mockReturnValue(9000);
    expect(opensLater(s)).toBe(false);
    now.mockRestore();
  });

  it.each([
    ['flies there late while the view stands as the game opened', true, 1],
    ['leaves the view to the player who has moved it', false, 0],
  ])('%s', (_, atOverview, flights) => {
    const s = scope();
    opensAt.value = 3;
    show(1);
    followServer(s);
    Object.assign(s.cam, { atOverview });
    show(3);
    followServer(s);
    followServer(s);
    expect(flyToRack).toHaveBeenCalledTimes(flights);
    expect(opensAt.value).toBeNull();
    // (the player goes to it again from the other PC: the view follows, as always)
    show(2);
    followServer(s);
    show(3);
    followServer(s);
    expect(flyToRack).toHaveBeenCalledTimes(flights + 1);
  });

  it('opens at once when it is the first PC', () => {
    expect(opensLater(scope())).toBe(false);
  });
});

describe("the game's racks", () => {
  it('stand as the list says: each device at its unit, a server with its own chassis', () => {
    const gear = [
      { unit: 9, kind: 'patch' },
      { unit: 1, kind: 'server', machine: 3, chassis: CHASSIS.short },
    ];
    expect(listsOf(snap({}).site)).toStrictEqual({ racks: [], cooler: false });
    expect(listsOf(SITE)).toStrictEqual({ racks: [{ id: 'half', kind: 'half', place: 'under', gear }], cooler: false });
  });

  it('stand at their places, but not those in Parts', () => {
    const [half] = SITE.racks,
      more = [
        { ...half, id: 'rack3', place: 'd-low' },
        { ...half, id: 'rack4', place: null },
      ];
    const lists = listsOf(Object.assign(structuredClone(SITE), { racks: [half, ...more] }));
    expect(lists.racks.map(({ id, place }) => [id, place])).toStrictEqual([
      ['half', 'under'],
      ['rack3', 'd-low'],
    ]);
  });

  it('are asked for once, and again when something changes in them', () => {
    const { c } = twoPcs();
    snapshot.value = snap({});
    followSite(c);
    expect(racks.askRacks).not.toHaveBeenCalled();
    snapshot.value = { ...snap({}), site: SITE };
    followSite(c);
    snapshot.value = { ...snap({}), site: structuredClone(SITE) };
    followSite(c);
    expect(racks.askRacks).toHaveBeenCalledOnce();
    snapshot.value = snap({});
    followSite(c);
    expect(racks.askRacks).toHaveBeenLastCalledWith(c, { racks: [], cooler: false });
  });

  it('take the units that the game counts', () => {
    expect(GEAR_UNITS).toStrictEqual(Object.fromEntries(Object.entries(GEAR).map(([k, g]) => [k, g.units])));
  });
});
