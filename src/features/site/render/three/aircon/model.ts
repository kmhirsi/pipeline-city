/* oxlint-disable import/max-dependencies -- the model joins its cover, its outlet, its inside, its pipes and the part outside */
// The whole air conditioner as it hangs (SITE.md "The air conditioner in 3D"): its parts in one frame, each with the materials that its looks change.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { ownMaterials } from '@/core/render/three/artlod';
import type * as materialTypes from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { seeThrough, tag } from '@/core/render/three/pick';
import { settled } from '@/features/board/render/three/rack/kit';
import { COOLER } from '@/features/room/render/three/backwall/plan';
import { lampLitUnder } from '@/features/room/render/three/backwall/lamplit';
import { FRONT_Z } from '@/features/room/render/three/roomplan';
import type { AirModel } from '@/features/site/sim/airUnits';
import { coverOf } from './cover';
import type * as coverTypes from './cover';
import { drumFan } from './drum';
import { skinOf } from './glow';
import { insideOf } from './inside';
import { Louvre } from './louvre';
import { outsideOf, showThrough } from './outside';
import type * as outsideTypes from './outside';
import { lid, lines, outlet } from './pipes';
import { FORMS, SCALE } from './plan';
import type { Spot } from './roomways';

export interface Unit {
  root: Group;
  cover: coverTypes.Cover;
  lid: Group;
  louvre: Louvre;
  drum: Group;
  inside: Group;
  outside: outsideTypes.Outside;
  skins: Record<'cold' | 'warm' | 'pump', materialTypes.PartSkin>;
}

/** Nothing under `o` casts a shadow, and (`dark` false) none falls on it: what moves would have the shadows drawn again, what is inside is lit as if its cover were off. */
function noShadow(o: threeTypes.Object3D, receives: boolean): void {
  o.traverse((x) => {
    if (isMesh(x)) {
      x.castShadow = false;
      x.receiveShadow = receives;
    }
  });
}

/** The socket and the cord, which have the size of the machines' own parts: it undoes the unit's scale. The plate is clear of the unit, on plain wall. */
function socket(form: (typeof FORMS)[AirModel]): Group {
  const g = outlet([(form.w / 2 + 150) * SCALE, 78 * SCALE], [(form.w / 2 - 34) * SCALE, 8 * SCALE, 32 * SCALE]);
  g.scale.setScalar(1 / SCALE);
  return g;
}

/** The parts take the light of the room's lamps and are joined, each for itself. (The patches come first: a copy of a joined material would lose its colours.) */
function finish(parts: readonly threeTypes.Object3D[]): void {
  for (const o of parts) {
    lampLitUnder(o);
    settled(o);
  }
}

/** The unit outside, as it shows through the wall; no ray stops at it. */
function behindWall(): outsideTypes.Outside {
  const outside = outsideOf();
  ownMaterials(outside.root);
  showThrough(outside);
  for (const o of outside.root.children) {
    settled(o);
  }
  outside.root.traverse(seeThrough);
  return outside;
}

export function unitOf(model: AirModel): Unit {
  const form = FORMS[model],
    root = tag(new Group(), 'aircon'),
    cover = coverOf(form),
    inside = insideOf(),
    outside = behindWall(),
    louvre = new Louvre(form),
    drum = drumFan(),
    end = -form.w / 2,
    trunk = lid(end),
    still = [lines(end), socket(form)];
  root.name = 'aircon';
  for (const o of [louvre.root, drum, inside.root]) {
    noShadow(o, o === louvre.root);
  }
  finish([cover.shell, trunk, drum, ...still, ...louvre.root.children, ...inside.root.children]);
  root.add(cover.shell, cover.face, trunk, ...still, louvre.root, drum, inside.root, outside.root);
  root.scale.setScalar(SCALE);
  root.rotation.y = Math.PI;
  root.position.set(COOLER.x + COOLER.w / 2, -(COOLER.y + COOLER.h), FRONT_Z);
  return {
    root,
    cover,
    lid: trunk,
    louvre,
    drum,
    inside: inside.root,
    outside,
    skins: { cold: skinOf(inside.coil, 1), warm: skinOf(outside.coil, 1), pump: skinOf(outside.compressor, 1) },
  };
}

/** Where the unit hangs in the room, for the ways of the air. */
export const SPOT: Spot = {
  x: COOLER.x + COOLER.w / 2,
  half: COOLER.w / 2,
  y0: -(COOLER.y + COOLER.h),
  y1: -COOLER.y,
};
