// The loop's hoses on the game's real machine (`machine/hoses.ts`, `world/partplay.ts`): they cost nothing at rest, they move live, and the
// machine draws as it did before once they are back.
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import { drawnMeshes } from '@/core/render/three/partlod';
import { roomGeo } from '@/features/room/render/shell/room';
import { boardOf, changeOf } from './world/change';
import { arrive, leave, moving, newMoves, stepMoves } from './world/partplay';
import { buildMachine, maxedSnapshot, quietCanvas } from './testutil';

type Object3D = threeTypes.Object3D;

quietCanvas();

/** Zooms (pixels a unit) that draw the machine's small parts as stand-ins, and every part as itself. */
const FAR = 0.04,
  NEAR = 10;

/** Is `o` under `root` now? */
function under(o: Object3D, root: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) {
    if (p === root) {
      return true;
    }
  }
  return false;
}

/** Steps the motions until none moves, with the stand-ins' update of each frame. */
function run(mv: ReturnType<typeof newMoves>, frame: () => void): void {
  for (let i = 0; i < 2000 && moving(mv); i++) {
    stepMoves(mv, 0.05);
    frame();
  }
  expect(moving(mv)).toBe(false);
}

/** The snapshot with another CPU in the socket. */
const cpuSwapped = (s: ReturnType<typeof maxedSnapshot>) => ({
  ...s,
  devices: s.devices.map((d) => (d.kind === 'cpu' ? { ...d, id: 'dev900', spec: 'cpu3' } : d)),
});

/** What moves now, and whether the hoses at rest show meanwhile. */
const seenNow = (mv: ReturnType<typeof newMoves>, copy: Object3D): string =>
  `${mv.anims[0]?.kind ?? 'none'} ${String(copy.visible)}`;

describe("the loop's hoses on the game's machine", () => {
  it('stand merged in the cooler at rest, move live, and leave the draws up close as they were', () => {
    const s = maxedSnapshot(),
      m = buildMachine(s, true, true),
      loop = must(m.loop, 'the loop'),
      copy = must(loop.objs[0], 'the copy at rest'),
      lod = must(m.partLod, 'the stand-ins');
    expect(m.hoses).toBeNull();
    expect(under(copy, must(m.cooler, 'the cooler'))).toBe(true);
    expect(under(loop.root, m.root)).toBe(false);
    lod.update(NEAR);
    const near = drawnMeshes(m.root);

    // a radiator taken out, then put back on the same machine (the game builds a new one; the motions are the same)
    const without = s.devices.filter((d) => d.kind !== 'radiator'),
      mv = newMoves(),
      // (no side panel: no frame swings it out of the way here)
      on = {
        root: m.root,
        loop,
        holdDetail: (held: readonly Object3D[]) => {
          m.holdDetail(held);
        },
      },
      frame = (): void => {
        lod.update(FAR);
      };
    const out = { key: 'out', change: changeOf(s.devices, without), board: boardOf(s.devices, s), link: () => [] };
    expect(leave(mv, on, out)).toBe(true);
    expect(mv.anims[0]?.kind).toBe('hoses');
    expect(under(loop.root, m.root)).toBe(true);
    frame();
    expect(copy.visible).toBe(false);
    run(mv, frame);
    arrive(mv, on, { change: changeOf(without, s.devices), board: boardOf(s.devices, s) });
    run(mv, frame);
    expect(copy.visible).toBe(true);
    expect(under(loop.root, m.root)).toBe(false);
    lod.update(NEAR);
    expect(drawnMeshes(m.root)).toBe(near);
    m.dispose();
  }, 120_000);

  it('stay off the pump while it goes back over a CPU that was swapped', () => {
    const s = maxedSnapshot(),
      m = buildMachine(s, true, true),
      loop = must(m.loop, 'the loop'),
      copy = must(loop.objs[0], 'the copy at rest'),
      lod = must(m.partLod, 'the stand-ins'),
      mv = newMoves(),
      on = {
        root: m.root,
        loop,
        holdDetail: (held: readonly Object3D[]) => {
          m.holdDetail(held);
        },
      };
    const next = cpuSwapped(s),
      change = changeOf(s.devices, next.devices);
    const out = { key: 'swap', change, board: boardOf(s.devices, s), link: () => [] },
      cooler = must(m.cooler, 'the cooler'),
      seat = cooler.getWorldPosition(new Vector3()).toArray();
    expect(leave(mv, on, out)).toBe(true);
    run(mv, () => {
      lod.update(FAR);
    });
    expect(leave(mv, on, out)).toBe(false);
    expect(copy.visible).toBe(false);
    expect(m.patch(next, roomGeo())).toBe(true);
    arrive(mv, on, { change, board: boardOf(next.devices, next) });
    const seen = new Set<string>();
    run(mv, () => {
      lod.update(FAR);
      seen.add(seenNow(mv, copy));
    });
    // (the pump's own cable runs out last)
    expect([...seen]).toStrictEqual(['cpu false', 'pump false', 'hoses false', 'cable true', 'none true']);
    expect(cooler.getWorldPosition(new Vector3()).toArray()).toStrictEqual(seat);
    m.dispose();
  }, 120_000);

  it('stand in the cooler again from afar as they did before they moved', () => {
    const m = buildMachine(maxedSnapshot(), true, true),
      loop = must(m.loop, 'the loop'),
      lod = must(m.partLod, 'the stand-ins');
    lod.update(FAR);
    const far = drawnMeshes(m.root);
    loop.live();
    lod.update(FAR);
    expect(drawnMeshes(m.root)).not.toBe(far);
    loop.stand(true);
    lod.update(FAR);
    expect(drawnMeshes(m.root)).toBe(far);
    m.dispose();
  }, 120_000);
});
