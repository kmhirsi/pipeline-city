/* oxlint-disable import/max-dependencies -- a supply that comes out: its tail, its case, its inside, its movement */
// A server's supply (docs/render/rack.md "Inside a server"): a slim unit that slides in from the rear. Its rear end is `supplytail.ts`, its inside
// `supplyinside.ts`. In the frame of its tail: it goes into the server along -z.
import { Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { fadeTree, ownMaterials } from '@/core/render/three/artlod';
import { decalTop, perfMat, perforated } from '../casekit3d';
import { fanPart } from '../fans3d';
import { decalMat } from '../pcbmask3d';
import { ratingLabel } from '../psulabel3d';
import { mould } from './copies';
import { block, face, settled } from './kit';
import type * as kitTypes from './kit';
import { SUPPLY_MOVE, moveAt } from './moves';
import { partOf } from './moving';
import type * as movingTypes from './moving';
import { SUPPLY, mm } from './plan';
import { cardEdge, supplyInside } from './supplyinside';
import { FAN, HANDLE, handle, latch, rearFace, supplySpot } from './supplytail';
import { supplyForm } from './tiers';

/** The fan's middle. */
const FAN_AT = new Vector3(mm(FAN.x), mm(SUPPLY.h / 2), -mm(2 + FAN.d / 2));

/** The case but for its lid: the floor, the sides, the vented front end. */
function tub(g: Group, L: kitTypes.Looks): void {
  const { w, h, d } = SUPPLY;
  g.add(
    block({ x: [0, w], y: [0.6, 1.4], z: [-d, -1] }, L.steel),
    block({ x: [0, 0.8], y: [1.4, h - 0.6], z: [-d, -1] }, L.steel),
    block({ x: [w - 0.8, w], y: [1.4, h - 0.6], z: [-d, -1] }, L.steel),
  );
  const vents = new Group();
  perforated(vents, face([1, w - 1], [9, h - 1]), { z: 0, kind: 'hex', pitch: mm(4), tone: 0x95_9a_a3, metal: 0.6 });
  vents.rotation.y = Math.PI;
  vents.position.set(mm(w), 0, -mm(d));
  g.add(vents);
}

/** A supply that comes out, with its inside. */
interface Supply extends movingTypes.Part {
  rotor: threeTypes.Object3D;
  /** What its status light hangs on. */
  body: Group;
  /** How much of its lid is drawn (0 to 1): the inside is built when it first goes, and shows then. */
  cover: (a: number) => void;
}

/** Its lid, with the label of a supply of `watts`, and with vents near the fan when it has them. */
function lidPart(L: kitTypes.Looks, { watts, vented }: ReturnType<typeof supplyForm>): Group {
  const lid = new Group(),
    { w, h } = SUPPLY,
    label = decalMat(ratingLabel('psu-basic', watts), { rough: 0.55 });
  lid.add(
    block({ x: [0, w], y: [h - 1.4, h - 0.6], z: [-SUPPLY.d, -1] }, L.steel),
    decalTop(-mm(h - 0.6) - 3, mm(8), mm(w - 8), -mm(SUPPLY.d - 60), -mm(SUPPLY.d - 100), label),
  );
  if (vented) {
    const y = -mm(h - 0.6) - 3,
      [z0, z1] = [-mm(76), -mm(34)],
      holes = perfMat('hex', mm(w - 16), mm(42), mm(4.4), 0x95_9a_a3, { metal: 0.6 });
    lid.add(decalTop(y, mm(8), mm(w - 8), z0, z1, L.dark), decalTop(y - 4, mm(8), mm(w - 8), z0, z1, holes));
  }
  lid.name = 'server supply lid';
  return settled(lid);
}

/** What the supplies of one tier share: the lid, the still parts, what turns in the fan. */
const supplyParts = mould((L, visual) => {
  const still = new Group(),
    rotor = new Group(),
    form = supplyForm(visual),
    { root: fan, spin } = fanPart({ size: 40, tier: 0 }, mm(FAN.size), { depth: mm(FAN.d), level: 0 });
  fan.position.copy(FAN_AT);
  rotor.add(spin.rotor);
  still.add(fan);
  rearFace(still, L, form.fine);
  tub(still, L);
  cardEdge(still, L);
  return {
    still: settled(still),
    rotor: settled(rotor),
    lid: lidPart(L, form),
    grip: handle(L),
    press: latch(L, form.fine),
  };
});
const insideOf = mould((L: kitTypes.Looks) => {
  const inside = new Group();
  supplyInside(inside, L);
  return settled(inside);
});

/** The supply `k` of a server `d` deep; `visual`: which tier (`tiers.ts`). */
export function supply(k: 0 | 1, L: kitTypes.Looks, { d, visual }: { d: number; visual?: string | undefined }): Supply {
  const root = new Group(),
    body = new Group(),
    shared = supplyParts(L, visual),
    [still, lid, rotor] = [shared.still.clone(), shared.lid.clone(), shared.rotor.clone()],
    [grip, press] = [shared.grip.clone(), shared.press.clone()];
  root.name = `server supply ${k}`;
  supplySpot(root, k, d);
  // (the lid fades by itself)
  ownMaterials(lid);
  rotor.position.copy(FAN_AT);
  rotor.userData['spin'] = true;
  body.add(still, lid, rotor, grip, press);
  root.add(body);
  const part = partOf(root, SUPPLY_MOVE, {
    anchors: [body, lid, grip, press],
    fades: [body],
    place: (u) => {
      const p = moveAt(SUPPLY_MOVE, u);
      grip.rotation.x = HANDLE.out * p.handle;
      press.position.x = -mm(1.6) * p.latch;
      body.position.z = mm(p.way);
    },
  });
  let inside: threeTypes.Object3D | null = null;
  return {
    ...part,
    rotor,
    body,
    cover: (a) => {
      if (a < 1 && !inside) {
        inside = insideOf(L).clone();
        body.add(inside);
      }
      if (inside) {
        inside.visible = a < 1;
      }
      fadeTree(lid, a);
    },
  };
}
