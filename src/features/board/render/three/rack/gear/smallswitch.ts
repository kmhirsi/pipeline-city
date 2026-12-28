// The small switch on the post of a shelf for PCs (docs/render/rack.md "The gear"): the rack switch's jacks, lights, plugs and leads in a box of 16 cm with eight
// ports. Its frame: x across its front, y up from its foot, z out of its front. `world/smallswitches.ts` hangs it.
import { Group } from 'three';
import type * as threeTypes from 'three';
import type { SnapPort } from '@/features/network/sim/rackNetTypes';
import { disposeTree } from '@/core/render/three/geometry';
import { wallLit } from '@/features/room/render/three/furniture/pcshelf';
import { BEAT, LAMP, Lamps, blinks } from './lamps';
import type * as lampsTypes from './lamps';
import { Loom } from './loom';
import * as kit from './parts';
import { Plugs } from './plugs';
import { SMALL, SMALL_CORD, SMALL_PORTS, smallLeads, smallPort } from './smallleads';
import type * as smallleadsTypes from './smallleads';

const { mm } = kit;
/** The opening of its front that the jacks stand in, and the thickness of its sheet. */
const OPEN = { x: [-48.4, 64.5], y: [2.6, 13.8] } as const,
  SHEET = 1.4,
  POWER = { x: 71.8, y: 8.2 } as const,
  /** The vents in its two wide sides: two rows of slots. */
  VENTS = { x: Array.from({ length: 12 }, (_, k) => -44 + k * 8), z: [-30, -56] } as const,
  /** How high the number of a port is, and its two lights. They are over the jack and under it: from each side the plug in the jack hides one of the rows. */
  MARKS = { number: 16.6, lights: [20.9, 1.25], aside: 4.7 } as const,
  /** How bright its lights are: a brighter green or amber reads as white in the light of the room. */
  LIT = 0.2;
/** How fine its leads are. */
const FINE = { rings: 44, sides: 8, step: 0.3 };

/** Its sheets: a sleeve, open to the front, its rear, and the front plate round the jacks. */
function shell(L: kit.Looks): Group {
  const g = new Group(),
    { w, h, d } = SMALL,
    half = w / 2,
    outer = kit.corners([-half, half], [0, h]),
    inner = kit.corners([-half + SHEET, half - SHEET], [SHEET, h - SHEET]),
    sleeve = kit.shapeOf(outer, [inner]),
    front = kit.shapeOf(outer, [kit.corners(OPEN.x, OPEN.y)]);
  g.add(
    kit.slab(sleeve, -mm(d), -mm(SHEET), L.satin, mm(0.4)),
    kit.block({ x: [-half + SHEET, half - SHEET], y: [SHEET, h - SHEET], z: [-d, -d + SHEET] }, L.satin),
    kit.slab(front, -mm(SHEET), 0, L.front, mm(0.4)),
  );
  for (const y of [-0.1, h]) {
    for (const x of VENTS.x) {
      for (const z of VENTS.z) {
        g.add(kit.block({ x: [x - 1.2, x + 1.2], y: [y, y + 0.1], z: [z - 16, z] }, L.dark));
      }
    }
  }
  return g;
}

/** The eight jacks, side by side, their latches down. */
function jacks(L: kit.Looks): Group {
  const row = kit.jackRow(),
    // (the lights are the lamps': the lenses under them stay dark)
    look = { ...kit.jackLook(L.bright), link: L.dark, act: L.dark };
  for (const p of SMALL_PORTS) {
    const [x, y, z] = smallPort(p);
    kit.jackIn(row, { x: mm(x), y: mm(y), face: mm(z) }, { look, fine: false });
  }
  return row;
}

