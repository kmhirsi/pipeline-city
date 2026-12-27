// HANABI, the fastest processors and cards, hot and hungry (docs/BRAND_CHOICE.md: a proposal).
import { TAU, at, circle, fill, poly } from './kit';
import type * as kitTypes from './kit';

const CX = 0.45,
  CY = 0.43;
const RAYS = 10;

/** One spark: a drop that starts as a point at radius `from` and ends round at `to`, `w` its half width there. */
function spark(c: kitTypes.Ctx, a: number, { from, to, w }: { from: number; to: number; w: number }) {
  const p = (r: number, off: number): [number, number] => {
    const [x, y] = at({ cx: CX, cy: CY, r, a });
    return [x - Math.sin(a) * off, y + Math.cos(a) * off];
  };
  c.moveTo(...p(from, 0));
  c.lineTo(...p(to - w, w));
  c.arc(...p(to - w, 0), w, a + Math.PI / 2, a - Math.PI / 2, true);
  c.closePath();
}

export const hanabi: kitTypes.Brand = {
  id: 'hanabi',
  word: 'HANABI',
  makes: 'the fastest processors and cards',
  idea: 'a firework at its height, the trail of its climb under it',
  colors: { accent: '#c0793a', light: '#e2eaff', dark: '#1d1e22', plate: '#04060f', body: '#1d1e22', trim: '#c0793a' },
  type: { s: 0.15, round: 0.2, wide: 1.12, slant: 0.12, track: 0.12 },
  aspect: 0.9,
  lockup: { cap: 0.46, gap: 0.28 },
  mark: (c, ink, acc) => {
    for (let k = 0; k < RAYS; k++) {
      const a = Math.PI / 2 + ((k + 0.5) * TAU) / RAYS;
      spark(c, a, { from: 0.15, to: 0.43, w: 0.052 });
      fill(c, ink);
    }
    circle(c, { x: CX, y: CY, r: 0.1 });
    fill(c, acc);
    // the trail
    poly(c, [CX - 0.028, 0.62, CX + 0.028, 0.62, CX + 0.008, 1, CX - 0.008, 1]);
    fill(c, acc);
  },
};
