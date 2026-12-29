// The player and the places: a PC and a rack put at a place, moved, and taken back to Parts, and the save of it (placeGame.ts, placeSave.ts, rackSave.ts).
import { assert, describe, expect, it } from 'vitest';
import { must } from '../../../core/sim/must';
import { cabling } from '../../../features/network/sim/cabling';
import * as host from '../../host';
import { fitOut } from '../fleet.testkit';
import { Game } from '../game';
import { rackRig, untilLinked } from '../rack.testkit';
import type { Save } from '../save';
import { netRig } from '../testkit';
import { noRoomFor, placePc, placeRack, plugRoom } from './placeGame';

/** Through JSON, as the app stores it. */
const file = (g: Game): Save => {
  const text = JSON.stringify(g.toSave());
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/prefer-structured-clone -- the text is a save that was just written
  return JSON.parse(text) as Save;
};
const reasonOf = (r: { ok: boolean; reason?: string }): string | undefined => r.reason;
const pc2 = (s: Save): object => must(s.machines?.[0], 'the second PC');
const stands = (s: Save): object[] => must(s.site?.racks?.stands, 'the racks');
const off = (...games: Game[]): void => {
  for (const g of games.filter((x) => x.powered)) {
    g.powerButton();
  }
};
const join = (first: Game, place?: Game['place']): Game => {
  const id = first.biz.nextMachineId;
  return Game.join(first.biz, { id, kind: 'pc', name: `PC ${id}`, place });
};

/** Two PCs that run, at the desk and on the bench. */
function pcs(): [Game, Game] {
  const first = netRig('ssd1'),
    second = join(first);
  fitOut(second);
  return [first, second];
}

describe('a PC and the places', () => {
  it('stands at the desk, the next one on the bench, and one more where there is space', () => {
    const [first, second] = pcs();
    expect([first.place, second.place, join(first).place]).toStrictEqual(['desk', 'bench', 'w-low']);
    expect(second.machineSummary().place).toBe('bench');
  });

  it('moves only while it is off; its cords to the room come off, and it runs at the new place', () => {
    const [, pc] = pcs();
    expect(reasonOf(placePc(pc, 'b-mid'))).toBe('turn PC 2 off first');
    off(pc);
    expect(placePc(pc, 'b-mid').ok).toBe(true);
    expect([pc.place, pc.cables['pcmains'], pc.cables['video'], pc.lan]).toStrictEqual(['b-mid', false, false, null]);
    expect(pc.cables['atx']).toBe(true);
    expect(plugRoom(pc).ok).toBe(true);
    expect([pc.missingCables(), pc.lan]).toStrictEqual([[], 'board']);
    expect(plugRoom(pc).ok).toBe(true); // (nothing to do)
    expect(pc.powerButton().ok).toBe(true);
  });

  it('does not go where something stands, or where it does not fit', () => {
    const [first, pc] = pcs();
    off(first, pc);
    expect(reasonOf(placePc(pc, 'desk'))).toBe('Desk: something stands there');
    expect(reasonOf(placePc(pc, 'a'))).toBe('Bay A: it has no space for a PC');
    pc.board.caseTier = 3;
    expect(reasonOf(placePc(pc, 'under'))).toBe('Under the desk: a full tower is too high for it');
    expect([pc.place, pc.cables['pcmains']]).toStrictEqual(['bench', true]);
  });

  it('waits in Parts with no cord and no power, and comes back', () => {
    const [, pc] = pcs();
    off(pc);
    expect(placePc(pc, null).ok).toBe(true);
    expect(reasonOf(pc.connectCable('pcmains'))).toBe('PC 2 is in Parts: put it in the room first');
    expect(reasonOf(plugRoom(pc))).toBe('PC 2 is in Parts: put it in the room first');
    expect(reasonOf(pc.powerButton())).toBe('no power: PC 2 is in Parts: put it in the room first');
    expect(pc.machineSummary()).toMatchObject({ place: null, warnings: [] });
    pc.advanceBaseTick();
    expect(pc.biz.site.power.loads.room.some((l) => l.machine === pc.id)).toBe(false);
    expect(placePc(pc, 'desk').ok).toBe(false);
    expect(placePc(pc, 'bench').ok).toBe(true);
    expect(pc.connectCable('pcmains').ok).toBe(true);
  });

  it('gets no case under the desk that is too high there', () => {
    const [, pc] = pcs();
    off(pc);
    pc.board.caseTier = 1;
    expect(placePc(pc, 'under').ok).toBe(true);
    const tower = pc.purchase('case3');
    assert(tower.ok, 'the tower');
    expect(reasonOf(pc.install(tower.invId))).toBe('Under the desk: a full tower is too high for it');
    expect(pc.inventorySnap().find((i) => i.id === tower.invId)?.installable).toBe(false);
    placePc(pc, 'bench');
    expect(pc.install(tower.invId).ok).toBe(true);
  });

  it('hangs on the nearest circuit of its place', () => {
    const [, pc] = pcs(),
      { power } = pc.biz.site;
    power.wallCircuit = true;
    off(pc);
    const outlet = (): string => power.feedOf({ id: pc.id, place: power.placeOf(pc.id) }, 0);
    expect(outlet()).toBe('room');
    placePc(pc, 'e-low');
    expect(outlet()).toBe('rack');
    placePc(pc, 'w-high');
    expect(outlet()).toBe('room');
  });
});

