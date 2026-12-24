// The hoodie thrown over the desk chair, as a cloth bake (docs/render/cloth.md; `npm run bake:cloth -- src/features/room/render/three/hoodiecloth.ts`
// writes `public/models/hoodie.glb`). A pullover cut as a tailor cuts one: front, back, two sleeves, a hood in two halves, a rib band round
// the hem and a rib cuff under each sleeve. It is sewn face up over the back's top bar, askew and bunched (`hoodiecut.ts`); then it is let
// down: its shoulders stay over the bar, the body hangs behind the back in long folds, the hood falls behind over the body and the sleeves
// hang at the sides. The chair's stand-in solids are in `hoodiechair.ts`. Millimetres in the chair's frame (y up from the floor, the
// sitter facing -z).
import type { ClothBake } from '@/core/render/three/cloth/bake';
import type * as patternTypes from '@/core/render/three/cloth/pattern';
import { curve, curve3, pointAt, polyLength } from '@/core/render/three/cloth/polyline';
import { CHAIR } from './hoodiechair';
import { BAND, F, H, HW, KNIT, NK, OVER, PIT, R, SHO, TOP, cut, edgeOf, ribTo, smooth } from './hoodiecut';
import type * as cutTypes from './hoodiecut';
import { cuff, sleeve } from './hoodiesleeve';
import type * as sleeveTypes from './hoodiesleeve';

/** The body's top at `ax` off its middle: the shoulder line, and over the neck a line rising off it, so the neck stays open. */
const topAt = (ax: number) =>
  ax >= NK ? TOP + (SHO[1] - TOP) * Math.min(1, (ax - NK) / (SHO[0] - NK)) : TOP + 0.8 * (NK - ax);

/** Where the body's piece starts, over the band's piece. */
const FOOT = BAND + OVER;
/** The body's outline over its band, with a neckline `drop` deep. */
const bodyEdges = (drop: number): patternTypes.Piece['edges'] => [
  {
    name: 'hem',
    pts: [
      [-HW, FOOT],
      [HW, FOOT],
    ],
  },
  {
    name: 'sideR',
    pts: [
      [HW, FOOT],
      [HW, PIT],
    ],
  },
  { name: 'armR', pts: curve([HW, PIT], [HW - 6, 590], SHO) },
  { name: 'shR', pts: [SHO, [NK, TOP]] },
  { name: 'neckR', pts: curve([NK, TOP], [NK * 0.9, TOP - drop], [0, TOP - drop]) },
  { name: 'neckL', pts: curve([0, TOP - drop], [-NK * 0.9, TOP - drop], [-NK, TOP]) },
  {
    name: 'shL',
    pts: [
      [-NK, TOP],
      [-SHO[0], SHO[1]],
    ],
  },
  { name: 'armL', pts: curve([-SHO[0], SHO[1]], [-(HW - 6), 590], [-HW, PIT]) },
  {
    name: 'sideL',
    pts: [
      [-HW, PIT],
      [-HW, FOOT],
    ],
  },
];
/** The band's outline under the body: the rib `BAND` high (`ribTo`), its `top` sewn to the body's hem. */
const BAND_EDGES: patternTypes.Piece['edges'] = [
  {
    name: 'hem',
    pts: [
      [-HW, 0],
      [HW, 0],
    ],
  },
  {
    name: 'sideR',
    pts: [
      [HW, 0],
      [HW, FOOT],
    ],
  },
  {
    name: 'top',
    pts: [
      [HW, FOOT],
      [-HW, FOOT],
    ],
  },
  {
    name: 'sideL',
    pts: [
      [-HW, FOOT],
      [-HW, 0],
    ],
  },
];

/** Where the body's face on `side` (front -1, toward the sitter; back +1) starts: a flat tube's half, its sides rounded. */
const face =
  (side: -1 | 1): cutTypes.Cut['local'] =>
  (x, y) => {
    // shallower toward the top, so front and back meet along the shoulders
    const ax = Math.abs(x),
      a = Math.max(0, (ax - F) / R),
      k = smooth((topAt(ax) - y) / 130);
    const px = ax > F ? Math.sign(x) * (F + R * Math.sin(a)) : x,
      pz = side * R * k * (ax > F ? Math.cos(a) : 1);
    return [px, y, pz];
  };
