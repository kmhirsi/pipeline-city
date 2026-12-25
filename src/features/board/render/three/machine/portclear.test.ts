// The way of a client key into the USB port and out of it (room3d/keyway.ts) keeps clear of the monitor's cable, which hangs behind the port.
import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { BakeQueue } from '@/core/render/three/artlod';
import { must } from '@/core/render/must';
import { roomGeo } from '@/features/room/render/shell/room';
import { wayIn } from '@/features/room/render/three/room3d/keys.testkit';
import { along, outWay } from '@/features/room/render/three/room3d/keyway.testkit';
import { Game } from '@/worker/game/game';
import { Machine3D } from '../machine3d';
import { quietCanvas } from '../testutil';

quietCanvas();

/** Half a key's length, which lies along x near the port, and half its width. */
const HALF = 480,
  HALF_W = 180;

/** The points of the monitor's cable, seated, and its radius. */
function cable(): { points: Vector3[]; r: number } {
  const game = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }),
    machine = new Machine3D(game.snapshot(), roomGeo(), { q: new BakeQueue(), chips: null, inRoom: false }),
    rig = must(machine.rig('video'), 'video'),
    points = rig.seated(rig.model().strands).flat();
  return { points: points.map((p) => new Vector3(...p)), r: rig.look.r };
}

/** The nearest a key whose centre is at `p` comes with its middle line to the points of a cable. */
const gap = (p: Vector3, points: readonly Vector3[]): number =>
  Math.min(...points.map((q) => Math.hypot(Math.max(0, Math.abs(q.x - p.x) - HALF), q.y - p.y, q.z - p.z)));

test('a key goes past the cable of the monitor', () => {
  const { points, r } = cable(),
    way = [...[1, 5, 10].flatMap((id) => wayIn(id)), ...along(outWay(), 100)];
  expect(Math.min(...way.map((p) => gap(p, points)))).toBeGreaterThan(r + HALF_W);
}, 60_000);
