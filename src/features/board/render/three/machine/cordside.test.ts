/* oxlint-disable import/max-dependencies -- a whole machine at each kind of place */
// The loose cords of a PC off the desk: each plug lies beside the case, clear of the next one and not over the edge of the bench or the board.
import { Box3 } from 'three';
import type * as threeTypes from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { BUILD_PRESETS } from '@/features/board/sim/buildspecs';
import { presetGame } from '@/features/board/sim/buildpreset';
import { must } from '@/core/render/must';
import { boxInto } from '@/core/render/three/standview';
import { ALOE_AT, BENCH, CASE_Z, PC2_SPOT } from '@/features/room/render/three/roomplan';
import { SHELF } from '@/features/room/render/three/spots';
import type { Snapshot } from '@/worker/protocol';
import { CASE, DESK_Y, setLayoutTier } from '../../layout/layout';
import { stood } from '../cableplace.testkit';
import type * as placeTypes from '../cableplace.testkit';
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

/** The three cords of the machine of `s` at `place`, all out: their boxes in the room. */
function looseAt(s: Snapshot, place: placeTypes.Place): { boxes: Box3[]; machine: ReturnType<typeof stood> } {
  const machine = stood({ ...s, cables: s.cables.map(out) }, place);
  machine.root.updateMatrixWorld(true);
  return {
    machine,
    boxes: CORDS.map((id) => machine.cableGroup(id)?.children.find(isRig))
      .filter((g) => present(g))
      .map((g) => new Box3().setFromObject(plugIn(g))),
  };
}
/** The plug of a cable (the rest of it is its cord). */
function plugIn(g: threeTypes.Object3D): threeTypes.Object3D {
  const found: threeTypes.Object3D[] = [];
  g.traverse((o) => {
    if (o.userData['plug'] !== undefined) {
      found.push(o);
    }
  });
  return found[0] ?? g;
}

describe('the loose cords of a PC on a shelf or under the desk', () => {
  it.each(['a-high', 'w-low', 'under'] as const)('lie apart beside its case (%s)', async (place) => {
    const game = await presetGame(must(BUILD_PRESETS.at(-1), 'a preset')),
      { boxes, machine } = looseAt(game.snapshot(), place),
      own = boxes.map((b) => boxInto(machine.spot.at, b));
    expect(own.length).toBeGreaterThan(1);
    const pairs = own.flatMap((a, i) => own.slice(i + 1).map((b) => a.intersectsBox(b)));
    expect(pairs).not.toContain(true);
    // (on the board or the floor, west of the case, and not past the case's front by more than a plug)
    expect(Math.max(...own.map((b) => b.min.y))).toBeLessThan(200 - DESK_Y);
    expect(Math.max(...own.map((b) => b.max.x))).toBeLessThan(CASE.x);
    expect(Math.max(...own.map((b) => b.max.z))).toBeLessThan(CASE_Z - 640 + SHELF.z1);
  });
});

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
