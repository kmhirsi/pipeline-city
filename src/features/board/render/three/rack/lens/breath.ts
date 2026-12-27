// The air that shut servers take in at their fronts and give out at their rears, for the airflow overlay (docs/render/rack.md "The overlays"). The inside is not
// seen, so only these two short ways are drawn, as far as the PC's jets go: cool in, warm out, faster with the fans. An open server has its whole way
// (`airlanes.ts`). The trails are what the PC's ribbons read. Pure: no Three.
import { TRAIL } from '../../air/partConst';
import type * as ribbonsTypes from '../../air/ribbons';
import { mm } from '../plan';
import type * as stateTypes from '../state';
import { facesOf } from './marks';
import type * as layoutTypes from '../gear/layout';

/** Parcels at each end of a server, how far their ways reach (mm), their speed behind a fan at full speed (mm a second, as it is shown). */
const PARCELS = 9,
  REACH = 230,
  SPEED = 520;
/** The time between the points of a trail (s), and how much the warm air rises on its way (mm). */
const STEP = 0.03,
  RISE = 26;

/** A number in [0, 1) that looks like chance, always the same for `i`. */
const chance = (i: number): number => {
  const v = Math.sin(i * 91.7 + 5.3) * 27_183.3;
  return v - Math.floor(v);
};

/** One end of one server: the middle of its face, half its size (mm), and whether the air leaves there. */
interface End {
  server: number;
  x: number;
  y: number;
  z: number;
  half: readonly [number, number];
  out: boolean;
}

export class RackBreath implements ribbonsTypes.Trails {
  readonly cap: number;
  readonly count: number;
  readonly P: Float32Array;
  readonly T: Float32Array;
  readonly A: Float32Array;
  readonly K: Uint8Array;
  private readonly ends: End[];
  /** Where each parcel is on its way (0 to 1). */
  private readonly way: Float32Array;

  /** `units`: the lowest unit of each server from the foot up; null: it has no part in this (it is open, or out of the rack). */
  constructor(plan: layoutTypes.GearPlan, units: readonly (number | null)[]) {
    this.ends = units.flatMap((unit, server) => {
      const faces = unit === null ? null : facesOf(plan, unit);
      return faces
        ? ([faces.front, faces.rear] as const).map(({ at: [x, y, z], half }, k): End => ({
            server,
            x,
            y,
            z,
            half,
            out: k === 1,
          }))
        : [];
    });
    this.cap = this.ends.length * PARCELS;
    this.count = this.cap;
    this.P = new Float32Array(this.cap * TRAIL * 3);
    this.T = new Float32Array(this.cap);
    this.A = new Float32Array(this.cap);
    this.K = new Uint8Array(this.cap);
    this.way = Float32Array.from({ length: this.cap }, (_, i) => chance(i));
  }

  /** `dt` seconds go by at these servers. */
  step(dt: number, states: readonly (stateTypes.ServerState | undefined)[]): void {
    for (let i = 0; i < this.cap; i++) {
      const end = this.ends[Math.floor(i / PARCELS)],
        s = end && states[end.server];
      if (!end || !s) {
        this.A[i] = 0;
        continue;
      }
      const blow = s.power === 'on' ? Math.max(0, ...s.fans.map((f) => (f.failed ? 0 : f.speed))) : 0,
        pace = ((SPEED * (0.3 + 0.7 * blow)) / REACH) * (0.8 + 0.4 * chance(i + 0.5)),
        u = blow > 0 ? ((this.way[i] ?? 0) + pace * dt) % 1 : (this.way[i] ?? 0);
      this.way[i] = u;
      this.A[i] = blow > 0 ? Math.min(1, u * 6, (1 - u) * 2.4) * (0.5 + 0.5 * blow) : 0;
      this.T[i] = end.out ? s.outletC : s.inletC;
      for (let k = 0; k < TRAIL; k++) {
        this.put(i * TRAIL + k, { i, end, u: Math.max(0, u - k * pace * STEP) });
      }
    }
  }

  /** The point `p` of the trails: the parcel `i` at `u` of its way at this end. */
  private put(p: number, { i, end, u }: { i: number; end: End; u: number }): void {
    const across = 2 * chance(i + 0.1) - 1,
      up = 2 * chance(i + 0.7) - 1,
      off = end.out ? -u * REACH : (1 - u) * REACH,
      spread = 1 + (end.out ? 0.12 * u : 0.12 * (1 - u));
    this.P[p * 3] = mm(end.x + across * end.half[0] * 0.94 * spread + 3 * Math.sin(7 * u + i));
    this.P[p * 3 + 1] = mm(end.y + up * end.half[1] * 0.8 + (end.out ? RISE * u * u : 0));
    this.P[p * 3 + 2] = mm(end.z + off);
  }
}
