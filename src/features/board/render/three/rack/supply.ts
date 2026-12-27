/* oxlint-disable import/max-dependencies -- a supply that comes out: its tail, its case, its inside, its movement */
// A server's supply (docs/render/rack.md "Inside a server"): a slim unit that slides in from the rear. Its rear end is `supplytail.ts`, its inside
// `supplyinside.ts`. In the frame of its tail: it goes into the server along -z.
import { Group } from 'three';
import { fadeTree, ownMaterials } from '@/core/render/three/artlod';
import { decalTop, perforated } from '../casekit3d';
import { fanPart } from '../fans3d';
import { decalMat } from '../pcbmask3d';
import { ratingLabel } from '../psulabel3d';
import { block, face, settled } from './kit';
import type * as kitTypes from './kit';
import { SUPPLY_MOVE, moveAt } from './moves';
import { partOf } from './moving';
import type * as movingTypes from './moving';
import { SUPPLY, mm } from './plan';
import { cardEdge, supplyInside } from './supplyinside';
import { FAN, HANDLE, handle, latch, rearFace, supplySpot } from './supplytail';

const WATTS = 800;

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
  rotor: Group;
  /** What its status light hangs on. */
  body: Group;
  /** How much of its lid is drawn (0 to 1): the inside is built when it first goes, and shows then. */
  cover: (a: number) => void;
}

/** Its lid, with the label: it fades by itself. */
function lidPart(L: kitTypes.Looks): Group {
  const lid = new Group(),
    { w, h } = SUPPLY,
    label = decalMat(ratingLabel('psu-basic', WATTS), { rough: 0.55 });
  lid.add(
    block({ x: [0, w], y: [h - 1.4, h - 0.6], z: [-SUPPLY.d, -1] }, L.steel),
    decalTop(-mm(h - 0.6) - 3, mm(8), mm(w - 8), -mm(SUPPLY.d - 60), -mm(SUPPLY.d - 100), label),
  );
  lid.name = 'server supply lid';
  settled(lid);
  ownMaterials(lid);
  return lid;
}

/** The supply `k` of a server `d` deep. */
export function supply(k: 0 | 1, L: kitTypes.Looks, d: number): Supply {
  const root = new Group(),
    body = new Group(),
    still = new Group(),
    lid = lidPart(L),
    turning = new Group(),
    grip = handle(L),
    press = latch(L),
    { root: fan, spin } = fanPart({ size: 40, tier: 0 }, mm(FAN.size), { depth: mm(FAN.d), level: 0 });
  root.name = `server supply ${k}`;
  supplySpot(root, k, d);
  for (const o of [fan, turning]) {
    o.position.set(mm(FAN.x), mm(SUPPLY.h / 2), -mm(2 + FAN.d / 2));
  }
  turning.userData['spin'] = true;
  turning.add(spin.rotor);
  still.add(fan);
  rearFace(still, L);
  tub(still, L);
  cardEdge(still, L);
  body.add(settled(still), lid, settled(turning), grip, press);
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
  let inside: Group | null = null;
  return {
    ...part,
    rotor: turning,
    body,
    cover: (a) => {
      if (a < 1 && !inside) {
        inside = new Group();
        supplyInside(inside, L);
        body.add(settled(inside));
      }
      if (inside) {
        inside.visible = a < 1;
      }
      fadeTree(lid, a);
    },
  };
}