/** Front or back (`side`): its neckline `drop` deep. */
const body = (name: string, side: -1 | 1, drop: number): cutTypes.Cut =>
  cut({ name, edges: bodyEdges(drop), ...KNIT }, face(side));
/** The rib band under the front or the back. */
const band = (name: string, side: -1 | 1): cutTypes.Cut => cut({ name, edges: BAND_EDGES, ...ribTo(BAND) }, face(side));

/** Where the hoodR half's neck is sewn at `x` from the face's edge: along the front's neckline to its side, the back's to its middle, then on up. */
function neckAt(x: number, { front, back }: sleeveTypes.Bodies): patternTypes.P3 {
  const fl = polyLength(edgeOf(front, 'neckR')),
    bl = polyLength(edgeOf(back, 'neckR'));
  if (x <= fl) {
    const [a, b] = pointAt(edgeOf(front, 'neckR'), 1 - x / fl);
    return front.local(a, b);
  }
  const [a, b] = pointAt(edgeOf(back, 'neckR'), (x - fl) / bl),
    p = back.local(a, b);
  return [p[0], p[1], p[2] - Math.max(0, x - fl - bl)];
}

/** How far over the chest the hood's front lies as it starts, how much farther its back does, and how much it narrows to its top. */
const HOOD_OVER = 14,
  HOOD_LAYER = 16,
  HOOD_TAPER = 0.3;

/**
 * A hood half (`sx` its side): x from the face's edge back, y up from the neck. Its neck is as long as the front's and the back's necklines.
 * It starts flopped forward over the chest, as a hood falls when the garment is thrown: it rises off the neckline to a level over the
 * chest, then runs toward the hem, its front (the face's edge) next to the chest and its back over that, leaning in to meet the other half.
 * Let down, it hangs behind the back over the body, its outside out.
 */
function hood(name: string, sx: -1 | 1, bodies: sleeveTypes.Bodies): cutTypes.Cut {
  const fl = polyLength(edgeOf(bodies.front, 'neckR')),
    nb = fl + polyLength(edgeOf(bodies.back, 'neckR'));
  return cut(
    {
      name,
      ...KNIT,
      edges: [
        {
          name: 'neckF',
          pts: [
            [0, 0],
            [fl, 4],
          ],
        },
        {
          name: 'neckB',
          pts: [
            [fl, 4],
            [nb, 12],
          ],
        },
        {
          name: 'crown',
          pts: curve3(
            [nb, 12],
            [
              [278, 175],
              [255, 362],
            ],
            [70, 368],
          ),
        },
        { name: 'face', pts: curve([70, 368], [24, 190], [0, 0]) },
      ],
    },
    (x, y) => {
      const n = neckAt(x, bodies),
        level = -(R + HOOD_OVER + HOOD_LAYER * smooth((x - fl + 25) / 50)),
        run = 0.97 * y - (n[2] - level);
      return [
        sx * Math.max(Math.abs(n[0]) * (1 - (HOOD_TAPER * y) / 400), 6),
        n[1] - Math.max(0, run),
        Math.max(level, n[2] - 0.97 * y),
      ];
    },
  );
}

const bodies: sleeveTypes.Bodies = { front: body('front', -1, 85), back: body('back', 1, 22) };
const pieces = [
  bodies.front,
  bodies.back,
  band('frontBand', -1),
  band('backBand', 1),
  sleeve('sleeveR', 1, bodies),
  sleeve('sleeveL', -1, bodies),
  cuff('cuffR', 1),
  cuff('cuffL', -1),
  hood('hoodR', 1, bodies),
  hood('hoodL', -1, bodies),
];
/** One side of a seam: a piece and its edge. */
type Side = readonly [piece: string, edge: string];
/** Sew `a` to `b`; `flip` where the two edges run opposite ways round their pieces. */
const sew = (a: Side, b: Side, flip = false) => ({ a, b, flip });

