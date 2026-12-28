// The save of a business with several machines (docs/SAVE.md "Machines").

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '../../core/sim/must';
import { ECONOMY } from '../../features/economy/sim/economy';
import { fitOut } from './fleet.testkit';
import { Game } from './game';
import type { Save } from './save';
import { rig } from './testkit';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

const run = (g: Game, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.advanceBaseTick();
  }
};

/** Through JSON, as the app stores it. */
const file = (g: Game): Save => {
  const text = JSON.stringify(g.toSave());
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/prefer-structured-clone -- the text is a save that was just written
  return JSON.parse(text) as Save;
};

/** A PC and a server with an OS each, a router, and the web clients on the server. */
function pair(): { first: Game; second: Game } {
  const first = rig('ssd1');
  for (const id of ['ram2', 'router2']) {
    const part = first.purchase(id);
    first.install(part.ok ? part.invId : '');
  }
  first.purchase('isp2');
  first.connectCable('lan');
  const second = Game.join(first.biz, { id: 2, kind: 'server', name: 'Rack 1' });
  fitOut(second);
  second.setPort('web');
  first.powerButton();
  run(first, 40);
  return { first, second };
}

/** A save of `pair` with this change made to it. */
function broken(change: (s: Save) => unknown): Save {
  const save = file(pair().first);
  change(save);
  return save;
}

const server = (s: Save) => must(s.machines?.[0], 'the server');
const fleet = (s: Save) => must(s.fleet, 'the fleet block');

describe('the save of one PC', () => {
  it('says nothing of other machines', () => {
    const g = rig('ssd1');
    g.setPort('web');
    expect(g.toSave()).not.toHaveProperty('machines');
    expect(g.toSave()).not.toHaveProperty('fleet');
  });
});

describe('the save of several machines', () => {
  it('is the same whichever machine writes it, and after a load', () => {
    const { first, second } = pair();
    first.enqueue({ template: 'web.page', scale: 1, net: true });
    const save = file(first);
    expect(file(second)).toStrictEqual(save);
    expect(save.machines).toHaveLength(1);
    expect(fleet(save)).toMatchObject({ nextId: 3, firstName: 'PC 1', ports: { web: 2 } });
    expect(file(Game.fromSave(save))).toStrictEqual(save);
  });

  it('gives back each machine with its own parts, OS and cable, switched off', () => {
    const { first, second } = pair();
    const back = Game.fromSave(file(first)).biz;
    expect(back.machines.map((g) => [g.id, g.kind, g.name, g.powered])).toStrictEqual([
      [1, 'pc', 'PC 1', false],
      [2, 'server', 'Rack 1', false],
    ]);
    const server2 = must(back.machine(2), 'machine 2');
    expect(server2.board).toStrictEqual(second.board);
    expect(server2.os?.deviceId).toBe(second.os?.deviceId);
    expect(server2.lan).toBe('board');
    expect(back.serverFor('web')).toBe(server2);
    expect(back.clientRng).not.toBe(back.first.machine.prng);
  });

  it('keeps the machine in view; an older save, or one of a machine that is sold, shows the first', () => {
    const { first } = pair();
    first.biz.focus = 2;
    const save = file(first);
    expect(Game.fromSave(save).biz.inView.id).toBe(2);
    delete fleet(save).focus;
    expect(Game.fromSave(save).biz.inView.id).toBe(1);
    first.biz.focus = 9;
    expect(fleet(file(first))).not.toHaveProperty('focus');
  });

  it('goes on the same way from each load of it', () => {
    const save = file(pair().first);
    const runs = [0, 1].map(() => {
      const g = Game.fromSave(save);
      for (const m of g.biz.machines) {
        m.powerButton();
      }
      run(g, 200);
      return file(g);
    });
    expect(runs[0]).toStrictEqual(runs[1]);
    expect(runs[0]?.baseTick).toBe(save.baseTick + 200);
  });

  it.each<[string, (s: Save) => unknown]>([
    ['must be a machine', (s) => Object.assign(server(s), { kind: 'toaster' })],
    ['must be a machine', (s) => Object.assign(server(s), { id: 1 })],
    ['the same id', (s) => s.machines?.push(server(s))],
    [
      'Bench: something stands there',
      (s) => {
        fleet(s).nextId = 5;
        s.machines?.push({ ...server(s), kind: 'pc', id: 3 }, { ...server(s), kind: 'pc', id: 4 });
      },
    ],
    ['"fleet" must be', (s) => Object.assign(fleet(s), { nextId: 2 })],
    ['"fleet" must be', (s) => delete s.fleet],
    ['"fleet.ports" must', (s) => Object.assign(fleet(s).ports, { web: 7 })],
    ['"fleet.focus" must', (s) => Object.assign(fleet(s), { focus: 7 })],
    ['"os" must name', (s) => Object.assign(must(server(s).os, 'an OS'), { deviceId: 'dev99' })],
  ])('refuses a bad file: %s', (message, change) => {
    const save = broken(change);
    expect(() => Game.fromSave(save)).toThrow(message);
  });
});
