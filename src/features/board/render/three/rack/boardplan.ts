// What stands on a server's board besides its sockets (docs/render/rack.md "The board"), in mm on the board: the regulators round each processor and its memory, their
// capacitors, the chips, the connectors, the small parts, the empty pads. The board's art and its copper take the same places. Pure: numbers only.
import { BOARD } from './plan';
import type * as planTypes from './plan';
import { CPUS, behind } from './serverplan';

export type Spot = readonly [x: number, y: number];
/** A part's place: its middle, and its size across and along the board. */
export interface Place {
  x: number;
  y: number;
  w: number;
  d: number;
}
/** A chip: its height, what is printed on it, whether it stands on legs along its two sides. */
interface Chip extends Place {
  h: number;
  lines: readonly string[];
  legs?: number;
}
/** Small parts in a row: how many, how far apart, along the board or across it. */
interface Row {
  x: number;
  y: number;
  n: number;
  step: number;
  along?: boolean;
  pkg: '0402' | '0603' | '0805';
}
export interface BoardPlan {
  coils: readonly Spot[];
  /** A coil's body, where it is not the first board's. */
  coil?: { w: number; d: number; h: number; value: string };
  /** The power stages by their coils: all one chip. */
  stages: readonly Spot[];
  cans: readonly Spot[];
  chips: readonly Chip[];
  rows: readonly Row[];
  /** Pin headers: two rows of `n`. */
  pins: readonly (Place & { n: number })[];
  /** The drives' data sockets, the cards' power sockets, the data ports on the east edge, the start drives. */
  drives: readonly Place[];
  power: readonly Place[];
  ports: readonly Place[];
  sticks: readonly Place[];
  screws: readonly Spot[];
  /** Bare pads: test points and places left empty. */
  pads: readonly Place[];
}

const each = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));

/** The rows of regulators: before a processor (toward the fans) and behind it; the memory's behind its slots. */
export const VRM = { front: 219, sink: 230, rear: 77, stages: 68, memory: 73 } as const;
const BESIDE = 51.5;

/** The chipset under its block, the switch of the cards' lanes, the logic that starts the board. */
export const CHIPSET = { x: 264, y: 40, w: 40, d: 40 } as const,
  SWITCH = { x: 150, y: 14, w: 34, d: 34 } as const;
const LOGIC = { x: 132, y: -118, w: 17, d: 17 } as const;

/** A ring of small parts round a chip. */
const ring = ({ x, y, w, d }: Place, pkg: Row['pkg'] = '0402'): Row[] =>
  [-1, 1].flatMap((s): Row[] => [
    { x: x - w / 2 + 1, y: y + s * (d / 2 + 2.6), n: Math.floor((w - 1) / 2.2), step: 2.2, pkg },
    { x: x + s * (w / 2 + 2.6), y: y - d / 2 + 1, n: Math.floor((d - 1) / 2.2), step: 2.2, along: true, pkg },
  ]);

/** Empty pads in pairs, scattered over a field by a fixed rule, off the parts in it. */
function scattered(x: Spot, y: Spot, n: number): Place[] {
  const out: Place[] = [];
  for (let k = 0; k < n; k++) {
    const px = x[0] + ((k * 0.7549) % 1) * (x[1] - x[0]),
      py = y[0] + ((k * 0.5698) % 1) * (y[1] - y[0]);
    if (k % 3 === 0) {
      out.push({ x: px, y: py, w: 1.1, d: 1.1 });
    } else {
      out.push({ x: px, y: py, w: 0.5, d: 0.6 }, { x: px + 1, y: py, w: 0.5, d: 0.6 });
    }
  }
  return out;
}

