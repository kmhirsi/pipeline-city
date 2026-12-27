// The patch panel: 1U, twenty-four RJ45 jacks in groups of six (`rj45jack3d.ts`, the board's and the router's own jack), their numbers over them. At the rear each
// jack has its punch-down block: two rows of slots that take a cable's four pairs, and a bar that the cables are tied to.
import { Group } from 'three';
import { mat } from '@/core/render/three/materials';
import { decal, tex } from '../casekit3d';
import { decalMat } from '../pcbmask3d';
import { boxes } from '../plugkit3d';
import { jackLook } from '../rj45jack3d';
import { jackIn, jackRow } from '../routerjacks3d';
import { earPlate } from './ears';
import { block, face, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { EARS, UNIT, mm } from './plan';

const JACKS = 24,
  GROUP = 6,
  PITCH = 15.4,
  GAP = 8,
  /** The jacks' middle over the panel's foot. */
  JACK_Y = 18,
  WIDE = JACKS * PITCH + (JACKS / GROUP - 1) * GAP;

/** The jacks' middle over the panel's foot (mm): a patch lead's plug goes in there. */
export const PANEL_JACK_Y = JACK_Y;
/** The middle of the jack `k` along the panel (mm). */
export const jackX = (k: number): number => -WIDE / 2 + (k + 0.5) * PITCH + Math.floor(k / GROUP) * GAP;

/** The numbers over the jacks, one strip. */
function numbers(g: Group): void {
  const px = 6,
    map = tex('rack-panel', Math.round(WIDE * px), 40, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#d6d1c2';
      c.font = '600 27px "Segoe UI", "DejaVu Sans", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let k = 0; k < JACKS; k++) {
        c.fillText(String(k + 1), (jackX(k) + WIDE / 2) * px, h / 2);
      }
    });
  g.add(decal(face([-WIDE / 2, WIDE / 2], [27.5, 34.2]), mm(EARS.t) + 1, decalMat(map, { cut: true, rough: 0.6 })));
}

/** The pairs of a cable by their wires' colour: blue, orange, green, brown. */
const PAIRS = [0x2f_63_c8, 0xc8_6a_2f, 0x3f_9a_5a, 0x7a_4a_2c] as const;

/** The rear: a block behind each jack with its slots, the pairs' colours beside them, and the bar on its two arms that the cables lie along. */
function punchDown(g: Group, L: kitTypes.Looks): void {
  const body = mat(0xd6_d1_c2, { roughness: 0.6 }),
    slots = [],
    marks: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[][] = PAIRS.map(() => []);
  g.add(block({ x: [-WIDE / 2, WIDE / 2], y: [6, 34], z: [-34, -12] }, L.plastic, 1));
  for (let k = 0; k < JACKS; k++) {
    const x = jackX(k);
    g.add(block({ x: [x - 6.6, x + 6.6], y: [8, 32], z: [-42, -34] }, body, 0.6));
    for (const s of [-1, 1]) {
      slots.push({ x: mm(x + s * 4), y: mm(20), z: mm(-42), sx: mm(1.4), sy: mm(21), sz: mm(1.2) });
      for (const [p, row] of marks.entries()) {
        row.push({ x: mm(x + s * 1.9), y: mm(12.2 + p * 5.2), z: mm(-42), sx: mm(1.8), sy: mm(3.6), sz: mm(0.8) });
      }
    }
  }
  g.add(boxes(L.dark, slots));
  for (const [p, row] of marks.entries()) {
    g.add(boxes(mat(PAIRS[p] ?? 0, { roughness: 0.6 }), row));
  }
  // the bar for the cables, under their lanes, on an arm from each end of the plate
  const arm = { x: [214, 217] as const, y: [3, 9] as const, z: [-100, 0] as const };
  g.add(
    block(arm, L.satin),
    block(mirrored(arm), L.satin),
    block({ x: [-217, 217], y: [3, 4.4], z: [-100, -56] }, L.satin, 0.4),
  );
}

/** The panel, its frame a server's: its plate on the posts at z 0. */
export function patchPanel(L: kitTypes.Looks): Group {
  const g = new Group(),
    row = jackRow(),
    look = jackLook(L.satin);
  g.name = 'patch panel';
  earPlate(g, UNIT - 0.8, L);
  for (let k = 0; k < JACKS; k++) {
    // (a jack's insert runs back from its face, which stands proud of the plate)
    jackIn(row, { x: mm(jackX(k)), y: mm(JACK_Y), face: mm(EARS.t + 1.2) }, { look, fine: false });
  }
  g.add(row);
  numbers(g);
  punchDown(g, L);
  return settled(g);
}
