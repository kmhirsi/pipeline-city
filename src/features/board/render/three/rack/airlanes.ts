// The air of a server as an overlay shows it (docs/render/rack.md "The overlays"): it comes in between the drives, a fan drives it through the fins, the memory, the
// cards or a supply, and it leaves warm at the rear. The way is known, so nothing is solved: each fan has some lanes, and parcels run along them as fast as the fan
// blows. A fan that failed has none. The trails are what the PC's ribbons read (`air/ribbons.ts`). Pure: no Three.
import { TRAIL } from '../air/partConst';
import { along } from './moves';
import type * as movesTypes from './moves';
import { BAYS, DEPTHS, SUPPLY, mm } from './plan';
import { SUPPLY_Y } from './ports';
import { BAY_X, CPUS, FAN_X, MODULE, SINK, boardX, supplyFront, ventsOf } from './serverplan';
import type * as stateTypes from './state';

/** How far the air shows before the front and behind the rear (mm). */
const REACH = { front: 150, rear: 190 } as const;
/** Lanes a fan, parcels a lane, the points of a lane, the parcels' speed behind a fan at full speed (mm a second, as it is shown: slower than the true air). */
const LANES = 6,
  PARCELS = 9,
  POINTS = 64,
  SPEED = 620;
/** The time a trail's points stand apart (s). */
const STEP = 0.018;

