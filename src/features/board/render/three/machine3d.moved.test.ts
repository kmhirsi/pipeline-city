// A machine that stands away from the room's origin (the second PC) is patched as one that stands at it: the boxes the cables go round, the air's
// bodies and the cables come out the same in the machine's own space, for every kind of part.
import { assert, beforeAll, describe, expect, it } from 'vitest';
import { Group } from 'three';
import type * as threeTypes from 'three';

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
const g = fullGame();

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
function machineAt(at: readonly [number, number, number]): Machine3D {
  const m = new Machine3D(g.snapshot(), roomGeo(), { q: new BakeQueue(), chips: null, inRoom: true }),
    place = new Group();
  place.position.set(...at);
  place.add(m.root);
  place.updateMatrixWorld(true);
  return m;
}

let here: Machine3D, away: Machine3D;
beforeAll(() => {
  setLayoutTier(3, 3);
  here = machineAt([0, 0, 0]);
  away = machineAt([-39_200, -5660, -1200]);
}, 120_000);

/** Both machines follow the game: patched at once (`plain`), and as the frames make it, the parts built ahead. */
function follow(ahead: boolean): void {
  const s = g.snapshot(),
    geo = roomGeo();
  for (const m of [here, away]) {
    const run = ahead ? m.prepare(s, geo) : null;
    expect([...(run ?? [])].every((x) => x === undefined)).toBe(true);
    expect(m.patch(s, geo)).toBe(true);
  }
  expect(standing(away)).toStrictEqual(standing(here));
}

describe('a machine that stands away from the origin', () => {
  it.each(SLOTS)('is patched as one at the origin: the part in %s', (slot) => {
    const dev = g.snapshot().devices.find((d) => d.slot === slot);
    assert.exists(dev);
    const out = g.uninstall(dev.id);
    assert(out.ok, `${dev.spec} comes out`);
    follow(false);
    assert.exists(out.invId);
    assert(g.install(out.invId, slot).ok, `${dev.spec} goes in`);
    follow(true);
  });
});
