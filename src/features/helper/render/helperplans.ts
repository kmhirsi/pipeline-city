// The floorplans of the helper modules' two worked-out dies as data (docs/DIE.md for the grammar): the cache module's tag chip and the maths coprocessor. Pure
// geometry in die units, (0, 0) the die's north-west corner; the layout engine and the wire router are the CPU die's (cpufloor.ts).

import * as cpufloor from '@/features/cpu/render/core/cpufloor';
import type { Pt, Rect } from '@/features/cpu/render/core/cpuplan';

export type HelperBlockKind = 'addr' | 'way0' | 'way1' | 'cmp' | 'lru' | 'ctl' | 'stack' | 'unit' | 'seq' | 'bus';

export interface HelperBlock {
  id: HelperBlockKind;
  kind: HelperBlockKind;
  label: string;
  sub?: string;
  rect: Rect;
}

export type HelperLinkKind = 'data' | 'control';

export interface HelperLink {
  id: string;
  kind: HelperLinkKind;
  from: string;
  to: string;
  pts: Pt[];
  lanes: 1 | 2 | 3 | 4;
}

export interface HelperPlan {
  die: Rect;
  blocks: HelperBlock[];
  links: HelperLink[];
}

/** The hover id of a block (`helperdesc.ts` describes them). */
export const PART_OF: Record<HelperBlockKind, string> = {
  addr: 'tags',
  way0: 'tags',
  way1: 'tags',
  cmp: 'cmp',
  lru: 'ctl',
  ctl: 'ctl',
  stack: 'stack',
  unit: 'unit',
  seq: 'unit',
  bus: 'bus',
};

type N = cpufloor.Node<HelperBlockKind>;
const L = (kind: HelperBlockKind, label: string, o: { sub?: string; f?: number } = {}): N =>
  cpufloor.leaf<HelperBlockKind>(kind, kind, { label, ...o });
const { row, col } = cpufloor;

type Wire = cpufloor.WireSpec<HelperLinkKind>;

/** The margin round the blocks. */
const MARGIN = 22;

function planOf({ w, h }: { w: number; h: number }, tree: N, specs: Wire[]): HelperPlan {
  const die = { x: 0, y: 0, w, h },
    blocks: HelperBlock[] = [];
  cpufloor.placeTree<HelperBlockKind, HelperBlock>(
    tree,
    { x: MARGIN, y: MARGIN, w: w - 2 * MARGIN, h: h - 2 * MARGIN },
    {
      out: blocks,
      mk: (s, r) => ({
        id: s.kind,
        kind: s.kind,
        label: s.label,
        rect: { ...r },
        ...(s.sub === undefined ? {} : { sub: s.sub }),
      }),
    },
  );
  return { die, blocks, links: cpufloor.routeWires({ die, blocks, specs, tag: 'helperplan' }) };
}

/** The tag chip: the address comes in from the west, both ways of its set are read at once and compared, the controller acts on the answer. */
const WAYS = [L('way0', 'TAGS, WAY 0'), L('way1', 'TAGS, WAY 1')],
  JUDGES = [L('cmp', 'COMPARE', { f: 60 }), L('lru', 'USED LAST', { f: 40 })];
export const TAG_PLAN: HelperPlan = planOf(
  { w: 1000, h: 486 },
  row<HelperBlockKind>([
    L('addr', 'ADDRESS', { sub: 'tag, set, word', f: 19 }),
    col<HelperBlockKind>(WAYS, { f: 37 }),
    col<HelperBlockKind>(JUDGES, { f: 22 }),
    L('ctl', 'CONTROLLER', { sub: 'reads, fills, writes', f: 22 }),
  ]),
  [
    { id: 'addr-way0', kind: 'control', from: 'addr', to: 'way0', lanes: 2 },
    { id: 'addr-way1', kind: 'control', from: 'addr', to: 'way1', lanes: 2 },
    { id: 'way0-cmp', kind: 'data', from: 'way0', to: 'cmp', lanes: 2 },
    { id: 'way1-cmp', kind: 'data', from: 'way1', to: 'cmp', lanes: 2 },
    { id: 'cmp-ctl', kind: 'control', from: 'cmp', to: 'ctl', lanes: 2 },
    { id: 'lru-ctl', kind: 'control', from: 'lru', to: 'ctl', lanes: 1 },
  ],
);

/** The coprocessor: numbers come in from the CPU's side (east), wait on the register stack, and go through the arithmetic unit. */
const SUMS = [
    L('unit', 'ARITHMETIC UNIT', { sub: 'one step after the other', f: 76 }),
    L('seq', 'STEP COUNTER', { f: 24 }),
  ],
  NUMBERS = [
    L('stack', 'REGISTER STACK', { sub: 'eight numbers', f: 58 }),
    L('bus', 'BUS INTERFACE', { sub: 'to the processor', f: 42 }),
  ];
export const FPU_PLAN: HelperPlan = planOf(
  { w: 1000, h: 1000 },
  row<HelperBlockKind>([col<HelperBlockKind>(SUMS, { f: 60 }), col<HelperBlockKind>(NUMBERS, { f: 40 })]),
  [
    { id: 'stack-unit', kind: 'data', from: 'stack', to: 'unit', lanes: 4 },
    { id: 'bus-stack', kind: 'data', from: 'bus', to: 'stack', lanes: 2 },
    { id: 'bus-seq', kind: 'control', from: 'bus', to: 'seq', lanes: 2 },
    { id: 'seq-unit', kind: 'control', from: 'seq', to: 'unit', lanes: 2 },
  ],
);

// ---- the data chips: 512 lines each, drawn one cell a line ----
export const DATA_DIE = { w: 1000, h: 500 } as const;
/** Strips (columns of cells) across a data chip, and the cells of a strip: across and down. */
export const STRIPS = 8,
  STRIP_COLS = 4;

/** The cell of place `k` (0..) of a chip that holds `n` places, and the row driver, the sense strip and the line register of the chip. */
export function dataGeom(n: number): { cell: (k: number) => Rect; driver: Rect; line: Rect[] } {
  const rows = Math.ceil(n / (STRIPS * STRIP_COLS)),
    x0 = 104,
    y0 = 58,
    w = DATA_DIE.w - x0 - 26,
    h = 330,
    strip = w / STRIPS,
    cw = (strip - 14) / STRIP_COLS,
    ch = h / rows;
  return {
    cell: (k) => {
      const s = Math.floor(k / (STRIP_COLS * rows)),
        i = k % (STRIP_COLS * rows);
      return {
        x: x0 + s * strip + (i % STRIP_COLS) * cw + 1.5,
        y: y0 + Math.floor(i / STRIP_COLS) * ch + 1.5,
        w: cw - 3,
        h: ch - 3,
      };
    },
    driver: { x: 28, y: y0, w: 60, h },
    line: Array.from({ length: 4 }, (_, k) => ({ x: x0 + (k * (w - 14)) / 4 + 2, y: 412, w: (w - 14) / 4 - 6, h: 56 })),
  };
}
