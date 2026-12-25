// A liquid loop's hoses in the game's motions (`phases.ts`): they come off before the parts they join and go on after them, and a change undone
// or cut short leaves them on their fittings when the loop stays.
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import { dev } from '@/core/ui/testdata';
import type { DeviceSnap } from '@/worker/game/types';
import { LoopHoses } from '../cooler3d';
import { boardOf, changeOf } from './change';
import { arrive, callOff, leave, moving, newMoves, stepMoves } from './partplay';

type Object3D = threeTypes.Object3D;

const TIERS = { boardTier: 3, caseTier: 3 };
const cpu = dev({ id: 'dev1', spec: 'cpu3', kind: 'cpu', slot: 'cpu0' }),
  cpu2 = dev({ id: 'dev2', spec: 'cpu4', kind: 'cpu', slot: 'cpu0' }),
  pump = dev({ id: 'dev3', spec: 'cooler2', kind: 'cooler', slot: 'cooler0' }),
  rad = dev({ id: 'dev5', spec: 'rad2', kind: 'radiator', slot: 'rad-top' }),
  ram = dev({ id: 'dev7', spec: 'ram0', kind: 'ram', slot: 'dimm0' });

const box = (): Mesh => new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());

/** A room's machine with a loop: each part's object by its id, and the hoses at rest as a copy in the cooler. */
function machine(devs: readonly DeviceSnap[]) {
  const root = new Group();
  for (const d of devs) {
    const o = new Group().add(box());
    o.userData['id'] = d.id;
    root.add(o);
  }
  const of = (id: string): Object3D =>
    must(
      root.children.find((o) => o.userData['id'] === id),
      id,
    );
  const cooler = of(pump.id),
    loop = new LoopHoses(
      [
        [
          { at: [0, 0, 0], dir: [0, 1, 0] },
          { at: [0, 4000, 0], dir: [0, -1, 0] },
        ],
      ],
      { planes: [], solids: [] },
    );
  loop.restIn(cooler, root);
  const settled = vi.fn<() => void>();
  loop.settled = () => {
    settled();
  };
  const m = { root, loop, holdDetail: vi.fn<(held: readonly Object3D[]) => void>() };
  return { m, of, settled, copy: must(loop.objs[0], 'copy') };
}

const link = () => [];
/** What `leave` and `arrive` take for a change from some parts to others. */
const go = (was: readonly DeviceSnap[], is: readonly DeviceSnap[]) => ({
  key: is.map((d) => d.spec).join(','),
  change: changeOf(was, is),
  board: boardOf(was, TIERS),
  link,
});
const come = (was: readonly DeviceSnap[], is: readonly DeviceSnap[]) => ({
  change: changeOf(was, is),
  board: boardOf(is, TIERS),
});

/** Steps the motions until none moves; gives their kinds in turn. */
function run(mv: ReturnType<typeof newMoves>): string[] {
  const kinds: string[] = [];
  for (let i = 0; i < 2000 && moving(mv); i++) {
    const kind = mv.anims[0]?.kind;
    if (kind !== undefined && kind !== kinds.at(-1)) {
      kinds.push(kind);
    }
    stepMoves(mv, 0.05);
  }
  expect(moving(mv)).toBe(false);
  return kinds;
}

