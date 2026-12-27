// The copper of a server's board (docs/render/rack.md "Inside a server"), painted under its mask (`mainboard.ts`): the memory's lanes on both sides of each processor,
// the link between the two, the riser's lanes, the controller with its memory and the jacks. It is known where each bus goes, so nothing is routed: the PC cards'
// own router (`pcbroute3d.ts`) takes over a second on a board this large. Pure: layout units, no Three.
import type { MaskCopper } from '../pcbcopper3d';
import { BOARD, mm } from './plan';
import { serverPorts } from './ports';
import { CPUS, DIMMS, SINK, SOCKET, behind, riserSlots } from './serverplan';

type Pt = readonly [x: number, y: number];
/** A run in mm on the board. */
type Line = readonly Pt[];

/** A signal's width, the space between two of a bus, a via's ring and its drill, the pitch of the vias that stitch the pour (mm). */
const WIDE = 0.3,
  PITCH = 0.95,
  VIA = 0.32,
  DRILL = 0.15,
  STITCH = 8;
/** Half of a socket across the board, its rear edge, how far the memory's lanes reach along a slot. */
const HALF = SOCKET.w / 2 - 1,
  REAR = SINK.y - SOCKET.d / 2 + 1,
  REACH = 36;

const each = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));

/** From a processor to its four slots: every other lane goes on under the near slot to the far one. */
const memoryLanes = (): Line[] =>
  CPUS.flatMap((c, k) =>
    each(4, (o) => o).flatMap((o) => {
      const slot = DIMMS[4 * k + o] ?? c,
        edge = c + Math.sign(slot - c) * HALF,
        far = o === 0 || o === 3 ? 1 : 0;
      return each(Math.floor(REACH / PITCH), (i): Line => {
        const y = SINK.y - REACH + (2 * i + far) * PITCH;
        return [
          [edge, y],
          [slot, y],
        ];
      });
    }),
  );

/** Between the processors: what shows of their link, from the slots of one to the slots of the other. */
const linkLanes = (): Line[] =>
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

/** The distance from a point to a run. */
const offRun = ([x, y]: Pt, pts: Line): number =>
  Math.min(
    ...pts.slice(1).map((b, i) => {
      const a = pts[i] ?? b,
        [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    }),
  );

/** The vias that stitch the ground pour, off every run. */
function stitches(lines: readonly Line[], y0: number): Pt[] {
  const out: Pt[] = [];
  for (let y = y0 + STITCH / 2; y < BOARD.d; y += STITCH) {
    for (let x = STITCH / 2; x < BOARD.w; x += STITCH) {
      // (each row stands half a step off the last)
      const p: Pt = [x + (Math.round((y - y0) / STITCH) % 2) * 3, y];
      if (lines.every((l) => offRun(p, l) > 1.4)) {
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
    lines = [...memoryLanes(), ...linkLanes(), ...riserLanes(d), ...controlLanes(d, y0), ...chipsetLanes(y0)],
    // (the link goes on in the layers below: a via at each end)
    ends = linkLanes().flatMap((l) => [l[0], l[1]].filter((p) => p !== undefined));
  return {
    traces: lines.map((pts) => ({ pts: pts.map(([x, y]) => [mm(x), mm(y)] as const), w: mm(WIDE) })),
    vias: [...ends.map(via(false)), ...stitches(lines, y0).map(via(true))],
    via: mm(VIA),
    drill: mm(DRILL),
    ring: mm(VIA),
    hole: mm(DRILL),
    pour: { clear: mm(0.25), edge: mm(1.2), round: mm(1) },
  };
}
