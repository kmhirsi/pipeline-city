// The loose cords of the PC on the bench: each plug lies on the stone, clear of the next one and not over the edge.
import { Box3 } from 'three';
import type * as threeTypes from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { BUILD_PRESETS } from '@/features/board/sim/buildspecs';
import { presetGame } from '@/features/board/sim/buildpreset';
import { must } from '@/core/render/must';
import { ALOE_AT, BENCH, PC2_SPOT } from '@/features/room/render/three/roomplan';
import type { Snapshot } from '@/worker/protocol';
import { setLayoutTier } from '../../layout/layout';
import { stood } from '../cableplace.testkit';
import { quietCanvas } from '../testutil';

quietCanvas();
afterAll(() => {
  setLayoutTier(0, 0);
});

const CORDS = ['video', 'lan', 'pcmains'];
const isRig = (o: threeTypes.Object3D): boolean => o.userData['rig'] === true;

/** The cable, unplugged when it is one of the three. */
const out = (c: Snapshot['cables'][number]): Snapshot['cables'][number] => ({
  ...c,
  connected: c.connected && !CORDS.includes(c.id),
});
const present = (o: threeTypes.Object3D | undefined): o is threeTypes.Object3D => o !== undefined;

describe('the loose cords of the PC on the bench', () => {
  it.each(BUILD_PRESETS.map((p) => [p.name, p] as const))('lie side by side on it (%s)', async (_, preset) => {
    const game = await presetGame(preset),
      s = game.snapshot(),
      machine = stood({ ...s, cables: s.cables.map(out) }, 'bench');
    machine.root.updateMatrixWorld(true);
    const boxes = CORDS.map((id) => machine.cableGroup(id)?.children.find(isRig))
      .filter((g) => present(g))
      .map((g) => new Box3().setFromObject(g))
      .toSorted((a, b) => a.min.x - b.min.x);
    expect(boxes.length).toBeGreaterThan(1);
    expect(Math.max(...boxes.map((b) => b.max.z))).toBeLessThan(BENCH.z1);
    expect(boxes.at(0)?.min.x).toBeGreaterThan(ALOE_AT.x + ALOE_AT.r);
    expect(boxes.at(-1)?.max.x).toBeLessThan(PC2_SPOT.x0);
    const gaps = boxes.slice(1).map((b, i) => b.min.x - must(boxes[i], 'the cord before').max.x);
    expect(Math.min(...gaps)).toBeGreaterThan(0);
  });
});
