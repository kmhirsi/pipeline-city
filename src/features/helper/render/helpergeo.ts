// Where the parts of the helper slot's two modules sit (HELPER.md "The parts"): pure geometry in the board's units (23 a millimetre), from the module's rect on
// the board (`TierGeo.helper`). The 3D models, the views of the dies, the copper and the hover ids all read it, so they cannot drift apart.

import type { Rect } from '@/features/cpu/render/core/cpuplan';
import { offsetLine } from '@/features/board/render/wiring/bundle';
import { R } from '@/features/board/render/layout/geoBase';

export type Pt = [number, number];
export type HelperKind = 'cache' | 'fpu';

/** Board units a millimetre. */
const MM = 23;

/** The kind of a module by its spec's `visual`. */
export const helperKind = (visual: string): HelperKind => (visual === 'helper-fpu' ? 'fpu' : 'cache');

/** A chip on a module: its body, its feet's tips (`side`: the edge the leg leaves), and the die on its top. */
export interface HelperChip {
  body: Rect;
  feet: { at: Pt; side: 'n' | 's' | 'e' | 'w' }[];
  die: Rect;
}

/**
 * A run of copper on a module: `top` is drawn on the top layer; `under`, where there is one, goes on from its last point on an inner layer (a via between
 * them), so only the live layer shows it. A packet takes both.
 */
export interface HelperNet {
  id: string;
  lanes: number;
  top: Pt[];
  under?: Pt[];
}

export interface HelperGeo {
  kind: HelperKind;
  /** The module's board. */
  r: Rect;
  /** Cache: the tag chip, then the four data chips. Coprocessor: its one chip. */
  chips: HelperChip[];
  nets: HelperNet[];
  /** The holes the board's two posts come through. */
  holes: Pt[];
}

/** The pitch of a net's lanes on the module's copper: 0.27 mm. */
export const LANE_PITCH = 6.2;
/** Lane `k` of a run. */
export const laneOf = ({ lanes, pts }: { lanes: number; pts: Pt[] }, k: number): Pt[] =>
  offsetLine(pts, (k - (lanes - 1) / 2) * LANE_PITCH);

/** How far a gull-wing leg reaches out of its body. */
export const LEG = 0.6 * MM;

/** Feet along one side of `b`, `n` of them `pitch` apart, centred. */
function feetOn(b: Rect, side: 'n' | 's' | 'e' | 'w', { n, pitch }: { n: number; pitch: number }): HelperChip['feet'] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i - (n - 1) / 2) * pitch;
    const at: Record<typeof side, Pt> = {
      n: [b.x + b.w / 2 + t, b.y - LEG],
      s: [b.x + b.w / 2 + t, b.y + b.h + LEG],
      w: [b.x - LEG, b.y + b.h / 2 + t],
      e: [b.x + b.w + LEG, b.y + b.h / 2 + t],
    };
    return { at: at[side], side };
  });
}

const inset = (b: Rect, d: number): Rect => R(b.x + d, b.y + d, b.w - 2 * d, b.h - 2 * d);

/** A memory chip: a thin body with legs along its two long sides, as a TSOP-II, its die over most of it. */
function thinChip(b: Rect, legs: { n: number; pitch: number }): HelperChip {
  return { body: b, feet: [...feetOn(b, 'n', legs), ...feetOn(b, 's', legs)], die: inset(b, 6) };
}

/** The tag chip and the four data chips, in the module's own coordinates. */
const TAG = R(168, 38, 253, 129),
  DATA = [R(84, 238, 198, 105), R(306, 238, 198, 105), R(84, 399, 198, 105), R(306, 399, 198, 105)];

