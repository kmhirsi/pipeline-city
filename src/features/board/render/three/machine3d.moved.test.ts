// A machine that stands away from the room's origin (the second PC) is patched as one that stands at it: the boxes the cables go round, the air's
// bodies and the cables come out the same in the machine's own space, for every kind of part.
import { assert, beforeAll, describe, expect, it, test } from 'vitest';
import { Group } from 'three';
import type * as threeTypes from 'three';

import { machine } from '@/features/helper/sim/helper.rig';
import { Game } from '@/worker/game/game';
import { BakeQueue } from '@/core/render/three/artlod';
import { roomGeo } from '@/features/room/render/shell/room';
import { setLayoutTier } from '../layout/layout';
import { ownBox } from './machine/own-box';
import { Machine3D } from './machine3d';
import { quietCanvas } from './testutil';

quietCanvas();

/** A part of each kind by its slot, fans before what holds them, the cooler before the CPU: a host takes what sits on it along. */
const SLOTS = [
  'front0',
  'vrm-sink0.fan0',
  'cooler0',
  'cpu0',
  'atx-plus0',
  'vrm-sink0',
  'ram-sink0',
  'rad-top',
  'dimm7',
  'sata0',
  'sata1',
  'pcie0',
  'pcie2',
  'pcie3',
  'tpm0',
];

/** The sandbox's biggest machine, with the cards and the drives it leaves out. */
function fullGame(): Game {
  const full = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true });
  for (const spec of ['gpu2', 'gpu1', 'npu1', 'tpm1', 'ssd1', 'hdd0']) {
    const bought = full.purchase(spec);
    assert(bought.ok, `buy ${spec}`);
    assert(full.install(bought.invId).ok, `fit ${spec}`);
  }
  return full;
}

/** The helper slot is on the smaller boards only. */
function helperGame(): Game {
  const small = machine('cache1');
  assert(small.powerButton().ok, 'power off');
  return small;
}

const round = (v: readonly number[]): number[] => v.map((x) => Math.round(x * 100) / 100 + 0);
const boxOf = (b: threeTypes.Box3): number[] => round([...b.min.toArray(), ...b.max.toArray()]);

/** All that a patch leaves in the machine's own space: the parts' boxes, the bodies in the air, the cables' ways and what the cables' meshes fill. */
function standing(m: Machine3D): unknown {
  return {
    solids: [...m.solids.values()].map((b) => round([...b.min, ...b.max])),
    air: m.airBodies().map((b) => ({ id: b.id, box: round([...b.min, ...b.max]) })),
    runs: [...m.runs.keys()],
    wires: m.wires.children.map((o) => boxOf(ownBox(m.root, o))),
    body: boxOf(m.bodyBox()),
  };
}

/** A machine whose root's parent stands at `at`. */
function machineAt(g: Game, at: readonly [number, number, number]): Machine3D {
  const m = new Machine3D(g.snapshot(), roomGeo(), { q: new BakeQueue(), chips: null, inRoom: true }),
    place = new Group();
  place.position.set(...at);
  place.add(m.root);
  place.updateMatrixWorld(true);
  return m;
}

interface Pair {
  g: Game;
  here: Machine3D;
  away: Machine3D;
}
function pairOf(g: Game): Pair {
  const { board, caseTier } = g.snapshot();
  setLayoutTier(board.tier, caseTier);
  return { g, here: machineAt(g, [0, 0, 0]), away: machineAt(g, [-39_200, -5660, -1200]) };
}

/** Both machines follow the game: patched at once (`plain`), and as the frames make it, the parts built ahead. */
function follow({ g, here, away }: Pair, ahead: boolean): void {
  const s = g.snapshot(),
    geo = roomGeo();
  for (const m of [here, away]) {
    const run = ahead ? m.prepare(s, geo) : null;
    expect([...(run ?? [])].every((x) => x === undefined)).toBe(true);
    expect(m.patch(s, geo)).toBe(true);
  }
  expect(standing(away)).toStrictEqual(standing(here));
}

/** The part in `slot` goes out and in again. */
function refit(pair: Pair, slot: string): void {
  const { g } = pair,
    dev = g.snapshot().devices.find((d) => d.slot === slot);
  assert.exists(dev);
  const out = g.uninstall(dev.id);
  assert(out.ok, `${dev.spec} comes out`);
  follow(pair, false);
  assert.exists(out.invId);
  assert(g.install(out.invId, slot).ok, `${dev.spec} goes in`);
  follow(pair, true);
}

describe('a machine that stands away from the origin', () => {
  let full: Pair;
  beforeAll(() => {
    full = pairOf(fullGame());
  }, 120_000);

  it.each(SLOTS)('is patched as one at the origin: the part in %s', (slot) => {
    expect.hasAssertions();
    refit(full, slot);
  });
});

test('a small board away from the origin is patched as one at it: the helper module', { timeout: 60_000 }, () => {
  expect.hasAssertions();
  refit(pairOf(helperGame()), 'helper0');
});
