// What is in a server's supply (docs/render/rack.md "Inside a server"), in the supply's own frame (`supply.ts`), along the way of the power: the mains filter
// behind the inlet, the bulk capacitors, the switches on their heat sinks, the transformer, the output's capacitors, the card edge that goes into the server. New: the PC's supply has a painted inside only.
import { Mesh, TorusGeometry } from 'three';
import type * as threeTypes from 'three';
import { SEG, place } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { alu, copper } from '../cooler/look';
import { block, capacitor } from './kit';
import type * as kitTypes from './kit';
import { SUPPLY, mm } from './plan';

/** The board's top in the supply (mm). */
const TOP = 5.4;

/** A choke: a ring core wound in copper, standing across the supply. */
function choke(g: threeTypes.Group, o: { x: number; z: number; r: number }): void {
  const [mid, thick] = [mm(o.r * 0.68), mm(o.r * 0.32)],
    ring = place(new Mesh(new TorusGeometry(mid, thick, SEG.lowDisc, SEG.disc), copper()));
  ring.position.set(mm(o.x), mm(TOP + o.r + 0.6), mm(o.z));
  ring.rotation.y = 0.5;
  g.add(ring);
}

/** A heat sink: a plate on edge along the supply with fins to one side, the switches screwed on the other. */
function sink(
  g: threeTypes.Group,
  o: { x: number; z: readonly [number, number]; dir: 1 | -1 },
  L: kitTypes.Looks,
): void {
  const m = alu(0x95_9a_a3, 0.4),
    { x, z, dir } = o;
  g.add(block({ x: [x - 1, x + 1], y: [TOP, TOP + 27], z }, m));
  for (let k = 0; k < 6; k++) {
    const y = TOP + 6 + k * 4;
    g.add(block({ x: dir > 0 ? [x + 1, x + 6] : [x - 6, x - 1], y: [y, y + 0.9], z }, m));
  }
  const n = 3,
    step = (z[1] - z[0]) / n;
  for (let k = 0; k < n; k++) {
    const c = z[0] + (k + 0.5) * step,
      face = dir > 0 ? ([x - 5, x - 1] as const) : ([x + 1, x + 5] as const);
    g.add(
      block({ x: face, y: [TOP + 4, TOP + 20], z: [c - 5, c + 5] }, L.plastic, 0.4),
      block({ x: [face[0] + 1.6, face[1] - 1.6], y: [TOP, TOP + 4], z: [c - 3, c + 3] }, L.bright),
    );
  }
}

/** The transformer: its ferrite core round a winding in yellow tape. */
function transformer(g: threeTypes.Group, x: number, z: number): void {
  const ferrite = mat(0x2a_2d_32, { roughness: 0.75 }),
    tape = mat(0xd9_a7_2b, { roughness: 0.55 });
  g.add(
    block({ x: [x - 12, x + 12], y: [TOP + 2, TOP + 27], z: [z - 12, z + 12] }, tape, 1.6),
    block({ x: [x - 16, x + 16], y: [TOP + 1, TOP + 6], z: [z - 8, z + 8] }, ferrite, 0.6),
    block({ x: [x - 16, x + 16], y: [TOP + 23, TOP + 28.4], z: [z - 8, z + 8] }, ferrite, 0.6),
    block({ x: [x - 16, x - 12.4], y: [TOP + 1, TOP + 28.4], z: [z - 8, z + 8] }, ferrite, 0.6),
    block({ x: [x + 12.4, x + 16], y: [TOP + 1, TOP + 28.4], z: [z - 8, z + 8] }, ferrite, 0.6),
  );
}

/** The card edge that goes into the server: the board runs on out of the front end, its lands in gold on both faces. */
export function cardEdge(g: threeTypes.Group, L: kitTypes.Looks): void {
  const { w, d } = SUPPLY,
    gold = mat(0xd4_af_5f, { metalness: 1, roughness: 0.25 });
  g.add(block({ x: [10, w - 10], y: [TOP - 1.6, TOP], z: [-d - 9, -d + 3] }, L.pcb));
  for (let x = 12; x < w - 13; x += 4.2) {
    g.add(block({ x: [x, x + 3], y: [TOP - 1.7, TOP + 0.1], z: [-d - 8.4, -d - 1] }, gold));
  }
}

/** The parts on the supply's board. They are built when its lid first goes, so they are fine ones. */
export function supplyInside(g: threeTypes.Group, L: kitTypes.Looks): void {
  const { w, d } = SUPPLY,
    // (the supply's own controller stands on a small board of its own)
    small = mat(0x1c_4a_34, { roughness: 0.6 });
  g.add(block({ x: [2, w - 2], y: [TOP - 1.6, TOP], z: [-d + 3, -30] }, L.pcb));
  choke(g, { x: 58, z: -42, r: 11 });
  g.add(block({ x: [42, 47], y: [TOP, TOP + 14], z: [-52, -33] }, mat(0xc9_a2_27, { roughness: 0.5 }), 0.6));
  g.add(block({ x: [30, 38], y: [TOP, TOP + 12], z: [-50, -36] }, mat(0x2a_5f_a8, { roughness: 0.5 }), 1));
  for (const z of [-70, -96]) {
    g.add(...capacitor({ x: 57, y: TOP, z, r: 12, h: 29, sides: SEG.drum }, L));
  }
  sink(g, { x: 34, z: [-102, -58], dir: -1 }, L);
  transformer(g, 53, -128);
  sink(g, { x: 26, z: [-150, -110], dir: -1 }, L);
  choke(g, { x: 13, z: -122, r: 8 });
  for (let k = 0; k < 5; k++) {
    g.add(...capacitor({ x: 12 + k * 12, y: TOP, z: -160, r: 4.6, h: 20, sides: SEG.disc }, L));
  }
  g.add(block({ x: [6, 7.4], y: [TOP, TOP + 22], z: [-104, -62] }, small));
  for (const z of [-94, -82, -72]) {
    g.add(block({ x: [7.4, 8.8], y: [TOP + 8, TOP + 15], z: [z - 3.4, z + 3.4] }, L.plastic));
  }
}
