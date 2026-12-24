// A roof's lamps on its faces (`roof.ts` lists them): a vertex holds two (`Mass.lamps`), so each face of the roof and of what stands on it
// takes the two lamps nearest to it. A quad's two triangles have one box, so they take the same two; the roof's floor is made in tiles (`parapet.ts`),
// so each part of it has its own.
import { Kind } from './basics';
import type { Mass } from './mass';
import { LAMP_REACH } from './shaderLib';
import type { Lamp, RoofLamps, V3 } from './types';

const NONE: V3 = [0, 0, 0];
/** The kinds a roof's lamps light (the shader's `FRAG_ROOF_LAMPS`). */
const LIT: ReadonlySet<number> = new Set([Kind.Roof, Kind.Plain, Kind.Solar, Kind.Grille]);

/** The square of how far the point p is from the box between lo and hi along axis k. */
function off(p: number, lo: number, hi: number): number {
  const d = Math.max(lo - p, 0, p - hi);
  return d * d;
}

/** The two of `lamps` nearest to the triangle at vertex i of `pos` (to its box), within their reach. */
function nearest(pos: Float32Array, i: number, lamps: readonly Lamp[]): RoofLamps {
  const at = (k: number): readonly [number, number, number] => [
      pos[i + k] ?? 0,
      pos[i + 3 + k] ?? 0,
      pos[i + 6 + k] ?? 0,
    ],
    box = [at(0), at(1), at(2)].map((c) => [Math.min(...c), Math.max(...c)] as const);
  let first: Lamp | undefined, second: Lamp | undefined;
  let d1 = LAMP_REACH * LAMP_REACH,
    d2 = d1;
  for (const l of lamps) {
    const d = box.reduce((sum, [lo, hi], k) => sum + off(l.p[k] ?? 0, lo, hi), 0);
    if (d < d1) {
      [second, d2, first, d1] = [first, d1, l, d];
    } else if (d < d2) {
      [second, d2] = [l, d];
    }
  }
  return { a: first?.p ?? NONE, b: second?.p ?? NONE, lights: [first?.light ?? 0, second?.light ?? 0] };
}

/** Give each face made since vertex `from` the two of the roof's lamps nearest to it. */
export function relight(m: Mass, from: number, lamps: readonly Lamp[] = []): void {
  if (lamps.length === 0) {
    return;
  }
  const pos = m.positions;
  for (let i = from; i + 2 < m.vertices; i += 3) {
    if (LIT.has(m.kindOf(i))) {
      const two = nearest(pos, 3 * i, lamps);
      m.relit(i, two);
      m.relit(i + 1, two);
      m.relit(i + 2, two);
    }
  }
}
