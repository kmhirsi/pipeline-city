// KAME, parts that last: drives, towers, fans and supplies (docs/BRAND_CHOICE.md: a proposal).
import { TAU, at, circle, fill, knock, poly } from './kit';
import type * as kitTypes from './kit';

const CX = 0.45,
  CY = 0.57;

/** The points of a six-sided scute of radius `r`, a corner up. */
const scute = (r: number): number[] =>
  Array.from({ length: 6 }, (_, k) => at({ cx: CX, cy: CY, r, a: -Math.PI / 2 + (k * TAU) / 6 })).flat();

export const kame: kitTypes.Brand = {
  id: 'kame',
  word: 'KAME',
  makes: 'drives, towers, fans and supplies that last',
  idea: 'a tortoise from above: its shell in plates, the middle one gold',
  colors: { accent: '#d4af5f', light: '#b9babf', dark: '#1d1e22', plate: '#1d1e22', body: '#4e5360', trim: '#d4af5f' },
  type: { s: 0.2, round: 0.25, wide: 1.06, slant: 0, track: 0.1 },
  aspect: 0.9,
  lockup: { cap: 0.46, gap: 0.3 },
  mark: (c, ink, acc) => {
    // the head and the four feet, then the shell over them with a gap round it
    circle(c, { x: CX, y: 0.1, r: 0.1 });
    fill(c, ink);
    for (const [x, y] of [
      [0.1, 0.27],
      [0.8, 0.27],
      [0.13, 0.9],
      [0.77, 0.9],
    ] as const) {
      circle(c, { x, y, r: 0.09 });
      fill(c, ink);
    }
    const shell = () => {
      c.ellipse(CX, CY, 0.36, 0.41, 0, 0, TAU);
    };
    knock(c, () => {
      shell();
      c.fill();
      c.lineWidth = 0.09;
      c.stroke();
    });
    shell();
    fill(c, ink);
    knock(c, () => {
      poly(c, scute(0.24));
      c.fill();
      c.lineWidth = 0.055;
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI / 2 + (k * TAU) / 6;
        c.moveTo(...at({ cx: CX, cy: CY, r: 0.2, a }));
        c.lineTo(...at({ cx: CX, cy: CY, r: 0.5, a }));
      }
      c.stroke();
    });
    poly(c, scute(0.175));
    fill(c, acc);
  },
};
