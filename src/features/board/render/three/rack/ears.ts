// What every device of the rack has in front: its plate on the posts, the thumbscrews through its ears.
import type * as threeTypes from 'three';
import { thumbscrews } from '../casekit3d';
import { block } from './kit';
import type * as kitTypes from './kit';
import { EARS, HOLE, mm } from './plan';

/** The front plate, `h` mm tall, on the posts' face (z 0), a thumbscrew through each ear at half its height. */
export function earPlate(g: threeTypes.Group, h: number, L: kitTypes.Looks): void {
  const half = EARS.w / 2;
  g.add(block({ x: [-half, half], y: [0, h], z: [0, EARS.t] }, L.front, 0.8));
  const spots = [-1, 1].map((s) => ({ x: mm(s * HOLE.x), y: mm(h / 2), z: mm(EARS.t) }));
  g.add(thumbscrews(spots, 'z+', mm(4.4), mm(9), L.bright));
}