/** The cache module's copper: the CPU's address into the tag chip, a select line from it to each data chip, and the data chips' lanes to the connector. */
const CACHE_NETS: readonly HelperNet[] = [
  {
    id: 'cpu',
    lanes: 3,
    top: [
      [404, 181],
      [404, 193],
      [413, 202],
      [508, 202],
    ],
    under: [
      [508, 202],
      [508, 160],
    ],
  },
  {
    id: 'sel0',
    lanes: 2,
    top: [
      [214, 181],
      [214, 224],
    ],
  },
  {
    id: 'sel1',
    lanes: 2,
    top: [
      [342, 181],
      [342, 224],
    ],
  },
  {
    id: 'sel2',
    lanes: 1,
    top: [
      [287, 181],
      [287, 353],
      [270, 370],
      [203, 370],
      [192, 381],
      [192, 385],
    ],
  },
  {
    id: 'sel3',
    lanes: 1,
    top: [
      [301, 181],
      [301, 353],
      [318, 370],
      [385, 370],
      [396, 381],
      [396, 385],
    ],
  },
  {
    id: 'dat0',
    lanes: 2,
    top: [
      [129, 357],
      [129, 371],
    ],
    under: [
      [129, 371],
      [500, 371],
      [511, 360],
      [511, 290],
    ],
  },
  {
    id: 'dat1',
    lanes: 2,
    top: [
      [441, 357],
      [441, 371],
    ],
    under: [
      [441, 371],
      [500, 371],
      [511, 360],
      [511, 290],
    ],
  },
  {
    id: 'dat2',
    lanes: 2,
    top: [
      [129, 518],
      [129, 534],
    ],
    under: [
      [129, 534],
      [499, 534],
      [511, 522],
      [511, 290],
    ],
  },
  {
    id: 'dat3',
    lanes: 2,
    top: [
      [441, 518],
      [441, 534],
    ],
    under: [
      [441, 534],
      [499, 534],
      [511, 522],
      [511, 290],
    ],
  },
];

/** The coprocessor's one big square chip, a 14 mm ceramic flat pack: its legs on all four sides, its die under the gold lid. */
const CHIP = R(108, 116, 322, 322);
const FPU_LEGS = { n: 15, pitch: 19 } as const;
/** The side of the lid and of the die under it. */
export const FPU_LID = 236,
  FPU_DIE = 184;

const centred = (b: Rect, side: number): Rect => R(b.x + (b.w - side) / 2, b.y + (b.h - side) / 2, side, side);

/** The coprocessor's eight lanes from its east legs to the vias over the connector. */
const FPU_NETS: readonly HelperNet[] = [
  {
    id: 'cpu',
    lanes: 8,
    top: [
      [444, 220],
      [486, 220],
    ],
  },
];

const shift = ([x, y]: Pt, r: Rect): Pt => [r.x + x, r.y + y];
const moved = (n: HelperNet, r: Rect): HelperNet => ({
  ...n,
  top: n.top.map((p) => shift(p, r)),
  ...(n.under ? { under: n.under.map((p) => shift(p, r)) } : {}),
});
const over = (b: Rect, r: Rect): Rect => R(b.x + r.x, b.y + r.y, b.w, b.h);

function fpuChip(r: Rect): HelperChip {
  const body = over(CHIP, r);
  return {
    body,
    feet: (['n', 's', 'e', 'w'] as const).flatMap((s) => feetOn(body, s, FPU_LEGS)),
    die: centred(body, FPU_DIE),
  };
}

/** The holes sit over the board's posts (`pins.ts` `helperPosts`). */
const holesOf = (r: Rect): Pt[] => [
  [r.x + 34, r.y + 34],
  [r.x + 34, r.y + r.h - 34],
];

/** A module of `kind` over the rect `r`. */
export function helperGeo(kind: HelperKind, r: Rect): HelperGeo {
  if (kind === 'fpu') {
    return { kind, r, chips: [fpuChip(r)], nets: FPU_NETS.map((n) => moved(n, r)), holes: holesOf(r) };
  }
  return {
    kind,
    r,
    chips: [
      thinChip(over(TAG, r), { n: 12, pitch: 20 }),
      ...DATA.map((b) => thinChip(over(b, r), { n: 10, pitch: 18 })),
    ],
    nets: CACHE_NETS.map((n) => moved(n, r)),
    holes: holesOf(r),
  };
}

/** The coprocessor's lid over its chip. */
export const lidRect = (geo: HelperGeo): Rect | null => {
  const [chip] = geo.chips;
  return geo.kind === 'fpu' && chip ? centred(chip.body, FPU_LID) : null;
};
