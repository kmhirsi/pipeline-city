// The copper of a server's board (docs/render/rack.md "Inside a server"), painted under its mask (`mainboard.ts`): the memory's lanes on both sides of each processor,
// the link between the two, the riser's lanes, the controller with its memory and the jacks. It is known where each bus goes, so nothing is routed: the PC cards'
// own router (`pcbroute3d.ts`) takes over a second on a board this large. Pure: layout units, no Three.
import type { MaskCopper } from '../pcbcopper3d';
import { VRM } from './boardplan';
import { BOARD, mm } from './plan';
import { serverPorts } from './ports';
import { CPUS, DIMMS, SINK, SOCKET, behind, riserSlots } from './serverplan';

type Pt = readonly [x: number, y: number];
/** A run in mm on the board. */
type Line = readonly Pt[];

/** A signal's width, the space between two of a bus, a via's ring and its drill, the pitch of the vias that stitch the pour (mm). */
export const WIDE = 0.3;
const THICK = 0.9,
  PITCH = 0.95,
  VIA = 0.32,
  DRILL = 0.15,
  STITCH = 8;
/** Half of a socket across the board, its rear edge, how far the memory's lanes reach along a slot. */
const HALF = SOCKET.w / 2 - 1,
  REAR = SINK.y - SOCKET.d / 2 + 1,
  REACH = 36;

const each = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));

/** The lanes from its processor to the memory slot `n`: every other lane goes on under the near slot to the far one. */
export function stickLanes(n: number): Line[] {
  const c = CPUS[Math.floor(n / 4)] ?? CPUS[0],
    slot = DIMMS[n] ?? c,
    edge = c + Math.sign(slot - c) * HALF,
    far = n % 4 === 0 || n % 4 === 3 ? 1 : 0;
  return each(Math.floor(REACH / PITCH), (i): Line => {
    const y = SINK.y - REACH + (2 * i + far) * PITCH;
    return [
      [edge, y],
      [slot, y],
    ];
  });
}
const memoryLanes = (): Line[] => DIMMS.flatMap((_, n) => stickLanes(n));

/** Between the processors: what shows of their link, from the slots of the first to the slots of the second. */
export const linkLanes = (): Line[] =>
  each(40, (i): Line => {
    const y = SINK.y + (i - 19.5) * PITCH;
    return [
      [(DIMMS[3] ?? 0) + 5 + (i % 2), y],
      [(DIMMS[4] ?? 0) - 5 - (i % 2), y],
    ];
  });

/** From the second processor's rear edge to the riser's slot, round one corner. */
function riserLanes(d: number): Line[] {
  const [slot] = riserSlots({ d });
  if (!slot) {
    return [];
  }
  const rx = slot.x + 1 - BOARD.x,
    side = d < 500 ? 1 : -1,
    top = Math.min(97, 60 - behind({ d }) + 44);
  return each(16, (i): Line => {
    const x = rx + side * (12 + i * PITCH),
      y = top - i * PITCH;
    return [
      [x, REAR],
      [x, y + 3],
      [x - side * 3, y],
      [rx + side * 3, y],
    ];
  });
}

/** The controller with its memory, its flash and the network chip, that chip with the jacks. `y0`: the board's rear edge. */
function controlLanes(d: number, y0: number): Line[] {
  const flat = (n: number, [x0, x1]: Pt, y: number): Line[] =>
    each(n, (i): Line => [
      [x0, y0 + y + i * PITCH],
      [x1, y0 + y + i * PITCH],
    ]);
  const jacks = serverPorts({ d }).lan.flatMap(([jx], k) =>
    each(4, (i): Line => {
      const x = 19 + (4 * k + i) * 1.4,
        to = jx - BOARD.x + (i - 1.5) * PITCH;
      return [
        [x, y0 + 35],
        [x, y0 + 31 - (k === 0 ? i : 3 - i) * PITCH],
        [to, y0 + 24 - (k === 0 ? i : 3 - i) * PITCH],
        [to, y0 + 12],
      ];
    }),
  );
  return [...flat(8, [30, 56], 36.5), ...flat(10, [76, 85], 33.5), ...flat(4, [76, 85], 52), ...jacks];
}

/** The chipset: to the second processor, and to the controller. */
function chipsetLanes(y0: number): Line[] {
  const down = each(12, (i): Line => {
    const x = 246 + i * PITCH;
    return [
      [x, 60],
      [x, REAR],
    ];
  });
  const over = each(4, (i): Line => {
    const y = y0 + 46 + i * PITCH,
      x = 112 - i * PITCH,
      to = 46 + i * PITCH;
    return y0 === 0
      ? [
          [76, y],
          [244, y],
        ]
      : [
          [76, y],
          [x - 3, y],
          [x, y + 3],
          [x, to - 3],
          [x + 3, to],
          [188, to],
        ];
  });
  return [...down, ...over];
}

/** Lanes side by side round their corners: `pts` is the first of `n`, each next one stands a step further along `to` at each corner. */
const bundle = (n: number, corners: readonly { at: Pt; to: Pt }[]): Line[] =>
  each(n, (i): Line => corners.map(({ at: [x, y], to: [dx, dy] }): Pt => [x + dx * i * PITCH, y + dy * i * PITCH]));

