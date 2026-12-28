// A room with more PCs than the router has jacks: the small switch of a shelf, switches in a row, and what they carry (cabling.ts, switches.ts, traffic.ts, roomOffers.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { fitOut } from '@/worker/game/fleet.testkit';
import { Game } from '@/worker/game/game';
import type { PlaceId, ShelfId } from '@/worker/game/site/places';
import { netRig } from '@/worker/game/testkit';
import { machineAlerts } from '../../board/sim/alerts/alerts';
import { ECONOMY } from '../../economy/sim/economy';
import { cabling, jackFault } from './cabling';
import { switchText, wayMbps, wayTo } from './switches';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

const WEST: readonly PlaceId[] = ['bench', 'w-low', 'w-mid', 'w-high'];
const BAYS: readonly PlaceId[] = ['a-low', 'a-mid', 'b-low', 'b-mid', 'c-low', 'c-mid'];

/** A PC at the desk that runs, and bare ones at these places. */
function room(places: readonly PlaceId[], shelves: readonly ShelfId[] = []): Game {
  const first = netRig('ssd1', { router: 'router2' });
  first.money = 1_000_000;
  for (const place of places) {
    const id = first.biz.nextMachineId;
    Game.join(first.biz, { id, kind: 'pc', name: `PC ${id}`, place });
  }
  for (const id of shelves) {
    first.biz.site.small.at.add(id);
  }
  return first;
}

/** The far end of each PC's cable, by its place: "router", "w 1" (the switch of the west wall, port 1) or "none". */
const ends = (g: Game): Record<string, string> => {
  const { jacks } = cabling(g.biz);
  return Object.fromEntries(
    g.biz.machines.map((m) => {
      const jack = must(jacks.get(m.id), 'a jack');
      return [m.place ?? 'Parts', jack.at === 'switch' ? `${jack.sw.shelf} ${jack.port}` : jack.at];
    }),
  );
};
const switchOn = (g: Game, shelf: ShelfId) =>
  must(
    cabling(g.biz).switches.find((s) => s.shelf === shelf),
    `the switch of ${shelf}`,
  );
const sells = (g: Game): boolean => g.extraOffers().some((o) => o.id === 'switch8');

describe('more PCs than jacks', () => {
  it('the nearest ones have a jack of the router, and the fifth says why it has none', () => {
    const g = room(WEST);
    expect(ends(g)).toStrictEqual({
      desk: 'router',
      bench: 'router',
      'w-low': 'router',
      'w-mid': 'router',
      'w-high': 'none',
    });
    const last = must(g.biz.machines[4], 'PC 5');
    fitOut(last);
    g.advanceBaseTick();
    expect(last.link).toMatchObject({
      state: 'no-cable',
      reason: 'the router has no free jack: a small switch on a shelf has one for each PC',
    });
    expect(JSON.stringify(last.machineSummary().warnings)).toContain('no free jack');
    expect(machineAlerts(last.snapshot())).toContainEqual(
      expect.objectContaining({ id: 'no-jack', fix: 'Buy a small switch for a shelf.' }),
    );
  });

  it('a small switch takes one jack and gives seven', () => {
    const g = room(WEST, ['w']);
    expect(ends(g)).toStrictEqual({
      desk: 'router',
      bench: 'router',
      'w-low': 'router',
      'w-mid': 'w 1',
      'w-high': 'w 2',
    });
    expect(switchOn(g, 'w')).toMatchObject({ on: true, links: 1, mbps: 1000, above: null, rack: null });
    expect(cabling(g.biz).router).toStrictEqual({ ports: 4, used: 4 });
  });

  it('its PC gets a link, with the uplink as one more limit', () => {
    const g = room(WEST, ['w']),
      last = must(g.biz.machines[4], 'PC 5');
    fitOut(last);
    expect(last.link.state).not.toBe('no-cable');
    expect(last.netSnap([]).uplinkMbps).toBe(1000);
    expect(must(g.biz.machines[0], 'PC 1').netSnap([]).uplinkMbps).toBeUndefined();
  });
});

describe('switches in a row', () => {
  it('the second one hangs on the first when the router is full, and shares its cable', () => {
    const g = room([...WEST, ...BAYS], ['w', 'a']),
      far = switchOn(g, 'a');
    expect(wayTo(far).map((s) => s.shelf)).toStrictEqual(['w', 'a']);
    expect([far.links, wayMbps(far)]).toStrictEqual([1, 1000]);
    expect(cabling(g.biz).router.used).toBe(4);
    expect(Object.values(ends(g))).not.toContain('none');
  });

  it('a dark one takes down what hangs on it', () => {
    const g = room([...WEST, ...BAYS], ['w', 'a']);
    g.biz.site.power.breakers.room.closed = false;
    const { jacks } = cabling(g.biz);
    expect(jackFault(jacks.get(6))).toBe('the small switch on the shelf at the west wall has no power');
  });

  it('the page sees each port, the one of the next switch too', () => {
    const g = room([...WEST, ...BAYS], ['w', 'a']),
      { switches } = must(g.snapshot().rackNet, 'the network of the room'),
      [near, far] = [must(switches[0], 'the first'), must(switches[1], 'the second')];
    expect(near).toMatchObject({ name: 'small switch on the shelf at the west wall', shelf: 'w', above: null });
    expect(far.above).toBe(near.id);
    expect([near.ports.length, near.ports[0]?.up]).toStrictEqual([8, true]);
    expect(near.ports.find((p) => p.switch === far.id)?.up).toBe(true);
    expect(near.offers.cable.block).toBe('the small switch has one uplink');
  });

  it('a PC that is off has its cable in a dark port', () => {
    const g = room(WEST, ['w']),
      last = must(g.biz.machines[4], 'PC 5'),
      port = () => g.snapshot().rackNet?.switches[0]?.ports[2];
    expect(port()).toStrictEqual({ up: false, busy: 0 });
    fitOut(last);
    g.advanceBaseTick();
    expect(port()).toMatchObject({ up: true, machine: last.id });
    last.powerButton();
    expect(port()).toStrictEqual({ up: false, busy: 0, machine: last.id });
  });
});

describe('the small switch in the shop', () => {
  it('is for sale only while the router is full and a shelf has none', () => {
    expect(sells(room(['bench', 'w-low']))).toBe(false);
    const g = room(WEST);
    expect(sells(g)).toBe(true);
    const { money } = g;
    expect(g.purchase('switch8').ok).toBe(true);
    expect(money - g.money).toBe(6000);
    expect([...g.biz.site.small.at]).toStrictEqual(['w']);
    expect(sells(g)).toBe(false);
  });

  it('opens at a level, and the PC with no jack says which one', () => {
    const last = must(room(WEST).biz.machines[4], 'PC 5');
    fitOut(last);
    last.advanceBaseTick();
    const now = last.snapshot(),
      purchases = now.purchases.map((offer) => ({ ...offer, locked: { level: 13, name: 'Data District' } }));
    expect(machineAlerts({ ...now, purchases })).toContainEqual(
      expect.objectContaining({ id: 'no-jack', fix: 'The shop has a small switch for a shelf from level 13.' }),
    );
  });

  it('goes to the shelf with the most PCs', () => {
    const g = room(['bench', 'w-low', 'a-low', 'a-mid']);
    g.purchase('switch8');
    expect([...g.biz.site.small.at]).toStrictEqual(['a']);
    expect(switchText(switchOn(g, 'a'))).toBe('small switch on the shelf in bay A');
  });
});