export const HOODIE: patternTypes.Garment = {
  pieces,
  materials: ['knit', 'rib'],
  seams: [
    sew(['front', 'sideR'], ['back', 'sideR']),
    sew(['front', 'sideL'], ['back', 'sideL']),
    sew(['front', 'shR'], ['back', 'shR']),
    sew(['front', 'shL'], ['back', 'shL']),
    // the rib band: round under the body's hem, closed at the sides
    sew(['front', 'hem'], ['frontBand', 'top'], true),
    sew(['back', 'hem'], ['backBand', 'top'], true),
    sew(['frontBand', 'sideR'], ['backBand', 'sideR']),
    sew(['frontBand', 'sideL'], ['backBand', 'sideL']),
    // armpit to shoulder on the body; underarm to cap top (capF) or back (capB) on the sleeve
    sew(['front', 'armR'], ['sleeveR', 'capF']),
    sew(['back', 'armR'], ['sleeveR', 'capB'], true),
    sew(['front', 'armL'], ['sleeveL', 'capF'], true),
    sew(['back', 'armL'], ['sleeveL', 'capB']),
    sew(['sleeveR', 'seamR'], ['sleeveR', 'seamL'], true),
    sew(['sleeveL', 'seamR'], ['sleeveL', 'seamL'], true),
    // the rib cuffs: a short tube under each sleeve
    sew(['sleeveR', 'wrist'], ['cuffR', 'top'], true),
    sew(['sleeveL', 'wrist'], ['cuffL', 'top'], true),
    sew(['cuffR', 'seamR'], ['cuffR', 'seamL'], true),
    sew(['cuffL', 'seamR'], ['cuffL', 'seamL'], true),
    // the hood's neck: centre front to the neck's side (neckF), on to centre back (neckB)
    sew(['hoodR', 'neckF'], ['front', 'neckR'], true),
    sew(['hoodR', 'neckB'], ['back', 'neckR']),
    sew(['hoodL', 'neckF'], ['front', 'neckL']),
    sew(['hoodL', 'neckB'], ['back', 'neckL'], true),
    sew(['hoodL', 'crown'], ['hoodR', 'crown']),
  ],
};

const G = 9810;

export const bake: ClothBake = {
  name: 'hoodie',
  garment: HOODIE,
  h: H,
  // `self` 9: over the 8.7 mm from a triangle's middle to its corners, so a point of one layer does not pass through a face of the next (at
  // 10 the pressed layers push apart and the cloth blows up). `stretch` 3e-7: at 1e-7 the free hem shivers and its noise stays in the baked
  // folds. `rate` 2000: at 1500 the layers pressed on the bar under the hood pull each other long (60 % against 15 %) and the hood crumples.
  // `friction`: knit grips the chair's mesh, so the long side behind the back does not pull the rest off the bar.
  params: { rate: 2000, thickness: 2, self: 9, stretch: 3e-7, bend: 1e-4, friction: [1, 0.8] },
  tile: 100,
  rim: 3.5,
  smooth: 5,
  ao: 60,
  phases: [
    // a short pull: the pieces start near their seams
    { label: 'sew', time: 2.5, gravity: 0, solid: CHAIR, sew: Infinity, keep: 0 },
    // let down onto the bar, slowly: it folds over it, a side falling each way
    { label: 'drop', time: 2.5, gravity: G, solid: CHAIR, sew: Infinity, keep: 0.005 },
    { label: 'hang', time: 2, gravity: G, solid: CHAIR, sew: Infinity, keep: 0.05 },
    { label: 'settle', time: 1, gravity: G, solid: CHAIR, sew: Infinity, keep: 0.01 },
    // no speed kept: where a layer's hold on another fights the cloth's own length, the two stop at their middle and do not buzz
    { label: 'still', time: 0.4, gravity: G, solid: CHAIR, sew: Infinity, keep: 0 },
  ],
};