describe('a rack and the places', () => {
  it('moves with its servers, all off, and they serve again from there', () => {
    const fleet = rackRig({ servers: 1 }),
      [, server] = fleet;
    assert.exists(server);
    const { biz } = server;
    expect(reasonOf(placeRack(biz, 'half', 'a-low'))).toBe('turn Server 1 off first');
    off(server);
    expect(reasonOf(placeRack(biz, 'half', 'a'))).toBe('Bay A: it has no space for a half rack');
    expect(reasonOf(placeRack(biz, 'full', 'a'))).toBe('there is no full rack');
    expect(placeRack(biz, 'half', 'a-low').ok).toBe(true);
    expect(biz.site.racks.serverAt(server.id)?.rack).toBe('half');
    expect(server.powerButton().ok).toBe(true);
    untilLinked(fleet);
  });

  it('waits in Parts with all that is in it: no power and no network', () => {
    const [first, server] = rackRig({ servers: 1 });
    assert.exists(first);
    assert.exists(server);
    const { biz } = first;
    biz.site.racks.add({ kind: 'battery' }, { rack: 'half' });
    off(server);
    expect(placeRack(biz, 'half', null).ok).toBe(true);
    first.advanceBaseTick();
    expect(reasonOf(server.powerButton())).toBe('no power: Server 1 is in Parts: put it in the room first');
    expect(biz.site.power.loads.room.some((l) => l.rack === 'half')).toBe(false);
    const { switches, jacks, router } = cabling(biz);
    expect([switches, jacks.get(server.id), router.used]).toStrictEqual([
      [],
      { at: 'none', reason: 'it is in Parts' },
      1,
    ]);
    expect(first.snapshot().site.racks).toMatchObject([{ id: 'half', kind: 'half', place: null }]);
    expect(placeRack(biz, 'half', 'under').ok).toBe(true);
    expect(server.powerButton().ok).toBe(true);
  });

  it('is the 2nd one after the first of its kind; each has its own battery supply and switch', () => {
    const [first] = rackRig({ servers: 0 });
    assert.exists(first);
    const { biz } = first,
      more = biz.site.racks.place('half', null);
    expect(more).toMatchObject({ id: 'rack2', kind: 'half', place: null });
    expect(reasonOf(placeRack(biz, 'rack2', 'under'))).toBe('Under the desk: something stands there');
    expect(placeRack(biz, 'rack2', 'd-low').ok).toBe(true);
    first.money = 1_000_000;
    for (const kind of ['switch', 'battery'] as const) {
      expect(first.rackAdd(kind, { rack: 'rack2' }).ok).toBe(true);
    }
    expect(reasonOf(first.rackAdd('battery', { rack: 'rack2' }))).toBe('the 2nd rack has a battery supply');
    first.advanceBaseTick();
    const { power } = first.snapshot().site;
    expect(biz.site.power.loads['rack2']?.map((l) => l.name)).toStrictEqual(['Switch, 2nd rack']);
    expect(power.batteries).toMatchObject([{ rack: 'rack2', mode: 'line' }]);
    expect(Object.keys(power.strips)).toStrictEqual(['half', 'rack2']);
    expect(cabling(biz).switches.map((s) => s.rack)).toStrictEqual(['half', 'rack2']);
  });

  it('goes by messages of the page', () => {
    const h = host.newHost();
    host.handleMessage(h, { type: 'init', seed: 3, preassembled: true, sandbox: true });
    host.handleMessage(h, { type: 'purchase', id: 'pc2' });
    host.handleMessage(h, { type: 'purchase', id: 'rack1' });
    host.handleMessage(h, { type: 'placePc', machine: 2, place: 'c-high' });
    host.handleMessage(h, { type: 'placeRack', rack: 'half', place: 'w-low' });
    const biz = must(h.business, 'the business');
    expect([biz.machine(2)?.place, biz.site.racks.stands.get('half')?.place]).toStrictEqual(['c-high', 'w-low']);
    host.handleMessage(h, { type: 'powerButton', machine: 2 }); // (a PC that comes built starts at its place)
    expect(host.handleMessage(h, { type: 'placePc', machine: 2, place: 'w-low' })[0]).toStrictEqual({
      type: 'error',
      message: 'placePc: West wall, foot of the shelf: something stands there',
    });
    expect(host.handleMessage(h, { type: 'placePc', machine: 3, place: 'desk' })[0]).toMatchObject({
      message: 'placePc: Server 1 stands in a rack: move it there',
    });
  });
});

