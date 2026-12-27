/* oxlint-disable import/max-dependencies -- the PC's drive in a caddy that moves */
// A server's drive in its caddy (docs/render/rack.md "Inside a server"). The drive is the PC's 2.5 inch drive on its side (`drive3d.ts`). New: the sled, its vented
// face, the lever whose cam draws the plugs apart. The sixteen faces of a server that nobody touches are copies of one face (`faces`): two draws or so in all.
import { Group, Matrix4 } from 'three';
import { decal, perfMat } from '../casekit3d';
import { sataDriveModel } from '../drive3d';
import { driveNear } from '../showcase/closeup';
import type * as closeupTypes from '../showcase/closeup';
import { BACKPLANE_Z } from './cage';
import { Copies } from './copies';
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

/** The sled behind the face: two side rails, a cross bar. */
function sled(L: kitTypes.Looks): Group {
  const g = new Group();
  for (const y of [BAYS.y0 + 0.6, BAYS.y1 - 1.6]) {
    g.add(block({ x: [-HALF + 2, HALF - 2], y: [y, y + 1], z: [BACKPLANE_Z + 8, 0] }, L.bright));
  }
  g.add(block({ x: [-HALF + 1.4, -HALF + 2.2], y: [BAYS.y0 + 0.6, BAYS.y0 + 13], z: [BACKPLANE_Z + 12, 0] }, L.bright));
  return g;
}

/** The drive on its side, with its connector to the rear. */
function driveOn(near?: closeupTypes.NearHost): Group {
  const label = { name: 'Enterprise SSD', capacityBytes: 960e9 },
    turned = new Group();
  // (lying flat it is 69.85 across and 7 up: on its side its label looks east, its width stands in the bay)
  turned.rotation.z = -Math.PI / 2;
  turned.position.set(-mm(3.5), mm(BAYS.y0 + 72.4), mm(BACKPLANE_Z + 3.6));
  turned.add(near ? driveNear(near, false, label) : settled(sataDriveModel(false, label).root));
  return turned;
}

/** A caddy that moves, and the drive in it (not visible: the caddy of an empty bay). */
export interface Caddy extends movingTypes.Part {
  drive: Group;
}

/** The caddy of the bay `k`, in the server's frame. `near`: the drive shows its inside from near, as the PC's does. */
export function caddy(k: number, L: kitTypes.Looks, near?: closeupTypes.NearHost): Caddy {
  const root = new Group(),
    drive = driveOn(near),
    held = new Group(),
    { lever, tab } = caddyLever(L);
  root.name = `server caddy ${k}`;
  root.position.x = mm(BAY_X[k] ?? 0);
  // (the fade at the end of the way shows and hides all that is under `held`; whether there is a drive is `drive`'s own)
  held.add(settled(caddyFace(L)), lever, settled(sled(L)), drive);
  root.add(held);
  const part = partOf(root, CADDY, {
    anchors: [lever, tab, drive],
    fades: [held],
    place: (u) => {
      const p = moveAt(CADDY, u);
      tab.position.set(0, 0, -mm(1.1) * p.tab);
      lever.rotation.x = LEVER.out * p.lever;
      root.position.z = mm(p.way);
    },
  });
  return { ...part, drive };
}

/** The faces of the sixteen caddies, each a copy of one face with its lever. A drive that moves takes its own out. */
export function faces(L: kitTypes.Looks): Copies {
  const one = caddyFace(L);
  one.add(caddyLever(L).lever);
  return new Copies(
    'server caddy faces',
    settled(one),
    BAY_X.map((x) => new Matrix4().makeTranslation(mm(x), 0, 0)),
  );
}
