// The room's rug, painted from the room's stream (`rnd`).
import { paint } from '@/core/render/three/geometry';
import { RUG_LINE, RUG_WOOL } from '../palette';
import { reseed, rnd, seedNow } from './seed';
import type { Texture } from './types';

/**
 * A flat-woven wool rug: charcoal, a faint weave of light and dark rows, a thin quiet line inside a plain edge; a fleck of pile (its bump too).
 * One quiet field: the weave and the line stay well under the floor's grain and the bed's cloth.
 */
function rugTex(): Texture | null {
  return paint({ w: 1024, h: 768 }, (c, w, h) => {
    c.fillStyle = RUG_WOOL;
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) {
      for (let y = 0; y < h; y += 6) {
        c.fillStyle = (Math.floor(x / 12) + Math.floor(y / 6)) % 2 ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.03)';
        c.fillRect(x, y, 12, 3);
      }
    }
    for (let k = 0; k < 14_000; k++) {
      c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.03 + rnd() * 0.05})` : `rgba(0,0,0,${0.05 + rnd() * 0.08})`;
      c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    const m = 54;
    c.globalAlpha = 0.35;
    c.strokeStyle = RUG_LINE;
    c.lineWidth = 2;
    c.strokeRect(m, m, w - 2 * m, h - 2 * m);
    c.globalAlpha = 1;
  });
}

/** The rug's map, painted: always the same flecks (its own seed). The texture bake runs it (`room-rug`, `tools/bake/textures.mjs`). */
export function rugMap(): Texture | null {
  const keep = seedNow();
  reseed(9311);
  const map = rugTex();
  reseed(keep);
  return map;
}
