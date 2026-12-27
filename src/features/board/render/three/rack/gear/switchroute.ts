// Where a frame is in the switch (docs/render/rack.md "The overlays"): from the port's mouth over its transformer and its port chip to the chip's plan, which lies
// where the finned block stood. Pure, in mm, in the switch's frame.
import { QUEUE_SLOTS } from './frames';
import type * as framesTypes from './frames';
import type * as layoutTypes from './layout';
import { COPPER_PORTS, PORTS, portAt } from './switchface';
import { STAGES, onDeck } from './switchinside';

type V3 = layoutTypes.V3;
type Flat = readonly [x: number, y: number];

/** The plan of the chip: its size, how high it lies over the board; its own x runs from the west, its y from the rear. A lane for each port runs in from the front edge. */
export const PLAN = { w: 66, d: 62, up: 10.5, pitch: 2.2, x0: 2.2 } as const;
/** The plan's bands from the rear: the tables, the crossbar, the packet memory with the queues, the ports' own logic. */
export const BANDS = { tables: [2, 13], cross: [14.5, 30], memory: [31.5, 55], ports: [56, 61] } as const;
/** The lane of the port `p` across the plan, and the place `k` of its queue (0: the head). */
export const laneX = (p: number): number => PLAN.x0 + (p + 0.5) * PLAN.pitch;
export const slotY = (k: number): number => 34 + k * 3.6;
/** In a lane the way in is on the west, the way out on the east. */
const SIDE = 0.55;

/** A point of the plan in the switch's frame. */
const onPlan = ([x, y]: Flat): V3 => {
  const { chip } = STAGES,
    p = onDeck(chip.x - PLAN.w / 2 + x, chip.y - PLAN.d / 2 + y, PLAN.up + 0.8);
  return [p.x, p.y, p.z];
};

/** Between the port and its lane's foot on the plan, `s` -1 the way in, 1 the way out. */
export function portWay(p: number, s: -1 | 0 | 1): V3[] {
  const { x, y } = portAt(p),
    foot = onPlan([laneX(p) + s * SIDE, PLAN.d + 1]),
    end = onPlan([laneX(p) + s * SIDE, BANDS.ports[0]]);
  if (p >= COPPER_PORTS) {
    // (a cage's lines go straight to the chip)
    return [[x + s, y, 0], [x + s, y, -52], [x + s, foot[1], -66], [foot[0], foot[1], foot[2] + 9], foot, end];
  }
  const c = Math.floor(p / 2),
    row = (p % 2) * 5 - 2.5,
    mag = onDeck(STAGES.magnetics(c).x + row + s * 0.7, STAGES.magnetics(c).y, 8),
    phy = onDeck(STAGES.phy(c).x + ((p % 8) - 3.5) * 2 + s * 0.5, STAGES.phy(c).y, 4);
  return [
    [x + s * 0.7, y, 0],
    [x + s * 0.7, y, -20],
    [mag.x, mag.y, mag.z + 9],
    [mag.x, mag.y, mag.z - 7],
    [phy.x, phy.y, phy.z + 9],
    [phy.x, phy.y, phy.z - 7],
    foot,
    end,
  ];
}

/** Over the crossbar: each way in has its own row, each way out its own column. */
const crossWay = (from: number, to: number): V3[] => {
  const [a, b] = BANDS.cross,
    row = b - 1.5 - ((b - a - 3) * from) / (PORTS - 1);
  return [
    [laneX(from) - SIDE, slotY(0)] as const,
    [laneX(from) - SIDE, row] as const,
    [laneX(to) + SIDE, row] as const,
    [laneX(to) + SIDE, BANDS.ports[0]] as const,
  ].map((p) => onPlan(p));
};

/** The point at the share `u` of a way's length. */
export function along(way: readonly V3[], u: number): V3 {
  const len = way.slice(1).map((q, i) => {
    const p = way[i] ?? q;
    return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  });
  let left = Math.min(1, Math.max(0, u)) * len.reduce((a, b) => a + b, 0);
  for (const [i, l] of len.entries()) {
    const p = way[i],
      q = way[i + 1];
    if (p && q && (left <= l || i === len.length - 1)) {
      const k = l > 0 ? Math.min(1, left / l) : 0;
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    }
    left -= l;
  }
  return way[0] ?? [0, 0, 0];
}

/** The way of a frame's stage; in the queue: from the queue's last place to its head. */
export function wayOf({ from, to, stage }: Pick<framesTypes.Frame, 'from' | 'to' | 'stage'>): V3[] {
  if (stage === 'in') {
    return portWay(from, -1);
  }
  if (stage === 'out') {
    return portWay(to, 1).toReversed();
  }
  return stage === 'cross'
    ? crossWay(from, to)
    : [onPlan([laneX(from) - SIDE, BANDS.ports[0]]), onPlan([laneX(from) - SIDE, slotY(0)])];
}
/** The share of its way that a frame has behind it. */
export function shareOf({ stage, u, place }: framesTypes.Frame): number {
  return stage === 'queue' ? (BANDS.ports[0] - slotY(Math.min(place, QUEUE_SLOTS))) / (BANDS.ports[0] - slotY(0)) : u;
}
