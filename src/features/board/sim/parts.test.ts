// The kept list of a board's parts (parts.ts) says what a search of the board would say, whoever changed the board and how.

import { beforeEach, describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { parseSave } from '@/worker/game/save';
import { econ } from '@/worker/game/testkit';
import { createBoard } from './board';
import type * as boardTypes from './board';
import { install, uninstall } from './boardEdit';
import { workingCpus } from './boardPower';
import { deviceSpec, findDevices, partsOf } from './parts';

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

/** The answers of the kept list. */
const kept = (board: boardTypes.Board): unknown => ({
  all: partsOf(board).all.map(({ dev, spec }) => [dev.id, spec.id]),
  kinds: board.devices.map((d) => findDevices(board, deviceSpec(d).kind).map((x) => x.id)),
  slots: board.devices.map((d) => partsOf(board).at(d.slot)?.dev.id),
});

/** The same answers from a search. */
const searched = ({ devices }: boardTypes.Board): unknown => ({
  all: devices.map((d) => [d.id, d.spec]),
  kinds: devices.map((d) => devices.filter((x) => deviceSpec(x).kind === deviceSpec(d).kind).map((x) => x.id)),
  slots: devices.map((d) => devices.find((x) => x.slot === d.slot)?.id),
});

/** Puts a part in, and says its id. */
function put(board: boardTypes.Board, spec: string): string {
  const r = install(board, spec, { power: false });
  if (!r.ok) {
    throw new Error(`${spec}: ${r.reason}`);
  }
  return r.id;
}

describe('the parts of a board', () => {
  let board: boardTypes.Board;
  beforeEach(() => {
    board = createBoard(3, 3);
    for (const spec of ['ram1', 'ram1', 'gpu1', 'npu1']) {
      put(board, spec);
    }
    partsOf(board); // (the list is kept from here on)
  });

  it('are kept while nothing changes', () => {
    expect(kept(board)).toStrictEqual(searched(board));
    expect(partsOf(board)).toBe(partsOf(board));
  });

  it('follow a part that goes in and one that comes out', () => {
    put(board, 'ram1');
    expect(findDevices(board, 'ram')).toHaveLength(3);
    expect(kept(board)).toStrictEqual(searched(board));
    uninstall(board, must(findDevices(board, 'gpu')[0]).id);
    expect(findDevices(board, 'gpu')).toStrictEqual([]);
    expect(kept(board)).toStrictEqual(searched(board));
  });

  it('follow a swap that leaves as many parts as before', () => {
    uninstall(board, must(findDevices(board, 'gpu')[0]).id);
    const id = put(board, 'gpu2');
    expect(findDevices(board, 'gpu').map((d) => d.id)).toStrictEqual([id]);
    expect(kept(board)).toStrictEqual(searched(board));
  });

  it('follow a part that is written over in place', () => {
    const stick = must(findDevices(board, 'ram')[0]),
      was = stick.slot;
    stick.slot = 'dimm3';
    expect(partsOf(board).at(was)).toBeUndefined();
    expect(partsOf(board).at('dimm3')?.dev).toBe(stick);
    must(findDevices(board, 'gpu')[0]).spec = 'gpu3';
    expect(kept(board)).toStrictEqual(searched(board));
  });

  it('follow a new list of parts, and a board that takes the place of another', () => {
    const copy = structuredClone(board);
    expect(partsOf(copy).all[0]?.dev).toBe(copy.devices[0]);
    board.devices = board.devices.filter((d) => deviceSpec(d).kind !== 'ram');
    expect(findDevices(board, 'ram')).toStrictEqual([]);
    expect(findDevices(copy, 'ram')).toHaveLength(2);
  });

  it('do not keep what a part is like now: it can burn out', () => {
    const card = must(findDevices(board, 'gpu')[0]);
    card.burnt = true;
    expect(findDevices(board, 'gpu')[0]?.burnt).toBe(true);
    delete card.burnt;
    expect(findDevices(board, 'gpu')[0]?.burnt).toBeUndefined();
  });

  it('a part of an unknown model is an error, as in a search', () => {
    must(board.devices[0]).spec = 'nothing';
    expect(() => partsOf(board)).toThrow('unknown device spec nothing');
  });
});

/** Fits a part from the inventory, and says where. */
function fitted(g: Game, invId: string): string {
  const r = g.install(invId);
  if (!r.ok) {
    throw new Error(r.reason);
  }
  return r.slot;
}

/** One tick; the kept list is right after it. */
function tick(m: Game): void {
  m.advanceBaseTick();
  expect(kept(m.board)).toStrictEqual(searched(m.board));
}

describe('the parts of a machine that runs', () => {
  let g: Game, slot: string;

  /** Is the card on the bus, with a clock? */
  const card = (m: Game): boolean[] => [
    must(m.gpus.find((p) => p.name === slot)).present,
    m.machine.clock.getRate(slot).mul > 0,
  ];

  beforeEach(() => {
    g = new Game({ seed: 3, sandbox: true, preassembled: true, maxed: true, economy: econ() });
    const bought = g.purchase('gpu1');
    slot = fitted(g, bought.ok ? bought.invId : '');
    g.powerButton();
    tick(g);
  });

  it('have the card on the bus, with a clock', () => {
    expect(card(g)).toStrictEqual([true, true]);
  });

  it('lose a card that burns out in the tick after it', () => {
    must(g.board.devices.find((d) => d.slot === slot)).burnt = true;
    tick(g);
    expect(card(g)).toStrictEqual([false, false]);
  });

  it('lose a processor that burns out', () => {
    must(workingCpus(g.board)[0]).burnt = true;
    tick(g);
    expect(workingCpus(g.board)).toStrictEqual([]);
    expect(g.fault()).toBe('the CPU burnt out');
  });

  it('lose a card that the player takes out, and get it back when he puts it in', () => {
    g.powerButton();
    g.uninstall(must(g.board.devices.find((d) => d.slot === slot)).id);
    g.powerButton();
    tick(g);
    expect(card(g)).toStrictEqual([false, false]);
    g.powerButton();
    slot = fitted(g, must(g.inventoryItems().find((x) => x.spec === 'gpu1')).id);
    g.powerButton();
    tick(g);
    expect(card(g)).toStrictEqual([true, true]);
  });

  it('are those of the save after a load, and the first machine keeps its own', () => {
    const file = structuredClone(g.toSave()),
      loaded = Game.fromSave(parseSave(file));
    must(loaded.board.devices.find((d) => d.slot === slot)).burnt = true;
    tick(loaded);
    tick(g);
    expect([card(loaded), card(g)]).toStrictEqual([
      [false, false],
      [true, true],
    ]);
  });
});
