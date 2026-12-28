// The player and the racks: from the shop to a server that serves, and the save (rackGame.ts, rackSave.ts, siteSave.ts).
import { assert, describe, expect, it } from 'vitest';
import { RACK_OFFERS } from '../../../features/economy/sim/machineOffers';
import { LEVELS } from '../../../features/economy/sim/levels';
import { must } from '../../../core/sim/must';
import * as host from '../../host';
import { Game } from '../game';
import type { Save } from '../save';
import { netRig } from '../testkit';
import { placeRack } from './placeGame';

const HALF = must(RACK_OFFERS[0], 'the first offer');

/** Through JSON, as the app stores it. */
const asFile = (s: Save): Save => {
  const text = JSON.stringify(s);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/prefer-structured-clone -- the text is a save that was just written
  return JSON.parse(text) as Save;
};
const file = (g: Game): Save => asFile(g.toSave());
const ticks = (g: Game, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.advanceBaseTick();
  }
};
const reasonOf = (r: { ok: boolean; reason?: string }): string | undefined => r.reason;

/** A player at this level with a PC on the network and this much money. */
const player = (level: number, money: number): Game => {
  const g = netRig('ssd1');
  g.cfg.levelGating = true;
  g.biz.lvl = level;
  g.biz.clientBase = LEVELS[level - 1]?.threshold ?? 0;
  g.money = money;
  return g;
};
const serverOf = (g: Game, id = 2): Game => {
  const s = g.biz.machine(id);
  assert.exists(s);
  return s;
};
/** Builds a server with what lies on the shelf since `from`, plugs it and switches it on. */
const buildFromShelf = (server: Game, from: number): void => {
  for (const { id } of server.inventory.slice(from)) {
    expect(server.install(id)).toMatchObject({ ok: true });
  }
  for (const c of [...server.missingCables(), 'lan']) {
    server.connectCable(c);
  }
  expect(server.powerButton()).toMatchObject({ ok: true });
};
const waitForLink = (g: Game): void => {
  for (let i = 0; i < 3000 && !g.linkUsable; i++) {
    g.advanceBaseTick();
  }
  expect(g.linkUsable).toBe(true);
};
/** A player who bought the half rack, built its server and sends it the web clients. */
const served = (): Game => {
  const g = player(14, 120_000),
    before = g.inventory.length;
  expect(g.purchase('rack1').ok).toBe(true);
  expect(placeRack(g.biz, 'half', 'under').ok).toBe(true);
  const server = serverOf(g);
  buildFromShelf(server, before);
  server.setPort('web');
  waitForLink(server);
  return g;
};
/** One web client: its job goes to the machine of the port table. */
const send = (to: Game): void => {
  to.enqueue({ template: 'web.page', scale: 1, net: true });
};
/** The programs this machine was paid for lately. */
const paid = (g: Game): number => g.recentPay.reduce((n, p) => n + p.programs, 0);
const racksIn = (s: Save): NonNullable<NonNullable<Save['site']>['racks']> => must(s.site?.racks, 'the racks');
/** The gear of the half rack in a save (the server is the third). */
const gearIn = (s: Save): object[] => must(racksIn(s).half, 'the half rack');

