// A device on the posts (docs/render/rack.md "The gear"): its front plate and its two captive thumbscrews, which turn out before it slides out of the front.
import { Group } from 'three';
import { fixingsAt, poseOf } from './moves';
import { EARS, HOLE, block, mm, thumbscrews } from './parts';
import type * as partsTypes from './parts';

/** How far a loose screw stands out (mm), and how often it turns on its way. */
const LOOSE = 6,
  TURNS = 4;

/** The hole in a plate that a part comes out of (mm). */
interface Hole {
  x: readonly [number, number];
  y: readonly [number, number];
}

export class EarMount {
  readonly screws = new Group();

  /** The plate `h` mm tall goes on `shell`, round a `hole` if it has one; the screws stay apart, for they turn. */
  constructor(shell: Group, { h, hole }: { h: number; hole?: Hole }, L: partsTypes.Looks) {
    const half = EARS.w / 2,
      z = [0, EARS.t] as const;
    if (hole) {
      const {
        x: [x0, x1],
        y: [y0, y1],
      } = hole;
      shell.add(
        block({ x: [-half, x0], y: [0, h], z }, L.front, 0.6),
        block({ x: [x1, half], y: [0, h], z }, L.front, 0.6),
        block({ x: [x0, x1], y: [0, y0], z }, L.front),
        block({ x: [x0, x1], y: [y1, h], z }, L.front),
      );
    } else {
      shell.add(block({ x: [-half, half], y: [0, h], z }, L.front, 0.8));
    }
    this.screws.name = 'ear screws';
    for (const s of [-1, 1]) {
      const one = thumbscrews([{ x: 0, y: 0, z: 0 }], 'z+', mm(4.4), mm(9), L.bright);
      one.position.set(mm(s * HOLE.x), mm(h / 2), mm(EARS.t));
      this.screws.add(one);
    }
  }

  /** The device at the share `u` of its way out of the rack: `root` moves, its screws turn out first. */
  draw(root: Group, u: number): void {
    const x = fixingsAt('ears', u);
    root.position.set(...poseOf('ears', u).offset);
    for (const s of this.screws.children) {
      s.position.z = mm(EARS.t + LOOSE * x);
      s.rotation.z = x * TURNS * Math.PI * 2;
    }
  }
}