/** Two PCs and both racks at the places that a game has always filled. */
function oldRoom(): Game {
  const first = new Game({ seed: 3, sandbox: true, preassembled: true });
  for (const id of ['pc2', 'rack1', 'rack2']) {
    expect(first.purchase(id).ok).toBe(true);
  }
  const pc = must(first.biz.machine(2), 'PC 2');
  expect(placePc(pc, 'bench').ok).toBe(true);
  expect(placeRack(first.biz, 'half', 'under').ok).toBe(true);
  expect(placeRack(first.biz, 'full', 'c').ok).toBe(true);
  return first;
}

/** Three full racks, four half racks and six PCs: the most that the room holds. */
function fullRoom(): Game {
  const first = oldRoom(),
    { biz } = first;
  for (const [kind, places] of [
    ['full', ['a', 'b']],
    ['half', ['d-low', 'e-low', 'w-low']],
  ] as const) {
    for (const place of places) {
      expect(placeRack(biz, biz.site.racks.place(kind, null).id, place).ok).toBe(true);
    }
  }
  for (const place of ['d-mid', 'e-mid', 'w-mid', 'w-high'] as const) {
    join(first, place);
  }
  return first;
}

describe('the shop and the room', () => {
  it('sells PCs and racks for as long as each one has a free place, those in Parts too', () => {
    const { biz } = fullRoom(),
      what = [{ kind: 'pc', caseTier: 1 }, { kind: 'half' }, { kind: 'full' }] as const;
    expect(what.map((x) => noRoomFor(biz, x))).toStrictEqual([
      'the room has no free place for one more PC',
      'the room has no free place for one more half rack',
      'the room has no free place for one more full rack',
    ]);
    placeRack(biz, 'full', null);
    expect(noRoomFor(biz, { kind: 'full' })).toBe('the room has no free place for one more full rack');
    expect(noRoomFor(biz, { kind: 'pc', caseTier: 1 })).toBeNull();
    const { first } = biz;
    for (let n = 0; n < 3; n++) {
      expect(first.purchase('pc2').ok).toBe(true);
    }
    expect(reasonOf(first.purchase('pc2'))).toBe('the room has no free place for one more PC');
  });
});

