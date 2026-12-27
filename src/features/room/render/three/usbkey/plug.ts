// The keys' connector, the same on each form (`dims.ts` `PLUG`): a folded steel shell with its two square holes above and below, hollow, and in it the
// plastic tongue with its four gold contacts on the underside, as a port's own tongue wants them. It ends in the open, so a look into it shows both.
import { FACE, PLUG, TIP } from './dims';
import { rounded, slot, wall } from './pieces';
import { GRAIN } from './cells';
import type { Kit, Look } from './types';

const STEEL: Look = { c: '#c3c5cb', rough: 0.26, metal: 0.92, cell: GRAIN.brushed },
  TONGUE: Look = { c: '#16181d', rough: 0.55, metal: 0 },
  CONTACT: Look = { c: '#d4af5f', rough: 0.24, metal: 1 };

/** The sheet's thickness, how round its long edges are, and its holes: their half side, their middle along the key and across it. */
const T = 8,
  ROUND = 16,
  HOLE = { r: 25, x: FACE + 118, y: 64 };

/** The tongue: how far short of the tip it ends, its faces, half its width; the contacts' middles and half their width (USB: two and two). */
const REST = 14,
  IN = { z0: 5, z1: 42, y: 112 },
  PINS = { y: [-81, -23, 23, 81], w: 11.5 };

/** One long side of the shell: a strip bent round from the upper sheet to the lower one, its outer face and its inner one. */
function side(k: Kit, way: 1 | -1): void {
  const n = k.n(4),
    row = (r: number, out: 1 | -1): { y: number; z: number; ny: number; nz: number }[] =>
      [1, -1].flatMap((up) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const t = ((up > 0 ? n - i : i) / n) * (Math.PI / 2),
            [c, s] = [Math.cos(t), Math.sin(t) * up];
          return {
            y: way * (PLUG.y - ROUND + r * c),
            z: up * (PLUG.z - ROUND) + r * s,
            ny: way * out * c,
            nz: out * s,
          };
        }),
      );
  for (const [r, out] of [
    [ROUND, 1],
    [ROUND - T, -1],
  ] as const) {
    const ids = row(r, out).map((p) => [FACE, TIP].map((x) => k.put([x, p.y, p.z], [0, p.ny, p.nz], [x, p.y])));
    strip(k, ids, way * out > 0);
  }
  // the cut edge at the mouth
  const edge = row(ROUND, 1).map((p, i) => {
    const q = row(ROUND - T, 1)[i] ?? p;
    return [k.put([TIP, q.y, q.z], [1, 0, 0], [TIP, q.y]), k.put([TIP, p.y, p.z], [1, 0, 0], [TIP, p.y])];
  });
  strip(k, edge, way < 0);
}

/** Quads between pairs of corners. */
function strip(k: Kit, pairs: readonly (readonly number[])[], flip: boolean): void {
  for (const [i, [a = 0, b = 0]] of pairs.slice(0, -1).entries()) {
    const [c = 0, d = 0] = pairs[i + 1] ?? [];
    if (flip) {
      k.tri(a, d, b);
      k.tri(a, c, d);
    } else {
      k.tri(a, b, d);
      k.tri(a, d, c);
    }
  }
}

export function plug(k: Kit): void {
  k.frame().of(STEEL);
  if (!k.fine) {
    k.cushion(
      [rounded({ x0: FACE - 6, x1: TIP, y0: -PLUG.y, y1: PLUG.y }, [2, 2], 1)],
      wall([-PLUG.z, PLUG.z], [10, 1]),
    );
    return;
  }
  const flat = PLUG.y - ROUND,
    { r, x, y } = HOLE,
    sheet = rounded({ x0: FACE - 6, x1: TIP, y0: -flat, y1: flat }, [0.5, 0.5], 1),
    holes = [-y, y].map((at) => slot({ x0: x - r, x1: x + r, y0: at - r, y1: at + r }));
  for (const z of [-PLUG.z, PLUG.z - T]) {
    k.cushion(
      [sheet, ...holes],
      [
        [0, z],
        [0, z + T],
      ],
    );
  }
  side(k, 1);
  side(k, -1);
  // (the fold's seam, along the middle of the lower sheet)
  k.of({ ...STEEL, c: '#4a4d55' }).box({ x0: FACE, x1: TIP, y0: -1.5, y1: 1.5 }, [-PLUG.z - 0.6, -PLUG.z + 1]);
  k.of(TONGUE).cushion(
    [rounded({ x0: FACE - 6, x1: TIP - REST, y0: -IN.y, y1: IN.y }, [2, 8], 2)],
    wall([IN.z0, IN.z1], [5, 1]),
  );
  // (the back of the hollow)
  k.box({ x0: FACE - 6, x1: FACE + 2, y0: -flat - 6, y1: flat + 6 }, [-PLUG.z + T, PLUG.z - T]);
  k.of(CONTACT);
  for (const [i, at] of PINS.y.entries()) {
    // (the outer two, for the power, reach further out: they touch first)
    const x1 = TIP - REST - (i === 0 || i === 3 ? 12 : 40);
    k.box({ x0: FACE + 30, x1, y0: at - PINS.w, y1: at + PINS.w }, [IN.z0 - 3, IN.z0 + 1]);
  }
}
