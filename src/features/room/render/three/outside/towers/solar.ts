// The solar panels on a roof (`roof.ts` calls it after the bulkhead): fields of rows, each row a line of whole modules tilted to the south on
// a dark frame. The shader draws the modules, their frames and their cells (`shaderRoof.ts`): a row is one quad.
import { Kind } from './basics';
import type { Roof } from './roofing';
import type { Rect, V3 } from './types';

/** A module's width along its row; a row's depth on the roof and its rise (a tilt of 25 degrees); its low edge over the roof; the way between two rows (m). */
const MODULE = 1,
  DEP = 1.55,
  RISE = 0.72,
  FOOT = 0.24,
  WAY = 1.05;

/** A field of solar panels in the rect r: rows of whole modules, tilted to the south (+z, the window's side) on dark frames. */
function field({ m, y, b }: Roof, r: Rect): void {
  const l = Math.hypot(DEP, RISE),
    n: V3 = [0, DEP / l, RISE / l],
    w = Math.max(1, Math.floor((r.x1 - r.x0) / MODULE)) * MODULE,
    x0 = (r.x0 + r.x1 - w) / 2,
    x1 = x0 + w;
  for (let { z1 } = r; z1 - DEP >= r.z0; z1 -= DEP + WAY) {
    const z0 = z1 - DEP;
    m.set(0x40_44_4a, Kind.Plain).box({ x0: x0 + 0.1, x1: x1 - 0.1, z0: z0 + 0.1, z1: z1 - 0.1 }, [
      y,
      y + FOOT + RISE * 0.4,
    ]);
    m.set(0, Kind.Solar, { seed: b.seed % 991, look: [MODULE, l, 0, 0] }).quad(
      [
        [x0, y + FOOT, z1],
        [x1, y + FOOT, z1],
        [x1, y + FOOT + RISE, z0],
        [x0, y + FOOT + RISE, z0],
      ],
      n,
      [
        [0, 0],
        [w, 0],
        [w, l],
        [0, l],
      ],
    );
  }
}

/** Fields of solar panels, on few roofs (about one in ten): most are a new building's large roof, an old roof of brick or stone has them rarely. */
export function solarFields(roof: Roof): void {
  const { w, d, large, old, rand, place } = roof,
    modern = large > 1 ? 0.26 : 0.1;
  if (rand() >= (old ? 0.03 : modern)) {
    return;
  }
  for (let i = 0, n = 1 + Math.min(1, large); i < n; i++) {
    const q = place(Math.min(w - 3, 7 + rand() * 16), Math.min(d - 3, 6 + rand() * 12));
    if (q) {
      field(roof, q);
    }
  }
}