/** What stands behind the processors of the deep server, under the long cards. */
const deepPart: BoardPlan = {
  chips: [
    { ...LOGIC, h: 1.4, lines: ['CPLD', '10M08'] },
    ...([-96, -84] as const).map((y): Chip => ({ x: 164, y, w: 9, d: 9, h: 1, lines: ['CLK', '100M'] })),
    ...each(4, (k): Chip => ({ x: 34, y: -118 + k * 30, w: 6, d: 5, h: 1.6, lines: ['RDR'], legs: 4 })),
    ...each(4, (k): Chip => ({ x: 128 + k * 13, y: -8, w: 6, d: 5, h: 1.6, lines: ['RDR'], legs: 4 })),
    ...each(3, (k): Chip => ({ x: 262 + k * 12, y: -88, w: 6, d: 5, h: 1.6, lines: ['HOT', 'SWAP'], legs: 4 })),
  ],
  rows: [
    ...ring(LOGIC),
    ...ring(SWITCH, '0603'),
    ...each(4, (k): Row => ({ x: 27, y: -108 + k * 30, n: 6, step: 2.2, pkg: '0402' })),
    ...each(2, (k): Row => ({ x: 96, y: -74 + k * 32, n: 26, step: 2.6, pkg: '0402' })),
    { x: 240, y: -78, n: 20, step: 2.8, pkg: '0805' },
  ],
  pins: [
    { x: 272, y: -112, w: 20, d: 5.4, n: 7 },
    { x: 66, y: -140, w: 14, d: 5.4, n: 5 },
  ],
  drives: each(6, (k): Place => ({ x: 13, y: -128 + k * 27, w: 8, d: 23 })),
  power: each(4, (k): Place => ({ x: 236 + k * 19, y: -60, w: 17, d: 10 })),
  ports: each(6, (k): Place => ({ x: 296, y: -45 + k * 7, w: 13, d: 4.8 })),
  sticks: each(2, (k): Place => ({ x: 128, y: -58 + k * 32, w: 75.65, d: 22 })),
  cans: [
    ...each(6, (k): Spot => [238 + k * 8, -48]),
    ...each(4, (k): Spot => [126 + k * 15, 38]),
    ...each(5, (k): Spot => [92 + k * 8, -186]),
  ],
  coils: [
    [176, 6],
    [176, 20],
    [136, -190],
    [146, -190],
  ],
  screws: [
    [6, -204],
    [152, -204],
    [299, -204],
    [5, -142],
    [82, -96],
    [206, 40],
  ],
  stages: [],
  pads: [
    ...scattered([48, 92], [-130, 50], 90),
    ...scattered([98, 172], [-150, -72], 60),
    ...scattered([236, 300], [-190, -120], 60),
    ...scattered([238, 282], [-40, 8], 40),
  ],
};

/** `n` places side by side at a processor, and one on each side of each processor. */
const phases = (cx: number, n: number): number[] => each(n, (k) => cx - 26 + (k * 52) / (n - 1)),
  beside = (y: number): Spot[] => CPUS.flatMap((cx) => [-1, 1].map((s): Spot => [cx + s * BESIDE, y]));

/** The regulators round the two processors and their memory. The second board has more of them, each smaller. */
function regulators(second: boolean): Pick<BoardPlan, 'coils' | 'coil' | 'stages' | 'cans'> {
  const at = (cx: number): number[] => (second ? each(10, (k) => cx - 33.3 + k * 7.4) : phases(cx, 6));
  return {
    coils: [...CPUS.flatMap((cx) => at(cx).map((x): Spot => [x, VRM.rear])), ...beside(VRM.memory)],
    ...(second ? { coil: { w: 6.4, d: 8.4, h: 4.6, value: 'R10' } } : {}),
    stages: [...CPUS.flatMap((cx) => at(cx).map((x): Spot => [x, VRM.stages])), ...beside(VRM.memory - 9)],
    cans: CPUS.flatMap((cx) =>
      phases(cx, 8).flatMap((x): Spot[] => [
        [x, 88],
        [x, 208],
      ]),
    ),
  };
}