/** A lane: its x, its height and the share of the air's warming, each by the way from the front (mm). */
interface Lane {
  fan: number;
  x: movesTypes.Keys;
  y: movesTypes.Keys;
  warm: movesTypes.Keys;
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** A number in [0, 1) that looks like chance, always the same for `i`. */
const chance = (i: number): number => {
  const v = Math.sin(i * 127.1 + 3.7) * 43_758.5453;
  return v - Math.floor(v);
};

/** The gap between two caddies nearest to `x`; beside the banks the intake is open. */
function inlet(x: number): number {
  const near = BAY_X.map((b) => b + BAYS.pitch / 2).toSorted((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? x;
  return Math.abs(near - x) < BAYS.pitch ? near : x;
}

/** The way from the front of a place at `z`. */
const at = (z: number): number => REACH.front - z;

/** Behind the east fan: through a supply, out of its own fan. */
function throughSupply([u, v]: [number, number], d: number): Pick<Lane, 'x' | 'y' | 'warm'> {
  const rear = REACH.front + d,
    k = v < 0.5 ? 0 : 1,
    into = SUPPLY.x + mix(8, SUPPLY.w - 8, u),
    y = SUPPLY_Y[k] + mix(10, SUPPLY.h - 6, (v * 2) % 1),
    out = SUPPLY.x + SUPPLY.w - 21;
  return {
    x: [
      [at(supplyFront(d)), into],
      [rear - 30, mix(into, out, 0.8)],
      [rear, mix(into, out, 0.7)],
    ],
    y: [
      [at(supplyFront(d)), y],
      [rear, mix(y, SUPPLY_Y[k] + SUPPLY.h / 2, 0.6)],
    ],
    warm: [
      [at(supplyFront(d)), 0.12],
      [rear, 0.6],
    ],
  };
}

/** Where the lane at (`u`, `v`) of a fan (0 to 1 each) goes behind it: through what, and out where. */
function behindFan(fan: number, [u, v]: [number, number], d: number): Pick<Lane, 'x' | 'y' | 'warm'> {
  if (fan === FAN_X.length - 1) {
    return throughSupply([u, v], d);
  }
  const rear = REACH.front + d;
  // through the fins of a heatsink, or over the memory beside it; the two west fans blow on the first processor
  const cpu = boardX(CPUS[fan < 2 ? 0 : 1]),
    side = fan % 2 === 0 ? mix(-1.25, 0.1, u) : mix(-0.1, 1.25, u),
    high = Math.abs(side) > 1 ? 40 : SINK.h + 4,
    y = 8 + mix(9, high, v),
    vents = ventsOf(d),
    [[x0, x1], [y0, y1]] = vents[fan < 2 ? 0 : Math.min(vents.length - 1, 1 + (fan % 2))] ?? [
      [cpu, cpu],
      [y, y],
    ],
    x = cpu + (side * SINK.w) / 2;
  return {
    x: [
      [at(DEPTHS.board - 34), x],
      [at(-300), x],
      [rear, mix(x0 + 4, x1 - 4, u)],
    ],
    y: [
      [at(DEPTHS.board - 34), y],
      [at(-300), y],
      [rear, mix(y0 + 3, y1 - 3, v)],
    ],
    warm: [
      [at(DEPTHS.board - 40), 0.1],
      [at(-300), Math.abs(side) > 1 ? 0.55 : 1.15],
      [rear, 1],
    ],
  };
}

/** The lanes of a server `d` deep. */
function lanesOf(d: number): Lane[] {
  const lanes: Lane[] = [];
  for (const [fan, fx] of FAN_X.entries()) {
    for (let k = 0; k < LANES; k++) {
      const u = ((k % 3) + 0.5) / 3,
        v = (Math.floor(k / 3) + 0.5) / 2,
        x = fx + mix(-26, 26, u),
        y = MODULE.y + mix(-26, 26, v),
        gap = inlet(fx + mix(-36, 36, u)),
        after = behindFan(fan, [u, v], d),
        [lastX] = after.x.toReversed(),
        [lastY] = after.y.toReversed(),
        cage = REACH.front - DEPTHS.cage,
        end = REACH.front + d + REACH.rear;
      lanes.push({
        fan,
        x: [
          [0, mix(gap, fx, -0.25)],
          [REACH.front, gap],
          [cage, gap],
          [REACH.front - DEPTHS.fans, x],
          ...after.x,
          [end, (lastX?.[1] ?? 0) * 1.06],
        ],
        y: [
          [0, y],
          [REACH.front, y],
          [cage, y],
          [REACH.front - DEPTHS.fans, y],
          ...after.y,
          [end, (lastY?.[1] ?? 0) + 22],
        ],
        warm: [[0, 0], [REACH.front, 0], [cage, 0.08], ...after.warm, [end, 0.8]],
      });
    }
  }
  return lanes;
}

/** The air of a server `d` deep, in its own frame (units). */
export class ServerAir {
  readonly cap: number;
  readonly count: number;
  readonly P: Float32Array;
  readonly T: Float32Array;
  readonly A: Float32Array;
  readonly K: Uint8Array;
  private readonly fans: number[];
  /** Each lane as `POINTS` steps of x, y (units) and warmth. */
  private readonly table: Float32Array;
  /** Where each parcel is on its lane (mm from the lane's start). */
  private readonly way: Float32Array;
  private readonly len: number;

  constructor(d: number) {
    const lanes = lanesOf(d);
    this.len = REACH.front + d + REACH.rear;
    this.fans = lanes.map((l) => l.fan);
    this.table = new Float32Array(lanes.length * (POINTS + 1) * 3);
    for (const [i, l] of lanes.entries()) {
      for (let k = 0; k <= POINTS; k++) {
        const s = (k / POINTS) * this.len;
        this.table.set([mm(along(l.x, s)), mm(along(l.y, s)), along(l.warm, s)], (i * (POINTS + 1) + k) * 3);
      }
    }
    this.cap = lanes.length * PARCELS;
    this.count = this.cap;
    this.P = new Float32Array(this.cap * TRAIL * 3);
    this.T = new Float32Array(this.cap);
    this.A = new Float32Array(this.cap);
    this.K = new Uint8Array(this.cap);
    this.way = Float32Array.from({ length: this.cap }, (_, i) => ((i % PARCELS) + chance(i)) * (this.len / PARCELS));
  }

  /** `dt` seconds go by in a server at `s`. */
  step(dt: number, s: stateTypes.ServerState): void {
    for (let i = 0; i < this.cap; i++) {
      const lane = Math.floor(i / PARCELS),
        fan = s.fans[this.fans[lane] ?? 0],
        blow = s.power === 'on' && fan?.failed === false ? fan.speed : 0,
        speed = SPEED * (0.35 + 0.65 * blow) * (0.85 + 0.3 * chance(i + 0.5)),
        way = ((this.way[i] ?? 0) + (blow > 0 ? speed * dt : 0)) % this.len;
      this.way[i] = way;
      const near = Math.min(way / 90, (this.len - way) / 150, 1);
      this.A[i] = blow > 0 ? Math.max(0, near) * (0.45 + 0.55 * blow) : 0;
      for (let k = 0; k < TRAIL; k++) {
        this.put(i, k, Math.max(0, way - k * speed * STEP));
      }
      this.T[i] = mix(s.inletC, s.outletC, this.read(lane, way, 2));
    }
  }

  private read(lane: number, way: number, c: 0 | 1 | 2): number {
    const f = (way / this.len) * POINTS,
      k = Math.min(POINTS - 1, Math.floor(f)),
      o = (lane * (POINTS + 1) + k) * 3 + c;
    return mix(this.table[o] ?? 0, this.table[o + 3] ?? 0, f - k);
  }

  /** The point `k` of the trail of the parcel `i`, at `way`: on its lane, a little off it, in a slow wave. */
  private put(i: number, k: number, way: number): void {
    const lane = Math.floor(i / PARCELS),
      wave = way / 46 + i,
      o = (i * TRAIL + k) * 3;
    this.P[o] = this.read(lane, way, 0) + mm(mix(-7, 7, chance(i + 0.2)) + 2.2 * Math.sin(wave));
    this.P[o + 1] = this.read(lane, way, 1) + mm(mix(-6, 6, chance(i + 0.8)) + 2.2 * Math.cos(wave * 1.3));
    this.P[o + 2] = mm(REACH.front - way);
  }
}
