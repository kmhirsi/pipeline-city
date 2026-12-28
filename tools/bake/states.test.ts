// What of the room that comes and goes the bake's export has (docs `src/features/room/light.md`, "The room bakes empty"): the decor, each in its pass, and no guest.
import { expect, test } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { NO_RACKS, rackStates, setsOf, showRacks } from '@/features/room/render/three/backwall/backwall';
import { CEIL_Y, EAST_X, FLOOR_Y, FRONT_Z, WEST_X } from '@/features/room/render/three/roomplan';
import { exportRoom, lightGrid } from './scene';

const box = (): Mesh => new Mesh(new BoxGeometry(1000, 1000, 1000), new MeshStandardMaterial());

test('gives each thing of the decor its pass, whichever shows now, the rest of the room none, and leaves the guests out', () => {
  const root = new Group(),
    sets = rackStates();
  root.add(box(), ...setsOf(sets));
  for (const s of setsOf(sets)) {
    s.add(box());
  }
  const room = {
      root,
      sets,
      frame: () => {
        // (no lights to set)
      },
      lightGroups: () => [],
    },
    states = (): (string | undefined)[] => exportRoom(room, []).meshes.map((m) => m.state);
  showRacks(sets, NO_RACKS);
  const was = states();
  // (the room's own box, the drawers, the legs, the cabinet, the back wall's set)
  expect(was).toStrictEqual([undefined, 'decor', 'legs', 'decor', undefined]);
  showRacks(sets, {
    racks: [
      { place: 'under', kind: 'half' },
      { place: 'c', kind: 'full' },
    ],
  });
  expect(states()).toStrictEqual(was);
});

test('keeps every point of the light grid in the room, and gives each its place in the file: x first, then y, then z', () => {
  const { grid, points } = lightGrid(),
    { size, from, step } = grid,
    last = ([0, 1, 2] as const).map((k) => from[k] + (size[k] - 1) * step[k]),
    // (Blender's x is the game's)
    xs = points.slice(0, size[0]).map(([x]) => x),
    rest = points.slice(0, size[0]).map(([, y, z]) => `${y} ${z}`);
  expect(points).toHaveLength(size[0] * size[1] * size[2]);
  expect(from[0]).toBeGreaterThan(WEST_X);
  expect(last[0]).toBeLessThan(EAST_X);
  expect(from[1]).toBeGreaterThan(-FLOOR_Y);
  expect(last[1]).toBeLessThan(-CEIL_Y);
  expect(last[2]).toBeLessThan(FRONT_Z);
  // (the first points go one step to the east each)
  expect(xs).toStrictEqual(xs.toSorted((a, b) => a - b));
  expect(new Set(xs).size).toBe(size[0]);
  expect(new Set(rest).size).toBe(1);
});