/** The chips that run the server and its network: on the second board one larger chip has its memory inside, and has two flash chips (one is the spare). */
const keepers = (y0: number, second: boolean): Chip[] =>
  second
    ? [
        { x: 66, y: y0 + 44, w: 27, d: 27, h: 2.2, lines: ['BMC', '2700', 'DDR5 IN'] },
        ...[38, 54].map((y): Chip => ({ x: 90, y: y0 + y, w: 8, d: 6, h: 1.4, lines: ['FLASH'], legs: 5 })),
        { x: 24, y: y0 + 40, w: 13, d: 13, h: 1.2, lines: ['25G PHY'] },
      ]
    : [
        { x: 66, y: y0 + 44, w: 21, d: 21, h: 1.8, lines: ['BMC', '2600'] },
        { x: 88, y: y0 + 38, w: 8, d: 12, h: 1.1, lines: ['DDR4', '512M'] },
        { x: 88, y: y0 + 54, w: 8, d: 6, h: 1.6, lines: ['FLASH'], legs: 5 },
        { x: 24, y: y0 + 40, w: 13, d: 13, h: 1.2, lines: ['10G PHY'] },
      ];

/** The small parts in rows that both boards have; `y0`: the rear edge. */
const rowsOf = (y0: number, second: boolean): Row[] => [
  ...ring({ x: 66, y: y0 + 44, w: second ? 27 : 21, d: second ? 27 : 21 }),
  ...ring({ x: 24, y: y0 + 40, w: 13, d: 13 }),
  ...CPUS.flatMap((cx): Row[] => [
    { x: cx - 29, y: 94, n: 24, step: 2.5, pkg: '0603' },
    { x: cx - 29, y: 213.4, n: 24, step: 2.5, pkg: '0603' },
    { x: cx - BESIDE, y: 96, n: 22, step: 5, along: true, pkg: '0402' },
    { x: cx + BESIDE, y: 96, n: 22, step: 5, along: true, pkg: '0402' },
  ]),
  ...each(3, (k): Row => ({ x: 144 + k * 6, y: 176, n: 14, step: 2.2, along: true, pkg: '0402' })),
  { x: 240, y: 14, n: 16, step: 2.4, pkg: '0402' },
  { x: 240, y: 65, n: 14, step: 2.4, pkg: '0603' },
];

/** What both boards have. */
const common = (y0: number, second: boolean): BoardPlan => ({
  ...regulators(second),
  chips: [
    ...keepers(y0, second),
    ...CPUS.map((cx): Chip => ({ x: cx - 38, y: 226, w: 7, d: 7, h: 1, lines: ['PWM', '8P'] })),
    { x: 152, y: 226, w: 6, d: 5, h: 1.6, lines: ['HOT', 'SWAP'], legs: 4 },
  ],
  rows: rowsOf(y0, second),
  pins: [{ x: 16, y: 236, w: 27, d: 5.4, n: 10 }],
  drives: [],
  power: [],
  ports: [],
  sticks: [],
  screws: [
    [6, 238],
    [152, 239],
    [299, 238],
    [299, 96],
    [6, 62],
  ],
  pads: [...scattered([136, 170], [94, 170], 46), ...scattered([100, BOARD.w - 130], [y0 + 32, y0 + 64], 30)],
});

/** The parts of both. */
const joined = (a: BoardPlan, b: BoardPlan): BoardPlan => ({
  ...a,
  coils: [...a.coils, ...b.coils],
  stages: [...a.stages, ...b.stages],
  cans: [...a.cans, ...b.cans],
  chips: [...a.chips, ...b.chips],
  rows: [...a.rows, ...b.rows],
  pins: [...a.pins, ...b.pins],
  drives: [...a.drives, ...b.drives],
  power: [...a.power, ...b.power],
  ports: [...a.ports, ...b.ports],
  sticks: [...a.sticks, ...b.sticks],
  screws: [...a.screws, ...b.screws],
  pads: [...a.pads, ...b.pads],
});

/** All that stands on the board of a server; `second`: the second board (`tiers.ts`). */
export function boardPlan(chassis: Pick<planTypes.Chassis, 'd'>, second = false): BoardPlan {
  const y0 = -behind(chassis),
    all = common(y0, second);
  return y0 < 0
    ? joined(all, deepPart)
    : {
        ...all,
        screws: [...all.screws, [299, 6], [150, 6]],
      };
}
