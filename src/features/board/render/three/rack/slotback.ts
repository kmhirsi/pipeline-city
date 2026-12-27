// What shows through a card's bracket in a shut server (docs/render/rack.md "The tiers"): the card itself is built when the server opens, so until then its ports stand
// in the bracket by themselves, and a dark sheet behind them stands for the inside. In the frame the card lies in (`cardspot.ts`).
import type { Group } from 'three';
import { rectBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { NIC_BRACKET_X } from '../../layout/layout';
import { BRACKET_T, HINGE_Z, bracketSpan } from '../cardspec3d';
import type { CardPlace } from '../cardtypes3d';
import { CAGE, JACK_X, jacksOf } from '../niccopper';
import { nicPorts } from '../nicjack3d';

/** The ports of a network card, and the dark behind any card's bracket. */
export function slotBack(g: Group, { kind, visual, f: { y0 } }: CardPlace): void {
  const s = bracketSpan(y0),
    inX = NIC_BRACKET_X + BRACKET_T,
    ports = kind === 'nic',
    x = ports ? JACK_X + CAGE.d : inX + 40,
    // (a little past the bracket: the eye looks in at a slant)
    lying = { x, y: y0 + s.z0 - HINGE_Z, w: 10, h: s.z1 - s.z0 + 150 };
  if (ports) {
    nicPorts(g, visual, {
      ys: jacksOf(visual, y0),
      Z: HINGE_Z,
      inX,
      steel: mat(0x95_9a_a3, { metalness: 0.8, roughness: 0.44 }),
    });
  }
  g.add(rectBox(lying, HINGE_Z - (s.y1 - y0), HINGE_Z - (s.y0 - y0), mat(0x05_06_08, { roughness: 0.9 })));
}
