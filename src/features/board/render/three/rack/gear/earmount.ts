// A device that stands on the posts by its ears: its front plate and its two captive thumbscrews, which turn out before it moves (`moves.ts`).
import { Group } from 'three';
import { fixingsAt } from './moves';
import type * as movesTypes from './moves';
import { EARS, HOLE, block, mm, thumbscrews } from './parts';
import type * as partsTypes from './parts';

/** How far a loose screw stands out (mm), and how often it turns on its way. */
const LOOSE = 6,
  TURNS = 4;

export class EarMount {
  readonly screws = new Group();

  /** The plate `h` mm tall goes on `shell`; the screws stay apart, for they turn. */
  constructor(shell: Group, h: number, L: partsTypes.Looks) {
    const half = EARS.w / 2;
    shell.add(block({ x: [-half, half], y: [0, h], z: [0, EARS.t] }, L.front, 0.8));
    this.screws.name = 'ear screws';
    for (const s of [-1, 1]) {
      const one = thumbscrews([{ x: 0, y: 0, z: 0 }], 'z+', mm(4.4), mm(9), L.bright);
      one.position.set(mm(s * HOLE.x), mm(h / 2), mm(EARS.t));
      this.screws.add(one);
    }
  }

  /** The screws at the share `u` of the device's way (`move`). */
  loosen(move: movesTypes.MoveName, u: number): void {
    const x = fixingsAt(move, u);
    for (const s of this.screws.children) {
      s.position.z = mm(EARS.t + LOOSE * x);
      s.rotation.z = x * TURNS * Math.PI * 2;
    }
  }
}
