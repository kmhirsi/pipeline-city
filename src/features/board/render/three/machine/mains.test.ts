// The PC's loose mains plug (mains.ts): before a hand has moved it, it lies flat on the floor under the desk. The monitor's is always in.
import { Box3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { BakeQueue } from '@/core/render/three/artlod';
import { must } from '@/core/render/must';
import { roomGeo } from '@/features/room/render/shell/room';
import { Game } from '@/worker/game/game';
import { looseState, pivotOf } from '../cablerig3d';
import { Machine3D } from '../machine3d';
import { roomPlates, underDesk } from '../roomwall';
import { quietCanvas } from '../testutil';

quietCanvas();

/** How far the floor is under the scene's zero. */
const FLOOR_Y = -must(underDesk().planes[0], 'floor').d;
/** No hand has moved the plug: it has no rest pose of its own yet. */
const NO_HAND = undefined;

/** The room a plug takes where it lies, and the points of its cord. */
function lying(m: Machine3D, id: string): { box: Box3; cord: number[][] } {
  const rig = must(m.rig(id), id),
    model = rig.model(),
    { rest, strands } = looseState(rig, model.strands, NO_HAND),
    pivot = pivotOf(rig.seat, model.root, rest.pose);
  pivot.updateWorldMatrix(true, true);
  return { box: new Box3().setFromObject(pivot), cord: strands.flat() };
}

describe("the PC's loose mains plug", () => {
  let machine: Machine3D, plug: ReturnType<typeof lying>;

  beforeAll(() => {
    const game = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true });
    game.disconnectCable('pcmains');
    machine = new Machine3D(game.snapshot(), roomGeo(), { q: new BakeQueue(), chips: null, inRoom: false });
    plug = lying(machine, 'pcmains');
  });

  it("is out, and the monitor's is in", () => {
    expect(machine.cableRuns().map((r) => [r.id, r.seated])).toStrictEqual(
      expect.arrayContaining([
        ['pcmains', false],
        ['monmains', true],
      ]),
    );
  });

  it('lies flat on the floor, its cord over it and before the wall', () => {
    const { box, cord } = plug,
      off = box.min.y + FLOOR_Y;
    expect(off).toBeGreaterThanOrEqual(0);
    expect(off).toBeLessThan(30);
    expect(box.max.y - box.min.y).toBeLessThan(600);
    expect(Math.min(...cord.map((p) => must(p[1], 'y')))).toBeGreaterThan(-FLOOR_Y);
    expect(Math.min(...cord.map((p) => must(p[2], 'z')))).toBeGreaterThan(0);
  });

  it('hangs clear of the plate of the internet line', () => {
    const { isp } = roomPlates(),
      { cord } = plug,
      low = cord.filter((p) => must(p[1], 'y') < isp.y1 + 100);
    expect(low.length).toBeGreaterThan(5);
    expect(Math.min(...low.map((p) => must(p[0], 'x')))).toBeGreaterThan(isp.x1 + 60);
  });
});