/** A lane that winds from `y0` to `y1`, `a` wide, to be as long as the others of its bus. */
const wound = (x: number, [y0, y1]: Pt, a: number): Line => {
  const turns = Math.floor((y1 - y0) / PITCH / 2);
  return [
    [x, y0],
    ...each(turns, (k): Pt[] => {
      const y = y0 + (2 * k + 1) * PITCH;
      return [
        [x, y],
        [x + a, y],
        [x + a, y + PITCH],
        [x, y + PITCH],
      ];
    }).flat(),
    [x, y1],
  ];
};

/** What only the deep server's board has behind its processors: the drives' lanes, the start drives' to the switch, the switch's to the first processor. */
function deepLanes(): Line[] {
  const drives = each(6, (k) => {
    const y = -128 + k * 27,
      x = 41 + (5 - k) * 9;
    // (from the processor's rear edge round one corner to a socket on the west edge)
    return bundle(8, [
      { at: [x, REAR], to: [1, 0] },
      { at: [x, y + 5], to: [1, -1] },
      { at: [x - 3, y + 2], to: [1, -1] },
      { at: [18, y + 2], to: [0, -1] },
    ]);
  }).flat();
  const sticks = [-58, -26].flatMap((y, k) => {
    const x = 172 + (1 - k) * 8;
    return bundle(6, [
      { at: [160, y + 2], to: [0, -1] },
      { at: [x, y + 2], to: [1, -1] },
      { at: [x + 3, y + 5], to: [1, -1] },
      { at: [x + 3, 8 + k * 7], to: [1, 1] },
      { at: [x, 11 + k * 7], to: [1, 1] },
      { at: [162, 11 + k * 7], to: [0, 1] },
    ]);
  });
  return [...drives, ...sticks, ...each(9, (i): Line => wound(137 + i * 3, [30, 62], 1.7))];
}

/** The copper that brings the current: three thick runs side by side along each row of regulators, and by the cards' power sockets. */
const thick = (d: number): Line[] => {
  const flat = (y: number, [x0, x1]: Pt): Line[] =>
    each(3, (i): Line => [
      [x0, y + i * THICK * 1.5],
      [x1, y + i * THICK * 1.5],
    ]);
  return [
    ...flat(240, [40, 290]),
    ...[VRM.stages - 9, 202].flatMap((y) => CPUS.flatMap((x) => flat(y, [x - 30, x + 30]))),
    ...(d < 500 ? [] : [...flat(-72, [230, 298]), ...flat(-54, [230, 280])]),
  ];
};

/** The cell of a 1 mm grid that a point is in. */
const cell = (x: number, y: number): number => Math.round(x) + 4096 * Math.round(y + 1024);
/** The cells that the runs go through. */
function taken(lines: readonly Line[]): ReadonlySet<number> {
  const out = new Set<number>();
  for (const pts of lines) {
    for (const [i, b] of pts.entries()) {
      const a = pts[i - 1] ?? b,
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1;
      for (let k = 0; k <= n; k++) {
        out.add(cell(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n));
      }
    }
  }
  return out;
}
/** Is a point more than about 1.4 mm off every run? */
const free = (runs: ReadonlySet<number>, [x, y]: Pt): boolean =>
  [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => !runs.has(cell(x + i, y + j))));

/** The vias that stitch the ground pour, off every run. */
function stitches(lines: readonly Line[], y0: number): Pt[] {
  const out: Pt[] = [],
    runs = taken(lines);
  for (let y = y0 + STITCH / 2; y < BOARD.d; y += STITCH) {
    for (let x = STITCH / 2; x < BOARD.w; x += STITCH) {
      // (each row stands half a step off the last)
      const p: Pt = [x + (Math.round((y - y0) / STITCH) % 2) * 3, y];
      if (free(runs, p)) {
        out.push(p);
      }
    }
  }
  return out;
}

const via =
  (gnd: boolean) =>
  ([x, y]: Pt): MaskCopper['vias'][number] => ({ x: mm(x), y: mm(y), gnd });

/** The copper of the board of a server `d` deep, in board space. */
export function boardCopper(d: number): MaskCopper {
  const y0 = -behind({ d }),
    lines = [
      ...memoryLanes(),
      ...linkLanes(),
      ...riserLanes(d),
      ...controlLanes(d, y0),
      ...chipsetLanes(y0),
      ...(y0 < 0 ? deepLanes() : []),
    ],
    // (the link goes on in the layers below: a via at each end)
    ends = linkLanes().flatMap((l) => [l[0], l[1]].filter((p) => p !== undefined));
  return {
    traces: [...thick(d).map((pts) => ({ pts, w: THICK })), ...lines.map((pts) => ({ pts, w: WIDE }))].map(
      ({ pts, w }) => ({
        pts: pts.map(([x, y]) => [mm(x), mm(y)] as const),
        w: mm(w),
      }),
    ),
    vias: [...ends.map(via(false)), ...stitches(lines, y0).map(via(true))],
    via: mm(VIA),
    drill: mm(DRILL),
    ring: mm(VIA),
    hole: mm(DRILL),
    pour: { clear: mm(0.25), edge: mm(1.2), round: mm(1) },
  };
}