describe('the half rack in the shop', () => {
  it('opens at level 14 for $120,000', () => {
    expect(player(13, 1_000_000).purchase('rack1')).toMatchObject({
      ok: false,
      reason: 'needs Level 14 (Compute Floor)',
    });
    expect(player(14, 119_999).purchase('rack1').ok).toBe(false);
    const g = player(14, 120_000);
    expect(g.purchase('rack1').ok).toBe(true);
    expect(g.money).toBe(0);
  });

  it('comes into Parts with a patch panel, a switch, a bare server that is off, and the kit on the shelf; the view stays', () => {
    const g = player(14, 120_000),
      before = g.inventory.length;
    g.purchase('rack1');
    expect(g.snapshot().site?.racks).toStrictEqual([
      {
        id: 'half',
        kind: 'half',
        place: null,
        units: 9,
        depth: 400,
        gear: [
          { id: 1, kind: 'patch', unit: 9, units: 1 },
          { id: 2, kind: 'switch', unit: 8, units: 1 },
          { id: 3, kind: 'server', unit: 1, units: 2, machine: 2, depth: 400 },
        ],
        worth: 5120,
      },
    ]);
    const server = serverOf(g);
    expect(server.machineSummary()).toMatchObject({
      kind: 'server',
      name: 'Server 1',
      powered: false,
      rack: { id: 'half', unit: 1 },
    });
    expect(server.board.devices).toStrictEqual([]);
    expect(g.inventory.slice(before).map((i) => i.spec)).toStrictEqual([...HALF.kit]);
    expect(g.biz.focus).toBe(1);
  });

  it('brings the servers after it, each while a rack has a place; more racks are there to buy', () => {
    const g = player(18, 10_000_000),
      { racks } = g.biz.site,
      ids = (): string[] => g.rackOffers().map((o) => o.id);
    expect(ids()).toStrictEqual(['rack1', 'rack2']);
    g.purchase('rack1');
    expect(ids()).toStrictEqual(['server1', 'rack1b', 'rack2']);
    g.purchase('server1');
    g.purchase('server1');
    expect(reasonOf(g.purchase('server1'))).toBe('no rack has a free place for it (2 units)');
    g.purchase('rack1b');
    g.purchase('server1');
    expect(racks.serverAt(5)?.rack).toBe('rack2');
    g.purchase('rack2');
    g.purchase('rack2');
    expect(ids()).toStrictEqual(['server1', 'rack1b', 'rack2', 'server2']);
    g.purchase('server2');
    expect([racks.serverAt(6)?.rack, racks.list.map((r) => `${r.kind} ${r.id}`)]).toStrictEqual([
      'full',
      ['half half', 'half rack2', 'full full', 'full rack4'],
    ]);
  });

  it('sends a new server to a rack that stands in the room before one in Parts', () => {
    const g = player(18, 10_000_000);
    g.purchase('rack1');
    g.purchase('rack2');
    placeRack(g.biz, 'full', 'a');
    g.purchase('server1');
    expect(g.biz.site.racks.serverAt(3)?.rack).toBe('full');
  });

  it('is not needed for the full rack: the level alone gates that one', () => {
    expect(player(15, 1_000_000).purchase('rack2')).toMatchObject({ ok: false, reason: 'needs Level 16 (Hyperscale)' });
    const g = player(18, 1_000_000);
    expect(g.purchase('rack2').ok).toBe(true);
    expect(g.rackOffers().map((o) => o.id)).toStrictEqual(['rack1', 'server1', 'rack2', 'server2']);
    expect(g.purchase('server2').ok).toBe(true);
    expect(file(g).site?.racks?.stands).toMatchObject([{ id: 'full', kind: 'full', place: null }]);
    const back = Game.fromSave(file(g));
    expect(file(back)).toStrictEqual(file(g));
  });

  it('is free in the sandbox, at any level', () => {
    const g = new Game({ seed: 3, sandbox: true }),
      { money } = g;
    for (const { id } of RACK_OFFERS) {
      expect(g.purchase(id).ok).toBe(true);
    }
    expect(g.money).toBe(money);
  });

  it('is not in the snapshot or the save of a game with no rack', () => {
    const g = player(14, 0);
    expect(g.snapshot().site.racks).toStrictEqual([]);
    expect(g.toSave()).not.toHaveProperty('site');
  });
});

