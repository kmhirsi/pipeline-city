// The room's two states in the bake's export (docs `src/features/room/light.md`, "Two states of the room"): without the server racks, and with both.
import { expect, test } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { NO_RACKS, rackStates, setsOf, showRacks } from '@/features/room/render/three/backwall/backwall';
import { exportRoom } from './scene';

const box = (): Mesh => new Mesh(new BoxGeometry(1000, 1000, 1000), new MeshStandardMaterial());

test('gives each thing of the server racks its state, whichever shows now, and the rest of the room none', () => {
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
  expect(was).toStrictEqual([undefined, 'none', 'racks', 'none', 'racks', 'racks', 'racks', undefined]);
  showRacks(sets, { half: true, full: true, cooler: true });
  expect(states()).toStrictEqual(was);
});
