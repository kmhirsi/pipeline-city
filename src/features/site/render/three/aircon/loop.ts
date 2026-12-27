// The refrigerant on its way round (`loopWay`), drawn as the coolant of the PC is (`air/water.ts`): a tube of light in the colour of its temperature, whose bands
// run as fast as the compressor turns.
import type * as threeTypes from 'three';
import { Water } from '@/features/board/render/three/air/water';
import { mm } from '@/features/board/render/three/rack/plan';
import type { Cycle } from './cycle';
import { loopWay } from './plan';
import type * as planTypes from './plan';

const units = ([x, y, z]: planTypes.P3): [number, number, number] => [mm(x), mm(y), mm(z)];

/** The water shows its temperatures drawn out this far from their middle: the levels below take that back, so the colours here are the true ones. */
const SPREAD = 3.5;
/** The liquid's thread is thin, the gas that comes back is wide (units). */
const WIDE = { liquid: mm(2.4), coil: mm(2.8), gas: mm(4.4) } as const;

/** How wide the run is that starts at the point `k` of the way. */
function wide(k: number, marks: readonly number[]): number {
  const [liquid = 0, valve = 0, , gas = 0] = marks.slice(3);
  if (k >= gas || k < 1) {
    return WIDE.gas;
  }
  return k >= liquid && k < valve + 7 ? WIDE.liquid : WIDE.coil;
}

/** What a frame of it shows: the ends of the scale (°C), how fast it runs (0 to 1), the seconds that go by. */
interface LoopFrame {
  cycle: Cycle;
  lo: number;
  hi: number;
  flow: number;
  dt: number;
}

export class Loop {
  private readonly water: Water;
  private readonly level: number[];

  constructor() {
    const { pts, marks } = loopWay(),
      along = [0];
    let far = 0;
    for (const [k, p] of pts.entries()) {
      const before = pts[k - 1];
      if (before) {
        far += mm(Math.hypot(p[0] - before[0], p[1] - before[1], p[2] - before[2]));
        along.push(far);
      }
    }
    this.level = marks.map(() => 0.5);
    this.water = new Water({
      runs: pts.slice(1).map((b, k) => ({
        a: units(pts[k] ?? b),
        b: units(b),
        sa: along[k] ?? 0,
        sb: along[k + 1] ?? 0,
        r: wide(k, marks),
        ph: 0,
      })),
      stops: marks.map((k) => along[k] ?? 0),
      level: this.level,
      length: far,
    });
  }

  get mesh(): threeTypes.Mesh {
    return this.water.mesh;
  }

  frame(cam: threeTypes.PerspectiveCamera, H: number, { cycle, lo, hi, flow, dt }: LoopFrame): void {
    for (const [k, c] of cycle.temps.entries()) {
      this.level[k] = 0.5 + ((c - lo) / (hi - lo) - 0.5) / SPREAD;
    }
    this.water.frame(cam, H, { lo, hi, hotC: hi, coldC: lo, flow, dt });
  }

  dispose(): void {
    this.water.dispose();
  }
}
