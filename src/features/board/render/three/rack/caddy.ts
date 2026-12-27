/* oxlint-disable import/max-dependencies -- the PC's drive in a caddy that moves */
// A server's drive in its caddy (docs/render/rack.md "Inside a server"). The drive is the PC's 2.5 inch drive on its side (`drive3d.ts`). New: the sled, its vented
// face, the lever whose cam draws the plugs apart. The sixteen faces of a server that nobody touches are copies of one face (`Faces`): two draws or so in all.
import { Group, InstancedMesh, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { withLow } from '@/core/render/three/geometry';
import { isMesh } from '@/core/render/three/nodes';
import { lowOf } from '@/core/render/three/palettemesh';
import { decal, perfMat } from '../casekit3d';
import { sataDriveModel } from '../drive3d';
import { driveNear } from '../showcase/closeup';
import type * as closeupTypes from '../showcase/closeup';
import { BACKPLANE_Z } from './cage';
import { block, face, settled } from './kit';
import type * as kitTypes from './kit';
import { CADDY, moveAt } from './moves';
import { partOf } from './moving';
import type * as movingTypes from './moving';
import { BAYS, EARS, mm } from './plan';
import { BAY_X } from './serverplan';

/** The face's front, the lever's, its tab's (mm before the ears' back). */
const Z = { plate: EARS.t, face: 4.6, lever: 8.2, tab: 9.6 } as const;
const HALF = BAYS.pitch / 2 - 0.5;
/** The lever: its pin's height, its ends over the pin, how far it swings out (rad). */
const LEVER = { y: 49, foot: 3, head: 31, out: 1.15 } as const;
/** The two lights between the vents and the lever, off the bay's middle. */
export const CADDY_LAMP = { x: 4.4, y: 41.6, w: 2.4, h: 2.2, z: Z.face } as const;

/** The caddy's face, round the bay's middle: its frame, the vents under the lever, the pocket behind the lever. */
function caddyFace(L: kitTypes.Looks): Group {
  const g = new Group(),
    foot = { x: [-HALF + 1.4, HALF - 1.4] as const, y: [BAYS.y0 + 3, BAYS.y0 + 34] as const },
    holes = { w: mm(foot.x[1] - foot.x[0]), h: mm(31), pitch: mm(3) },
    vents = perfMat('hex', holes.w, holes.h, holes.pitch, 0x3a_3d_44, { metal: 0.3, rough: 0.55 }),
    pocket = face([-HALF + 1.8, HALF - 1.8], [LEVER.y + 3, BAYS.y1 - 1.6]);
  g.add(
    block({ x: [-HALF, HALF], y: [BAYS.y0, BAYS.y1], z: [0, Z.face] }, L.plastic, 0.7),
    decal(face(foot.x, foot.y), mm(Z.face) + 1, L.dark),
    decal(face(foot.x, foot.y), mm(Z.face) + 5, vents),
    decal(pocket, mm(Z.face) + 1, L.dark),
  );
  return g;
}

/** The lever on its pin (the group's origin), up along the face: its bar with a rib, the tab that lets it go, the cam behind its foot. */
function caddyLever(L: kitTypes.Looks): { lever: Group; tab: Group } {
  const lever = new Group(),
    bar = new Group(),
    tab = new Group(),
    w = HALF - 1.9;
  bar.add(
    block({ x: [-w, w], y: [-LEVER.foot + 1, LEVER.head - 9.4], z: [0.4, Z.lever - Z.face] }, L.satin, 0.9),
    block({ x: [-1.1, 1.1], y: [3, LEVER.head - 13], z: [Z.lever - Z.face - 0.2, Z.lever - Z.face + 0.5] }, L.satin),
    block({ x: [-w, -w + 1.6], y: [LEVER.head - 10, LEVER.head], z: [0.4, 2.8] }, L.satin),
    block({ x: [w - 1.6, w], y: [LEVER.head - 10, LEVER.head], z: [0.4, 2.8] }, L.satin),
    block({ x: [-w + 1, w - 1], y: [-LEVER.foot - 1.6, 1.4], z: [-2.4, 1.6] }, L.satin),
  );
  tab.add(
    block({ x: [-w + 1.8, w - 1.8], y: [LEVER.head - 8.8, LEVER.head], z: [0.6, Z.tab - Z.face] }, L.touch, 0.6),
    block(
      { x: [-w + 3, w - 3], y: [LEVER.head - 5.4, LEVER.head - 4.6], z: [Z.tab - Z.face - 0.1, Z.tab - Z.face + 0.35] },
      L.touch,
    ),
  );
  lever.position.set(0, mm(LEVER.y), mm(Z.face));
  lever.add(settled(bar), settled(tab));
  return { lever, tab };
}

/** The sled behind the face: two side rails, a cross bar, the drive on its side with its connector to the rear. */
function sled(L: kitTypes.Looks, near?: closeupTypes.NearHost): Group {
  const g = new Group(),
    label = { name: 'Enterprise SSD', capacityBytes: 960e9 },
    drive = near ? driveNear(near, false, label) : sataDriveModel(false, label).root,
    turned = new Group();
  for (const y of [BAYS.y0 + 0.6, BAYS.y1 - 1.6]) {
    g.add(block({ x: [-HALF + 2, HALF - 2], y: [y, y + 1], z: [BACKPLANE_Z + 8, 0] }, L.bright));
  }
  g.add(block({ x: [-HALF + 1.4, -HALF + 2.2], y: [BAYS.y0 + 0.6, BAYS.y0 + 13], z: [BACKPLANE_Z + 12, 0] }, L.bright));
  // (lying flat it is 69.85 across and 7 up: on its side its label looks east, its width stands in the bay)
  turned.rotation.z = -Math.PI / 2;
  turned.position.set(-mm(3.5), mm(BAYS.y0 + 72.4), mm(BACKPLANE_Z + 3.6));
  turned.add(drive);
  g.add(turned);
  return g;
}

/** The caddy of the bay `k`, in the server's frame. `near`: the drive shows its inside from near, as the PC's does. */
export function caddy(k: number, L: kitTypes.Looks, near?: closeupTypes.NearHost): movingTypes.Part {
  const root = new Group(),
    body = settled(caddyFace(L)),
    { lever, tab } = caddyLever(L);
  root.name = `server caddy ${k}`;
  root.position.x = mm(BAY_X[k] ?? 0);
  root.add(body, lever, near ? sled(L, near) : settled(sled(L)));
  return partOf(root, CADDY, {
    anchors: [lever, tab],
    place: (u) => {
      const p = moveAt(CADDY, u);
      tab.position.set(0, 0, -mm(1.1) * p.tab);
      lever.rotation.x = LEVER.out * p.lever;
      root.position.z = mm(p.way);
    },
  });
}

/** The faces of the sixteen caddies in one set of draws: each a copy of one face with its lever. `hide` takes one out for its own caddy. */
export class Faces {
  readonly root = new Group();
  private readonly sets: threeTypes.InstancedMesh[] = [];
  private readonly at = new Matrix4();

  constructor(L: kitTypes.Looks) {
    const one = caddyFace(L);
    one.add(caddyLever(L).lever);
    settled(one);
    one.updateMatrixWorld(true);
    one.traverse((o) => {
      if (isMesh(o)) {
        const low = lowOf(o.geometry),
          turned = (g: threeTypes.BufferGeometry): threeTypes.BufferGeometry => g.clone().applyMatrix4(o.matrixWorld),
          shape = low ? withLow(turned(o.geometry), () => turned(low)) : turned(o.geometry),
          set = new InstancedMesh(shape, o.material, BAY_X.length);
        set.castShadow = o.castShadow;
        set.receiveShadow = true;
        this.sets.push(set);
        this.root.add(set);
      }
    });
    this.root.name = 'server caddy faces';
    for (const k of BAY_X.keys()) {
      this.show(k, true);
    }
  }

  show(k: number, on: boolean): void {
    const s = on ? 1 : 0;
    this.at.makeScale(s, s, s).setPosition(mm(BAY_X[k] ?? 0), 0, 0);
    for (const m of this.sets) {
      m.setMatrixAt(k, this.at);
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