/** The numbers over the ports, the word at the power light, the maker's badge. */
function print(): threeTypes.Object3D[] {
  const px = 12,
    [w, h] = [SMALL.w * px, 4 * px],
    map = kit.tex('small-switch', w, h, (c) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#d6d1c2';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `600 ${3.6 * px}px ${kit.FONT}`;
      for (const p of SMALL_PORTS) {
        c.fillText(p === 0 ? 'UP' : String(p + 1), (smallPort(p)[0] + SMALL.w / 2) * px, h / 2);
      }
      c.fillText('PWR', (POWER.x + SMALL.w / 2) * px, h / 2);
    }),
    badge = kit.badgeTex('small-switch', 512, 160, 'relay', '#d6d9de', null, '#131518', { h: 0.6 }),
    row = kit.face([-SMALL.w / 2, SMALL.w / 2], [MARKS.number - 2, MARKS.number + 2]);
  return [
    kit.decal(row, 1, kit.decalMat(map, { cut: true, rough: 0.6 })),
    kit.decal(kit.face([-77, -51], [4, 12.1]), 1, kit.decalMat(badge, { metal: 0.3, rough: 0.5 })),
  ];
}

/** How many lights a row has, and the number of the power light. */
const ROW = SMALL_PORTS.length * 2,
  POWER_LIGHT = MARKS.lights.length * ROW;

/** The boot of its power cord, at its rear. */
function boot(): Group {
  const g = new Group(),
    m = kit.pvcMat(0x1d_1e_22),
    { x, y, r, plug } = SMALL_CORD;
  g.add(kit.relief({ z0: 0, z1: mm(plug), r0: mm(4), r1: mm(r + 0.3), pitch: mm(2.4), rib: mm(0.3) }, m));
  g.rotation.y = Math.PI;
  g.position.set(mm(x), mm(y), -mm(SMALL.d));
  return g;
}

/** For each row, for each port: its link light and its traffic light (a plug hides the windows of the jack itself). Then the power light. */
const spots = (): lampsTypes.LampSpot[] => [
  ...MARKS.lights.flatMap((y) =>
    SMALL_PORTS.flatMap((p) =>
      [-1, 1].map((side) => ({ x: smallPort(p)[0] + side * MARKS.aside, y, z: 0.15, w: 2.4, h: 1.6 })),
    ),
  ),
  { ...POWER, z: 0.15, w: 3, h: 3 },
];

export class SmallSwitch {
  readonly root = new Group();
  /** What shows from near only: its print and its plugs. */
  private readonly near = new Group();
  /** (black where one is out: the switch hangs in the dark of its shelf, where dark glass looks like a light) */
  private readonly lamps = new Lamps(spots(), 0);

  constructor(cables: readonly smallleadsTypes.SmallCable[]) {
    const L = kit.looks(),
      body = new Group(),
      leads = smallLeads(cables),
      loom = new Loom(
        leads.map((l) => l.look),
        FINE,
      ),
      plugs = new Plugs(leads.flatMap((l) => l.plug ?? []));
    this.root.name = 'small switch';
    for (const [i, { way }] of leads.entries()) {
      loom.lay(i, way);
    }
    loom.done();
    body.add(shell(L), jacks(L), boot());
    this.near.add(...print(), plugs.root);
    this.root.add(body, this.near, loom.mesh, this.lamps.mesh);
    // (the light comes first: a joined material takes no patch)
    wallLit(this.root);
    kit.settled(body);
  }

  /** From afar its print and its plugs are less than a pixel. */
  see(near: boolean): void {
    this.near.visible = near;
  }

  /** Its lights at the time `t` (seconds): a port's left one is its link, the right one its traffic. */
  run(t: number, { on, ports }: { on: boolean; ports: readonly Pick<SnapPort, 'up' | 'busy'>[] }): void {
    const beat = Math.floor(t / BEAT);
    for (const p of SMALL_PORTS) {
      const { up, busy } = ports[p] ?? { up: false, busy: 0 },
        lit = on && up;
      for (const first of [p * 2, ROW + p * 2]) {
        this.lamps.set(first, LAMP.green, lit ? LIT : 0);
        this.lamps.set(first + 1, LAMP.amber, lit && busy > 0 && blinks(beat, p, busy) ? LIT : 0);
      }
    }
    this.lamps.set(POWER_LIGHT, LAMP.green, on ? LIT : 0);
  }

  dispose(): void {
    this.root.removeFromParent();
    disposeTree(this.root);
  }
}
