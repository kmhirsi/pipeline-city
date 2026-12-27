// New charts put in the free texels of an atlas that is already baked (`bake.mjs --racks`), so the light of all the others stays where it is. Rows count from the
// bottom, as the UVs' v and the bake's `.f32` files do.
import type { Atlas } from './atlas';

/** The atlas as it is: its size, and its texels in use (1), rows from the bottom. */
export interface Taken {
  width: number;
  height: number;
  used: Uint8Array;
}

/** A chart to place: its corners (mesh, corner), its box in texels, and whether it turns over its diagonal to lie flat. */
interface Chart {
  corners: [number, number][];
  x: number;
  y: number;
  w: number;
  h: number;
  turned: boolean;
}

const num = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

/** The charts of `fresh` with their boxes, the largest first. A chart that is higher than wide lies down. */
function chartsOf(fresh: Atlas): Chart[] {
  const all = new Map<number, [number, number][]>();
  for (const [m, { chart }] of fresh.meshes.entries()) {
    for (const [c, k] of chart.entries()) {
      all.set(k, [...(all.get(k) ?? []), [m, c]]);
    }
  }
  const charts = [...all.values()].map((corners): Chart => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, 0, 0];
    for (const [m, c] of corners) {
      const uv = fresh.meshes[m]?.uv ?? [],
        x = num(uv, 2 * c) * fresh.width,
        y = num(uv, 2 * c + 1) * fresh.height;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
    const turned = y1 - y0 > x1 - x0,
      box = [x1 - x0, y1 - y0] as const;
    return { corners, x: x0, y: y0, w: Math.max(...box), h: Math.min(...box), turned };
  });
  return charts.toSorted((a, b) => b.w * b.h - a.w * a.h);
}

/** The first free place for a box of `w` by `h` texels, from the bottom up; null: there is none. */
function placeFor(used: Uint8Array, [W, H]: readonly [number, number], [w, h]: readonly [number, number]): Pt | null {
  // (how many free texels each one has over it, itself too: a row of `w` with `h` each is a place)
  const free = new Uint16Array(W * (H + 1));
  for (let i = W * H - 1; i >= 0; i--) {
    free[i] = used[i] === 1 ? 0 : num(free, i + W) + 1;
  }
  for (let y = 0; y + h <= H; y++) {
    for (let x = 0, run = 0; x < W; x++) {
      run = num(free, y * W + x) >= h ? run + 1 : 0;
      if (run === w) {
        return { x: x - w + 1, y };
      }
    }
  }
  return null;
}
interface Pt {
  x: number;
  y: number;
}

/**
 * The UVs of `fresh` in the free texels of `old`, which grows by `rows` at its top: `padding` free texels stay round each chart. A chart with no place is
 * pressed down to `low` rows, its padding with it (a wall's light keeps its texels along the wall and has fewer up it). The charts' numbers go on from `first`.
 */
export function fitIn(
  old: Taken,
  fresh: Atlas,
  { rows, low, padding, first }: { rows: number; low: number; padding: number; first: number },
): Atlas {
  const { width, used: was } = old,
    height = old.height + rows,
    used = new Uint8Array(width * height),
    most = low - 2 * padding - 2;
  used.set(was);
  const meshes = fresh.meshes.map(({ uv, chart }) => ({
    uv: new Float32Array(uv.length),
    chart: new Uint32Array(chart),
  }));
  for (const [k, c] of chartsOf(fresh).entries()) {
    const w = Math.ceil(c.w) + 2 * padding + 1,
      high = (by: number): number => Math.ceil(c.h * by) + 2 * padding + 1,
      whole = placeFor(used, [width, height], [w, high(1)]),
      press = whole ? 1 : Math.max(0, most / c.h),
      h = high(press),
      at = whole ?? (press > 0 && press < 1 ? placeFor(used, [width, height], [w, h]) : null);
    if (!at) {
      throw new Error(`no free place for a chart of ${w} x ${high(1)} texels: a full bake must pack the atlas again`);
    }
    const { x, y } = at;
    for (let row = y; row < y + h; row++) {
      used.fill(1, row * width + x, row * width + x + w);
    }
    for (const [m, i] of c.corners) {
      const from = fresh.meshes[m]?.uv ?? [],
        to = meshes[m],
        dx = num(from, 2 * i) * fresh.width - c.x,
        dy = num(from, 2 * i + 1) * fresh.height - c.y,
        [u, v] = c.turned ? [dy, dx] : [dx, dy];
      if (to) {
        to.uv[2 * i] = (x + padding + u) / width;
        to.uv[2 * i + 1] = (y + padding + v * press) / height;
        to.chart[i] = first + k;
      }
    }
  }
  return { width, height, meshes, utilization: used.reduce((n, v) => n + v, 0) / used.length };
}
