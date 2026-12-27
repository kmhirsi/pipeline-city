/* oxlint-disable import/max-dependencies -- the PC's drive in a caddy that moves */
// A server's drive in its caddy (docs/render/rack.md "Inside a server"). The drive is the PC's 2.5 inch drive on its side (`drive3d.ts`). New: the sled, its vented
// face, the lever whose cam draws the plugs apart. The sixteen faces of a server that nobody touches are copies of one face (`faces`): two draws or so in all.
import { Group, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { mat } from '@/core/render/three/materials';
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
import { caddyTone, driveForm, isFastDrive } from './tiers';
import type * as tiersTypes from './tiers';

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

/** The paint of a lever's tab. */
const TAB: Record<Exclude<tiersTypes.CaddyTone, 'plain'>, () => threeTypes.MeshStandardMaterial> = {
  fast: () => mat(0xb4_4f_14, { roughness: 0.5 }),
  gold: () => mat(0xd4_af_5f, { metalness: 0.7, roughness: 0.35 }),
};

/** The lever on its pin (the group's origin), up along the face: its bar with a rib, the tab that lets it go, in its `tone`, the cam behind its foot. */
function caddyLever(L: kitTypes.Looks, tone: tiersTypes.CaddyTone): { lever: Group; tab: Group } {
  const lever = new Group(),
    bar = new Group(),
    tab = new Group(),
    touch = tone === 'plain' ? L.touch : TAB[tone](),
    w = HALF - 1.9;
  bar.add(
    block({ x: [-w, w], y: [-LEVER.foot + 1, LEVER.head - 9.4], z: [0.4, Z.lever - Z.face] }, L.satin, 0.9),
    block({ x: [-1.1, 1.1], y: [3, LEVER.head - 13], z: [Z.lever - Z.face - 0.2, Z.lever - Z.face + 0.5] }, L.satin),
    block({ x: [-w, -w + 1.6], y: [LEVER.head - 10, LEVER.head], z: [0.4, 2.8] }, L.satin),
    block({ x: [w - 1.6, w], y: [LEVER.head - 10, LEVER.head], z: [0.4, 2.8] }, L.satin),
    block({ x: [-w + 1, w - 1], y: [-LEVER.foot - 1.6, 1.4], z: [-2.4, 1.6] }, L.satin),
  );
  tab.add(
    block({ x: [-w + 1.8, w - 1.8], y: [LEVER.head - 8.8, LEVER.head], z: [0.6, Z.tab - Z.face] }, touch, 0.6),
    block(
      { x: [-w + 3, w - 3], y: [LEVER.head - 5.4, LEVER.head - 4.6], z: [Z.tab - Z.face - 0.1, Z.tab - Z.face + 0.35] },
      touch,
    ),
  );
  lever.position.set(0, mm(LEVER.y), mm(Z.face));
  lever.add(settled(bar), settled(tab));
  return { lever, tab };
}

/** What a caddy is built with: who shows the drive's inside from near, which drive it is (`tiers.ts`). */
interface CaddyIn {
  near?: closeupTypes.NearHost | undefined;
  visual?: string | undefined;
}

/** The thick tray of a fast drive: a metal rim round it, and ribs on its back for the air between two bays. */
function tray(g: Group, L: kitTypes.Looks): void {
  const [y0, y1] = [BAYS.y0 + 1.8, BAYS.y0 + 73],
    [z0, z1] = [BACKPLANE_Z + 6, BACKPLANE_Z + 104],
    x = [-5.8, 4.4] as const;
  g.add(
    block({ x, y: [y0, y0 + 1.4], z: [z0, z1] }, L.bright),
    block({ x, y: [y1 - 1.4, y1], z: [z0, z1] }, L.bright),
    block({ x, y: [y0, y1], z: [z1 - 1.4, z1] }, L.bright),
    ...Array.from({ length: 11 }, (_, k) =>
      block({ x: [-5.8, -3.5], y: [y0 + 5 + k * 6, y0 + 6.6 + k * 6], z: [z0 + 2, z1 - 1.4] }, L.bright),
    ),
  );
}

/** The sled behind the face: two side rails, a cross bar, the drive on its side with its connector to the rear. */
function sled(L: kitTypes.Looks, { near, visual }: CaddyIn): Group {
  const g = new Group(),
    { hdd, label } = driveForm(visual),
    drive = near ? driveNear(near, hdd, label) : sataDriveModel(hdd, label).root,
    turned = new Group();
  for (const y of [BAYS.y0 + 0.6, BAYS.y1 - 1.6]) {
    g.add(block({ x: [-HALF + 2, HALF - 2], y: [y, y + 1], z: [BACKPLANE_Z + 8, 0] }, L.bright));
  }
  g.add(block({ x: [-HALF + 1.4, -HALF + 2.2], y: [BAYS.y0 + 0.6, BAYS.y0 + 13], z: [BACKPLANE_Z + 12, 0] }, L.bright));
  // (lying flat it is 69.85 across and 7 up: on its side its label looks east, its width stands in the bay)
  turned.rotation.z = -Math.PI / 2;
  turned.position.set(-mm(3.5), mm(BAYS.y0 + 72.4), mm(BACKPLANE_Z + 3.6));
  turned.add(drive);
  if (caddyTone(visual) === 'gold') {
    const [z0, z1] = [BACKPLANE_Z + 14, -4];
    g.add(block({ x: [HALF - 1.9, HALF - 1.5], y: [BAYS.y1 - 1.5, BAYS.y1 - 0.7], z: [z0, z1] }, TAB.gold()));
  }
  if (isFastDrive(visual)) {
    tray(g, L);
  }
  g.add(turned);
  return g;
}

/** The caddy of the bay `k`, in the server's frame. `near`: the drive shows its inside from near, as the PC's does. */
export function caddy(k: number, L: kitTypes.Looks, drive: CaddyIn = {}): movingTypes.Part {
  const root = new Group(),
    body = settled(caddyFace(L)),
    { lever, tab } = caddyLever(L, caddyTone(drive.visual));
  root.name = `server caddy ${k}`;
  root.position.x = mm(BAY_X[k] ?? 0);
  root.add(body, lever, drive.near ? sled(L, drive) : settled(sled(L, drive)));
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

/** The faces of the sixteen caddies, each a copy of one face with its lever; the caddies with a tab of another paint (`tones`, by bay) are a set of their own. A drive that moves takes its own out. */
export class Faces {
  readonly root = new Group();
  private readonly sets: { bays: number[]; copies: Copies }[] = [];

  constructor(L: kitTypes.Looks, tones: readonly tiersTypes.CaddyTone[] = []) {
    this.root.name = 'server caddy faces';
    for (const kind of ['plain', 'fast', 'gold'] as const) {
      const bays = [...BAY_X.keys()].filter((k) => (tones[k] ?? 'plain') === kind);
      if (bays.length > 0) {
        const one = caddyFace(L);
        one.add(caddyLever(L, kind).lever);
        const spots = bays.map((k) => new Matrix4().makeTranslation(mm(BAY_X[k] ?? 0), 0, 0)),
          copies = new Copies('server caddy faces of one kind', settled(one), spots);
        this.sets.push({ bays, copies });
        this.root.add(copies.root);
      }
    }
  }

  /** Did a face come or go since this was last asked. */
  moved(): boolean {
    return this.sets.map(({ copies }) => copies.moved()).includes(true);
  }

  show(k: number, on: boolean): void {
    for (const { bays, copies } of this.sets) {
      const n = bays.indexOf(k);
      if (n !== -1) {
        copies.show(n, on);
      }
    }
  }
}
