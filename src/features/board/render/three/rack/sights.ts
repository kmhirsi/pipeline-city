// What the eye goes to at a server (docs/render/rack.md "The hands"): the part of it that each view shows, with the server as it is for that work.
import { Box3, Matrix4, Vector3 } from 'three';
import { BOARD, DEPTHS, SERVER, SUPPLY, mm } from './plan';
import type { Server } from './server';
import { SINK } from './serverplan';

/** Its front, its inside from over it, its processors with their memory, its cards, its rear. */
export type Sight = 'front' | 'open' | 'cpu' | 'cards' | 'rear';
type Ends = readonly [number, number];

const WIDE: Ends = [-SERVER.w / 2 - 24, SERVER.w / 2 + 24],
  TALL: Ends = [0, SERVER.h],
  /** With room over it: the guide card lies at the top left of the view, the shelf at its foot. */
  BELOW: Ends = [0, SERVER.h + 50],
  SINKS = DEPTHS.board - BOARD.d + SINK.y;
/** Along x, y and z (mm, the server's own frame) in a server `d` deep. */
const PART: Readonly<Record<Sight, (d: number) => readonly [Ends, Ends, Ends]>> = {
  front: () => [WIDE, BELOW, [-20, 30]],
  open: (d) => [WIDE, TALL, [-d, 0]],
  cpu: () => [[BOARD.x, BOARD.x + BOARD.w], TALL, [SINKS - 75, SINKS + 75]],
  // (the riser stands up out of the server)
  cards: (d) => [
    [BOARD.x, SUPPLY.x],
    [0, SERVER.h + 90],
    [-d, -d + 170],
  ],
  rear: (d) => [WIDE, BELOW, [-d - 60, -d + 10]],
};

/** The room in the world of a view: at home in its rack for its rear, all the way out for its inside, and its front where that is or goes to (`open`: out). */
export function sightBox({ root, plan, way }: Pick<Server, 'root' | 'plan' | 'way'>, sight: Sight, open = false): Box3 {
  const [x, y, z] = PART[sight](plan.d),
    home = sight === 'rear' || (sight === 'front' && !open),
    out = home ? 0 : plan.pull,
    at = new Matrix4().makeTranslation(0, 0, mm(out - way)).premultiply(root.matrixWorld);
  return new Box3(new Vector3(mm(x[0]), mm(y[0]), mm(z[0])), new Vector3(mm(x[1]), mm(y[1]), mm(z[1]))).applyMatrix4(
    at,
  );
}