describe('the gear in the racks', () => {
  it('is bought into a unit, moved, and sold for most of its price', () => {
    const g = player(18, 1_000_000);
    g.purchase('rack1');
    g.money = 1000;
    expect(reasonOf(g.rackAdd('battery', { rack: 'half' }))).toBe('needs $15000, have $1000');
    expect(reasonOf(g.rackAdd('server', { rack: 'half' }))).toBe('a server comes from the shop');
    expect(g.rackAdd('blank', { rack: 'half', unit: 5 })).toStrictEqual({ ok: true, id: 4, unit: 5 });
    expect(g.money).toBe(960);
    expect(g.rackMove(4, { rack: 'half', unit: 6 }).ok).toBe(true);
    expect(g.rackRemove(4)).toStrictEqual({ ok: true, money: 32 });
    expect(reasonOf(g.rackRemove(3))).toBe('a server stays in its rack: move it to another unit');
  });

  it('a server moves only while it is off, and a deep one not into the half rack', () => {
    const g = served();
    expect(reasonOf(g.rackMove(3, { rack: 'half', unit: 3 }))).toBe('turn Server 1 off first');
    serverOf(g).powerButton();
    expect(g.rackMove(3, { rack: 'half', unit: 3 }).ok).toBe(true);
    g.biz.lvl = 16;
    g.money = 1_000_000;
    g.purchase('rack2');
    g.purchase('server2');
    const deep = g.biz.site.racks.serverAt(3);
    assert.exists(deep);
    expect(reasonOf(g.rackMove(deep.gear.id, { rack: 'half' }))).toMatch(/too deep for the half rack/u);
    expect(g.rackMove(3, { rack: 'full' })).toMatchObject({ ok: true });
  });

  it('goes by messages of the page', () => {
    const h = host.newHost();
    host.handleMessage(h, { type: 'init', seed: 3, preassembled: true, sandbox: true });
    host.handleMessage(h, { type: 'purchase', id: 'rack1' });
    host.handleMessage(h, { type: 'rackAdd', kind: 'blank', rack: 'half', unit: 4 });
    host.handleMessage(h, { type: 'rackMove', id: 4, rack: 'half', unit: 5 });
    expect(h.business?.site.racks.at('half', 5)?.kind).toBe('blank');
    host.handleMessage(h, { type: 'rackRemove', id: 4 });
    expect(h.business?.site.racks.at('half', 5)).toBeNull();
    expect(host.handleMessage(h, { type: 'rackRemove', id: 4 })[0]).toStrictEqual({
      type: 'error',
      message: 'rackRemove: no gear 4 in the racks',
    });
  });
});

describe('a server from the shop to its clients', () => {
  it('saves and loads to the same file', () => {
    const save = file(served());
    expect(save.site?.racks?.half).toHaveLength(3);
    expect(file(Game.fromSave(save))).toStrictEqual(save);
  });

  it('serves a type of client, goes on after a save, and with one supply less', () => {
    const g = served(),
      server = serverOf(g);
    send(g);
    ticks(g, 50);
    expect(g.biz.serverFor('web')).toBe(server);
    expect(paid(server)).toBeGreaterThan(0);

    const save = file(g),
      back = Game.fromSave(save),
      again = serverOf(back);
    expect(again.board).toStrictEqual(server.board);
    expect(again.machineSummary().rack).toMatchObject({ id: 'half', unit: 1, loose: [] });
    expect(again.machineSummary().rack).toStrictEqual(server.machineSummary().rack);

    for (const m of back.biz.machines) {
      m.powerButton();
    }
    waitForLink(again);
    must(
      again.board.devices.find((d) => d.slot === 'psu-bay0'),
      'a supply',
    ).burnt = true;
    const done = back.completed;
    send(back);
    ticks(back, 600);
    expect(again.powered).toBe(true);
    expect(again.linkUsable).toBe(true);
    expect(back.completed).toBeGreaterThan(done);
  });
});

describe('a save with a bad room', () => {
  it.each<[string, (s: Save) => unknown]>([
    ['must be an object', (s) => Object.assign(s, { site: 3 })],
    ['"site.racks.full" must be a list', (s) => Object.assign(racksIn(s), { full: 3 })],
    ['must be {id, kind, unit}', (s) => gearIn(s).push({ id: 9, kind: 'sofa', unit: 4 })],
    ['has a bad id', (s) => gearIn(s).push({ id: 1, kind: 'blank', unit: 4 })],
    [
      'unit 9 has a patch panel',
      (s) => {
        racksIn(s).nextId = 9;
        gearIn(s).push({ id: 8, kind: 'blank', unit: 9 });
      },
    ],
    ['is not a server of its own', (s) => Object.assign(must(gearIn(s)[2], 'the server'), { machine: 1 })],
    ['must name its machine', (s) => Object.assign(must(gearIn(s)[2], 'the server'), { machine: undefined })],
  ])('is refused: %s', (message, change) => {
    const g = player(14, 120_000);
    g.purchase('rack1');
    placeRack(g.biz, 'half', 'under');
    const save = file(g);
    change(save);
    expect(() => Game.fromSave(asFile(save))).toThrow(message);
  });
});
