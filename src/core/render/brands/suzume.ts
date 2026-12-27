// SUZUME, frugal processors and cards with many small cores (docs/BRAND_CHOICE.md: a proposal).
import { fill } from './kit';
import type * as kitTypes from './kit';

/** One sparrow in flight, its beak at (x, y), `s` wide: two swept wings and a short tail. */
function sparrow(c: kitTypes.Ctx, { x, y, s }: { x: number; y: number; s: number }) {
  const p = (u: number, v: number): [number, number] => [x + u * s, y + v * s];
  c.moveTo(...p(0, 0));
  c.quadraticCurveTo(...p(0.12, 0.16), ...p(0.5, 0.3));
  c.quadraticCurveTo(...p(0.26, 0.36), ...p(0.13, 0.42));
  c.lineTo(...p(0.16, 0.78));
  c.lineTo(...p(0, 0.62));
  c.lineTo(...p(-0.16, 0.78));
  c.lineTo(...p(-0.13, 0.42));
  c.quadraticCurveTo(...p(-0.26, 0.36), ...p(-0.5, 0.3));
  c.quadraticCurveTo(...p(-0.12, 0.16), ...p(0, 0));
  c.closePath();
}

export const suzume: kitTypes.Brand = {
  id: 'suzume',
  word: 'suzume',
  makes: 'frugal processors and cards',
  idea: 'three sparrows in a line: many small ones, one leads',
  colors: { accent: '#e2eaff', light: '#959aa3', dark: '#2a2d32', plate: '#131518', body: '#959aa3', trim: '#b9babf' },
  type: { s: 0.13, round: 1, wide: 1.02, slant: 0, track: 0.12, xh: 0.72, ends: 'soft' },
  aspect: 1.28,
  lockup: { cap: 0.6, gap: 0.3 },
  mark: (c, ink, acc) => {
    sparrow(c, { x: 0.25, y: 0.58, s: 0.5 });
    fill(c, ink);
    sparrow(c, { x: 0.61, y: 0.31, s: 0.5 });
    fill(c, ink);
    sparrow(c, { x: 1, y: 0.02, s: 0.56 });
    fill(c, acc);
  },
};
