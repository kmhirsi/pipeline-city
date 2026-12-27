// The patch panel: 1U, twenty-four RJ45 jacks in groups of six (`rj45jack3d.ts`, the board's and the router's own jack), their numbers over them.
import { Group } from 'three';
import { decal, tex } from '../casekit3d';
import { decalMat } from '../pcbmask3d';
import { jackLook } from '../rj45jack3d';
import { jackIn, jackRow } from '../routerjacks3d';
import { earPlate } from './ears';
import { block, face, settled } from './kit';
import type * as kitTypes from './kit';
import { EARS, UNIT, mm } from './plan';

const JACKS = 24,
  GROUP = 6,
  PITCH = 15.4,
  GAP = 8,
  /** The jacks' middle over the panel's foot. */
  JACK_Y = 18,
  WIDE = JACKS * PITCH + (JACKS / GROUP - 1) * GAP;

/** The middle of the jack `k` along the panel (mm). */
const jackX = (k: number): number => -WIDE / 2 + (k + 0.5) * PITCH + Math.floor(k / GROUP) * GAP;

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
  // the blocks behind the jacks, where a cable of the house would end
  g.add(block({ x: [-WIDE / 2, WIDE / 2], y: [6, 34], z: [-34, -12] }, L.plastic, 1));
  return settled(g);
}