describe('the save of the places', () => {
  it('says nothing new for the room of an old game', () => {
    const save = file(oldRoom()),
      racks = must(save.site?.racks, 'the racks');
    expect(Object.keys(racks)).toStrictEqual(['nextId', 'half', 'full']);
    expect(save.machines?.some((m) => 'place' in m)).toBe(false);
    expect(save.fleet).not.toHaveProperty('firstPlace');
    const back = Game.fromSave(save).biz;
    expect(back.machines.map((g) => [g.kind, g.place])).toStrictEqual([
      ['pc', 'desk'],
      ['pc', 'bench'],
      ['server', null],
    ]);
    expect(back.site.racks.list.map((r) => [r.id, r.kind, r.place])).toStrictEqual([
      ['half', 'half', 'under'],
      ['full', 'full', 'c'],
    ]);
    expect(file(back.first)).toStrictEqual(save);
  });

  it('gives back the fullest room, and one with things in Parts', () => {
    const first = fullRoom(),
      save = file(first),
      { biz } = Game.fromSave(save);
    expect(file(biz.first)).toStrictEqual(save);
    expect(biz.site.racks.list.map((r) => `${r.id} ${r.place}`)).toStrictEqual([
      'half under',
      'full c',
      'rack3 a',
      'rack4 b',
      'rack5 d-low',
      'rack6 e-low',
      'rack7 w-low',
    ]);
    placePc(first, null);
    placeRack(first.biz, 'rack4', null);
    const later = file(first);
    expect([later.fleet?.firstPlace, Game.fromSave(later).biz.first.place]).toStrictEqual([null, null]);
    expect(file(Game.fromSave(later))).toStrictEqual(later);
  });

  it('says the place of a PC that has always been alone', () => {
    const g = new Game({ seed: 3, preassembled: true });
    expect(g.toSave()).not.toHaveProperty('fleet');
    off(g);
    placePc(g, 'bench');
    expect(Game.fromSave(file(g)).place).toBe('bench');
  });

  it.each<[string, (s: Save) => unknown]>([
    ['machines[0]: Desk: something stands there', (s) => Object.assign(pc2(s), { place: 'desk' })],
    ['the rack "full": Bay A: its shelf is in use', (s) => Object.assign(must(stands(s)[1], 'a rack'), { place: 'a' })],
    ['machines[0] has a place that is not in the room', (s) => Object.assign(pc2(s), { place: 'attic' })],
    [
      '"fleet.firstPlace": Bay C: it has no space',
      (s) => Object.assign(must(s.fleet, 'the fleet'), { firstPlace: 'c' }),
    ],
    ['the rack "half": Bay B: it has no space', (s) => Object.assign(must(stands(s)[0], 'a rack'), { place: 'b' })],
    ['must be a list of {id, kind, place}', (s) => Object.assign(must(stands(s)[0], 'a rack'), { id: 'full' })],
    ['two racks have the same id', (s) => stands(s).push(must(stands(s)[0], 'a rack'))],
    ['"site.racks.rack3" must be a list', (s) => stands(s).push({ id: 'rack3', kind: 'full', place: null })],
  ])('refuses a bad file: %s', (message, change) => {
    const g = oldRoom();
    placePc(must(g.biz.machine(2), 'PC 2'), 'a-mid');
    placeRack(g.biz, 'half', 'd-low');
    const save = file(g);
    expect(Game.fromSave(save).biz.machine(2)?.place).toBe('a-mid');
    change(save);
    expect(() => Game.fromSave(save)).toThrow(message);
  });
});