describe("the loop's hoses in the game", () => {
  it('come off live before the pump goes, their copy out of sight, and stay off', () => {
    const { m, copy } = machine([cpu, pump, rad]),
      mv = newMoves();
    expect(m.loop.root.parent).toBeNull();
    expect(leave(mv, m, go([cpu, pump, rad], [cpu, rad]))).toBe(true);
    expect(m.loop.root.parent).toBe(m.root);
    expect(m.loop.root.visible).toBe(true);
    expect(copy.visible).toBe(false);
    expect(run(mv)).toStrictEqual(['hoses', 'pump']);
    expect(copy.visible).toBe(false);
    expect(m.loop.root.parent).toBeNull();
  });

  it('come off before the radiator, and before the CPU with its cooler', () => {
    const a = machine([cpu, pump, rad]),
      b = machine([cpu, pump, rad]),
      mv = newMoves();
    leave(mv, a.m, go([cpu, pump, rad], [cpu, pump]));
    expect(run(mv)).toStrictEqual(['hoses', 'radiator']);
    const next = newMoves();
    leave(next, b.m, go([cpu, pump, rad], [rad]));
    expect(run(next)).toStrictEqual(['hoses', 'pump', 'cpu']);
  });

  it('go on after the part that makes the loop, out of sight until their turn, and end as their copy in the cooler', () => {
    const { m, copy, settled } = machine([cpu, pump, rad]),
      mv = newMoves();
    arrive(mv, m, come([cpu, pump], [cpu, pump, rad]));
    expect(copy.visible).toBe(false);
    expect(m.loop.root.visible).toBe(false);
    expect(run(mv)).toStrictEqual(['radiator', 'hoses']);
    expect(copy.visible).toBe(true);
    expect(m.loop.root.parent).toBeNull();
    expect(settled).toHaveBeenCalledOnce();
  });

  it('come off with the pump for a CPU that is swapped, and go on again last', () => {
    const { m, of, copy } = machine([cpu, cpu2, pump, rad]),
      mv = newMoves(),
      was = [cpu, pump, rad],
      is = [cpu2, pump, rad];
    leave(mv, m, go(was, is));
    expect(run(mv)).toStrictEqual(['hoses', 'pump', 'cpu']);
    // (the frame asks again once they are out: the machine follows now)
    expect(leave(mv, m, go(was, is))).toBe(false);
    expect(of(pump.id).visible).toBe(false);
    arrive(mv, m, come(was, is));
    expect(run(mv)).toStrictEqual(['cpu', 'pump', 'hoses']);
    expect(of(pump.id).visible).toBe(true);
    expect(of(pump.id).position.toArray()).toStrictEqual([0, 0, 0]);
    expect(of(pump.id).rotation.z).toBe(0);
    expect(copy.visible).toBe(true);
  });

  it('stand on their fittings again when the change is undone', () => {
    const { m, of, copy } = machine([cpu, pump, rad]),
      mv = newMoves();
    leave(mv, m, go([cpu, pump, rad], [cpu, rad]));
    stepMoves(mv, 0.5);
    callOff(mv);
    expect(run(mv)).toStrictEqual(['hoses']);
    expect(copy.visible).toBe(true);
    expect(m.loop.root.parent).toBeNull();
    expect(of(pump.id).visible).toBe(true);
    // (undone once the hoses and the pump are off: the pump goes back first)
    leave(mv, m, go([cpu, pump, rad], [cpu, rad]));
    run(mv);
    callOff(mv);
    expect(run(mv)).toStrictEqual(['pump', 'hoses']);
    expect(copy.visible).toBe(true);
    expect(of(pump.id).visible).toBe(true);
    expect(of(pump.id).position.z).toBe(0);
  });

  it('go back with the pump when a new change keeps the loop, and only the part that goes then moves', () => {
    const { m, of, copy } = machine([cpu, pump, rad, ram]),
      mv = newMoves(),
      was = [cpu, pump, rad, ram];
    leave(mv, m, go(was, [cpu, rad, ram]));
    stepMoves(mv, 0.5);
    // (what moves ends its way first, quickly)
    expect(leave(mv, m, go(was, [cpu, pump, rad]))).toBe(true);
    expect(run(mv)).toStrictEqual(['hoses', 'pump']);
    leave(mv, m, go(was, [cpu, pump, rad]));
    expect(copy.visible).toBe(true);
    expect(of(pump.id).visible).toBe(true);
    expect(run(mv)).toStrictEqual(['ram']);
    expect(of(ram.id).visible).toBe(false);
  });

  it('stay off when a new change takes the pump out too: they do not come off twice', () => {
    const { m, copy } = machine([cpu, pump, rad, ram]),
      mv = newMoves(),
      was = [cpu, pump, rad, ram];
    leave(mv, m, go(was, [cpu, rad, ram]));
    stepMoves(mv, 0.5);
    leave(mv, m, go(was, [cpu, rad]));
    run(mv);
    leave(mv, m, go(was, [cpu, rad]));
    expect(copy.visible).toBe(false);
    expect(run(mv)).toStrictEqual(['ram']);
  });

  it('end on their fittings when a new change waits for their way in', () => {
    const { m, copy } = machine([cpu, pump, rad, ram]),
      mv = newMoves();
    arrive(mv, m, come([cpu, pump, ram], [cpu, pump, rad, ram]));
    leave(mv, m, go([cpu, pump, rad, ram], [cpu, pump, rad]));
    expect(run(mv)).toStrictEqual(['radiator', 'hoses']);
    leave(mv, m, go([cpu, pump, rad, ram], [cpu, pump, rad]));
    expect(copy.visible).toBe(true);
    expect(m.loop.root.parent).toBeNull();
    expect(run(mv)).toStrictEqual(['ram']);
  });
});
