// The way of a client key into the USB port and out of it (room3d/keyway.ts) keeps clear of the monitor's cable, which hangs behind the port.
import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { BakeQueue } from '@/core/render/three/artlod';
import { must } from '@/core/render/must';
import { roomGeo } from '@/features/room/render/shell/room';
import { oneOfEach, poses } from '@/features/room/render/three/room3d/keys.testkit';
import { nearestTo } from '@/features/room/render/three/room3d/keyway.testkit';
import { Game } from '@/worker/game/game';
import { Machine3D } from '../machine3d';
import { quietCanvas } from '../testutil';

quietCanvas();

/** The points of the monitor's cable, seated, and its radius. */
function cable(): { points: Vector3[]; r: number } {
  const game = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }),
    machine = new Machine3D(game.snapshot(), roomGeo(), { q: new BakeQueue(), chips: null, inRoom: false }),
    rig = must(machine.rig('video'), 'video'),
    points = rig.seated(rig.model().strands).flat();
  const at = points.map((p) => new Vector3(...p)),
    between = at.slice(1).flatMap((p, i) => [0.2, 0.4, 0.6, 0.8].map((t) => p.clone().lerp(must(at[i], 'a point'), t)));
  return { points: [...at, ...between], r: rig.look.r };
}

test('a key of each form goes past the cable of the monitor, into the port and out of it', () => {
  const { points, r } = cable(),
    keys = oneOfEach(),
    gaps = keys.flatMap(([k, form]) =>
      [...poses(k, false), ...poses(k, true)].map((at) => nearestTo(points, at, form)),
    );
  expect(new Set(keys.map(([, form]) => form)).size).toBe(6);
  expect(Math.min(...gaps)).toBeGreaterThan(r);
}, 60_000);
