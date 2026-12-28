// The lit places of the room while a PC or a rack is in the hand (docs/render/interact.md "In the hand"): a frame of light at each place that takes it, a full ghost at the
// one under the pointer (with the shelf that comes with it, or the floor that its servers slide over), and a red frame at a place that does not take it.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { BASE_EXPOSURE } from '@/core/render/three/init';
import { RACK_REACH } from '@/features/room/render/three/backwall/plan';
import { BAYS, bayOf, SHELF } from '@/features/room/render/three/spots';
import type * as boxTypes from './placeboxes';
import { edges, Light } from './placelight';
import type * as lightTypes from './placelight';

type PlaceBox = boxTypes.PlaceBox;
type Bar = lightTypes.Bar;

/** What a place shows: it takes the thing, the thing would stand there now, it stands there already, or it does not go. */
export type Look = 'free' | 'over' | 'here' | 'bad';

const COLOR: Readonly<Record<Look, number>> = { free: 0x3b_e3_ff, over: 0x3b_e3_ff, here: 0xb8_c4_d6, bad: 0xff_5d_5d };
/** How much of its light the frame and the body of a box give. */
const LIGHT: Readonly<Record<Look, { frame: number; body: number }>> = {
  free: { frame: 0.42, body: 0.07 },
  over: { frame: 0.95, body: 0.24 },
  here: { frame: 0.3, body: 0.03 },
  bad: { frame: 0.8, body: 0.14 },
};
/** Seconds that a light takes to come and go. */
const FADE_S = 0.14;

/** The boards and the posts of the shelf that comes with the first PC of a bay, in the bay's frame. */
function shelfBars(boards: 2 | 3): Bar[] {
  const { w, z0, z1, h, board, post, tops } = SHELF,
    x = w / 2,
    top = h[boards],
    posts = [-x, x - post].flatMap((px) =>
      [z0, z1 - post].map((z): Bar => [
        [px, 0, z],
        [px + post, top, z + post],
      ]),
    );
  return [
    ...posts,
    ...tops.slice(0, boards).map((y): Bar => [
      [-x, y - board, z0],
      [x, y, z1],
    ]),
  ];
}

interface Cell {
  box: PlaceBox;
  frame: Light;
  body: Light;
}

/** What goes with the thing at the place under the pointer. */
interface Along {
  shelf: boolean;
  reach: boolean;
}

export class PlaceLights {
  private readonly root = new Group();
  private readonly cells = new Map<PlaceBox['id'], Cell>();
  private more: { key: string; light: Light } | null = null;

  constructor(private readonly scene: threeTypes.Object3D) {
    this.root.name = 'places';
  }

  /** The boxes of the thing in the hand: the lights are built for them. */
  fit(boxes: readonly PlaceBox[]): void {
    this.clear();
    this.scene.add(this.root);
    for (const box of boxes) {
      const { at, lo, hi } = box,
        cell: Cell = {
          box,
          frame: new Light(edges([lo, hi]), at, 998),
          body: new Light([[lo, hi]], at, 997),
        };
      this.root.add(cell.frame.mesh, cell.body.mesh);
      this.cells.set(box.id, cell);
    }
  }

  /** What each place shows now; a place that is not told shows nothing. */
  show(looks: ReadonlyMap<PlaceBox['id'], Look>): void {
    for (const [id, { frame, body }] of this.cells) {
      const look = looks.get(id);
      frame.want = look ? LIGHT[look].frame : 0;
      body.want = look ? LIGHT[look].body : 0;
      if (look) {
        frame.color = COLOR[look];
        body.color = COLOR[look];
        // (the ghost and the reason are seen through what stands before them)
        frame.mesh.material.depthTest = look === 'free' || look === 'here';
      }
    }
  }

  /** What comes with the thing at the place `id`; null: nothing. */
  along(id: PlaceBox['id'] | null, { shelf, reach }: Along): void {
    const bay = id === null ? undefined : bayOf(id)?.bay,
      box = id === null ? undefined : this.cells.get(id)?.box,
      key = bay !== undefined && (shelf || reach) ? `${shelf ? 'shelf' : 'reach'}.${bay}` : '';
    if (key === (this.more?.key ?? '')) {
      return;
    }
    this.more?.light.drop();
    this.more = null;
    if (key === '' || bay === undefined || !box) {
      return;
    }
    const { lo, hi, at } = box,
      floor: Bar = [
        [lo[0], 20, hi[2]],
        [hi[0], 60, hi[2] + RACK_REACH],
      ],
      light = shelf ? new Light(shelfBars(BAYS[bay].boards), BAYS[bay].at, 996) : new Light([floor], at, 996);
    light.color = COLOR.over;
    light.want = shelf ? 0.3 : 0.16;
    this.root.add(light.mesh);
    this.more = { key, light };
  }

  /** A step of `dt` seconds. `exposure`: the picture's; the light holds its colour against it (in a dark room the eye opens). */
  step(dt: number, exposure: number): void {
    const k = 1 - Math.exp(-dt / (FADE_S / 2)),
      gain = BASE_EXPOSURE / exposure;
    for (const { frame, body } of this.cells.values()) {
      frame.step(k, gain);
      body.step(k, gain);
    }
    this.more?.light.step(k, gain);
  }

  private clear(): void {
    for (const { frame, body } of this.cells.values()) {
      frame.drop();
      body.drop();
    }
    this.cells.clear();
    this.more?.light.drop();
    this.more = null;
    this.root.removeFromParent();
  }
}
