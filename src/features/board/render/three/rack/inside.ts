// What a server's lid covers (docs/render/rack.md): the drive cage and its backplane, the wall of five fans (`fans3d.ts`), the power board, and the board
// (`mainboard.ts`), built in board space and laid flat here.
import { Group } from 'three';
import { SEG, drum } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { fanPart } from '../fans3d';
import { perforatedFlatRun } from '../casekit3d';
import { block } from './kit';
import type * as kitTypes from './kit';
import { mainboard } from './mainboard';
import { BAYS, BOARD, DEPTHS, FANS, SERVER, SUPPLY, mm } from './plan';

/** The board's top over the server's floor: on its standoffs (mm). */
const BOARD_TOP = 8;

/** The drive cage: a steel box behind the bays with a vented top, and the backplane on its back. */
function cage(g: Group, L: kitTypes.Looks): void {
  const [x0, x1] = [-SERVER.w / 2 + 3, BAYS.x[1] + BAYS.n * BAYS.pitch + 2],
    top = SERVER.h - 4;
  g.add(
    block({ x: [x0, x1], y: [SERVER.sheet, top], z: [DEPTHS.cage + 4, -1] }, L.steel),
    block({ x: [x0, x1], y: [3, top - 3], z: [DEPTHS.cage, DEPTHS.cage + 1.6] }, L.pcb),
  );
  const vents = perforatedFlatRun(
    mm(top),
    BAYS.x.map((x) => [mm(x + 4), mm(x + BAYS.n * BAYS.pitch - 4), mm(DEPTHS.cage + 12), mm(-10)]),
    'hex',
    mm(6),
    0x95_9a_a3,
    { metal: 0.6 },
  );
  g.add(...vents.children);
  for (let k = 0; k < 4; k++) {
    const x = x0 + 34 + k * 68;
    g.add(block({ x: [x - 14, x + 14], y: [52, 60], z: [DEPTHS.cage - 7, DEPTHS.cage] }, L.plastic, 0.6));
  }
}

/** The fan wall: five fans in a steel frame, a pull tab on each. Returns the rotors, which the server spins. */
function fanWall(g: Group, L: kitTypes.Looks): Group[] {
  const y = FANS.size / 2 + 3,
    z = DEPTHS.fans,
    half = SERVER.w / 2 - 2;
  for (const dz of [-15, 14]) {
    g.add(block({ x: [-half, half], y: [SERVER.sheet, 9], z: [z + dz, z + dz + 1] }, L.steel));
  }
  return Array.from({ length: FANS.n }, (_, k) => {
    const x = (k - (FANS.n - 1) / 2) * FANS.pitch,
      { root, spin } = fanPart({ size: 40, tier: 1 }, mm(FANS.size), { depth: mm(25), level: 1 });
    root.position.set(mm(x), mm(y), mm(z));
    const { rotor } = spin;
    // (the wall is one part: what stands still in a fan merges with it, its rotor turns in a frame of its own)
    const turning = new Group();
    turning.position.copy(root.position);
    turning.userData['spin'] = true;
    turning.add(rotor);
    g.add(root, turning);
    g.add(block({ x: [x - 14, x + 14], y: [y + 40, y + 41.6], z: [z - 5, z + 5] }, L.touch, 0.5));
    if (k > 0) {
      const w = x - FANS.pitch / 2;
      g.add(block({ x: [w - 0.6, w + 0.6], y: [SERVER.sheet, 76], z: [z - 15, z + 15] }, L.steel));
    }
    return turning;
  });
}

/** The power board before the supplies: their two sockets, its capacitors, and the copper bars to the mainboard. */
function powerBoard(g: Group, L: kitTypes.Looks, d: number): void {
  const z1 = -d + SUPPLY.d + 1,
    x0 = 100,
    x1 = SUPPLY.x + SUPPLY.w,
    copper = mat(0xc0_79_3a, { metalness: 0.85, roughness: 0.34 }),
    sleeve = mat(0x16_29_4d, { roughness: 0.5 });
  g.add(
    block({ x: [x0, x1], y: [6.4, 8], z: [z1, z1 + 44] }, L.pcb),
    block({ x: [SUPPLY.x + 8, x1 - 8], y: [8, 74], z: [z1, z1 + 9] }, L.plastic, 0.8),
  );
  for (let k = 0; k < 5; k++) {
    const x = mm(SUPPLY.x + 9 + k * 13.5),
      c = mm(z1 + 24);
    const can = drum({ x, y: 0, z0: 0, z1: mm(24), r: mm(5), sides: SEG.part }, sleeve),
      cap = drum({ x, y: 0, z0: mm(24), z1: mm(24.3), r: mm(4.3), sides: SEG.part }, L.bright);
    for (const o of [can, cap]) {
      // (a drum lies along z: stood up on the board)
      o.rotation.x = 0;
      o.position.set(x, mm(8) + o.position.z, c);
      g.add(o);
    }
  }
  for (const z of [z1 + 12, z1 + 28]) {
    const bar = [BOARD.x + BOARD.w - 14, x0 + 16] as const;
    g.add(
      block({ x: bar, y: [12, 13.6], z: [z, z + 9] }, copper),
      // (sleeved between its two bolted ends)
      block({ x: [bar[0] + 10, bar[1] - 10], y: [11.4, 14.2], z: [z - 0.6, z + 9.6] }, L.plastic, 0.6),
    );
    for (const x of [BOARD.x + BOARD.w - 9, x0 + 9]) {
      g.add(block({ x: [x - 4, x + 4], y: [8, 12], z: [z + 0.5, z + 8.5] }, copper));
    }
  }
}

/** The inside in the server's frame, and the rotors it turns. */
export function serverInside(L: kitTypes.Looks, d: number): { root: Group; rotors: Group[] } {
  const g = new Group(),
    flat = new Group();
  g.name = 'server inside';
  cage(g, L);
  const rotors = fanWall(g, L);
  powerBoard(g, L, d);
  // board space (x east, y north, z up) laid flat: its north edge to the rear
  flat.rotation.x = -Math.PI / 2;
  flat.position.set(mm(BOARD.x), mm(BOARD_TOP) - BOARD_Z, mm(DEPTHS.board - BOARD.d));
  flat.add(mainboard(L));
  g.add(flat);
  return { root: g, rotors };
}
