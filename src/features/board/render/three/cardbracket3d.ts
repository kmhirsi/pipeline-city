/* oxlint-disable import/max-dependencies -- each kind of card brings its own plate */
// The slot brackets: each card's, folded over at its far end, and the cover of a slot no card fills (card3d.ts).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { rectBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { isPassiveCard } from '../cardform';
import { NIC_BRACKET_X } from '../layout/layout';
import { bracketScrew, gpuBracket } from './cardplate3d';
import * as spec from './cardspec3d';
import type * as cardtypes from './cardtypes3d';
import { wallX } from './casekit3d';
import type * as casekit3dTypes from './casekit3d';
import { nicBracket } from './nic3d';
import { npuBracket } from './npuback3d';

/** The kind's own plate. */
function plateOf(
  c: cardtypes.CardPlace,
  plate: casekit3dTypes.Span,
  steel: threeTypes.MeshStandardMaterial,
): threeTypes.Object3D {
  const { kind, visual, f } = c,
    Z = spec.HINGE_Z,
    Zp = Z - spec.PCB_T,
    bx0 = NIC_BRACKET_X,
    bx1 = NIC_BRACKET_X + spec.BRACKET_T;
  // (a server's card has no display outputs: its plate is a neural card's, all honeycomb)
  if (kind === 'gpu' && !isPassiveCard(visual)) {
    return gpuBracket({ y0: f.y0, zP: Zp }, plate, steel);
  }
  if (kind !== 'nic') {
    const ct = spec.coolerT(kind, visual);
    return npuBracket({ f, Zp, ct }, { x0: bx0, x1: bx1, s: plate }, steel);
  }
  return nicBracket(visual, { y0: f.y0, Z, x0: bx0, x1: bx1, s: plate, m: steel });
}

/**
 * The bracket at the west end, against the case's back: the slot's full plate whatever the card's size (`bracketSpan`, laid down with the card:
 * its depth along the lying y, its height along the lying z), folded over at its far end, where the case's thumbscrew holds it.
 */
export function cardBracket(fades: threeTypes.Group, c: cardtypes.CardPlace): void {
  const { y0 } = c.f,
    Z = spec.HINGE_Z;
  const steel = mat(0x4e_53_60, { metalness: 0.7, roughness: 0.42 });
  const S = spec.bracketSpan(y0),
    ly0 = y0 + S.z0 - Z,
    ly1 = y0 + S.z1 - Z,
    zLo = Z - (S.y1 - y0),
    zHi = Z - (S.y0 - y0);
  fades.add(plateOf(c, { y0: ly0, y1: ly1, z0: zLo, z1: zHi }, steel));
  const fold = { x: NIC_BRACKET_X - 90, y: ly1, w: 90 + spec.BRACKET_T, h: 20 };
  fades.add(rectBox(fold, zLo, zHi, steel), ...bracketScrew({ y: ly1 + 20, zHi }, steel));
}

/**
 * The cover over the rear wall's opening of a slot no card fills (the board's empty slots, and the case's slots the board lacks): the bracket's
 * plate with a column of vent slots cut through it, folded over at its far end like a card's bracket. `tone`: the case's finish (`SLOT_BLANK`).
 */
export function slotBlank(y0: number, tone: number): Group {
  const g = new Group(),
    s = spec.bracketSpan(y0),
    m = mat(tone, { metalness: 0.55, roughness: 0.45 }),
    vents: casekit3dTypes.Span[] = [];
  for (let z = s.z0 + 160; z < s.z1 - 140; z += 72) {
    vents.push({ y0: s.y0 + 140, y1: s.y1 - 140, z0: z - 13, z1: z + 13, r: 12 });
  }
  g.add(wallX(NIC_BRACKET_X, NIC_BRACKET_X + spec.BRACKET_T, s, vents, m));
  const fold = { x: NIC_BRACKET_X - 90, y: s.y0, w: 90 + spec.BRACKET_T, h: s.y1 - s.y0 };
  g.add(rectBox(fold, s.z1, s.z1 + 20, m));
  return g;
}
