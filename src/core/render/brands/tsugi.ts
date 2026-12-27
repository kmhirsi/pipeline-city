// tsugi, second-hand parts, tested and sold on (docs/BRAND_CHOICE.md).
import { TAU, circle, fill, knock } from './kit';
import type * as kitTypes from './kit';

const CX = 0.48,
  CY = 0.5,
  R = 0.48;

/** The three cracks of the plate, from one point to its rim. */
const SEAM: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.62, -0.02],
    [0.55, 0.2],
    [0.63, 0.33],
    [0.47, 0.52],
  ],
  [
    [0.47, 0.52],
    [0.3, 0.5],
    [0.17, 0.62],
    [-0.04, 0.6],
  ],
  [
    [0.47, 0.52],
    [0.58, 0.68],
    [0.54, 0.82],
    [0.64, 1.02],
  ],
];

const cracks = (c: kitTypes.Ctx): void => {
  for (const line of SEAM) {
    for (const [k, [x, y]] of line.entries()) {
      if (k === 0) {
        c.moveTo(x, y);
      } else {
        c.lineTo(x, y);
      }
    }
  }
};

export const tsugi: kitTypes.Brand = {
  id: 'tsugi',
  word: 'tsugi',
  makes: 'second-hand parts, tested and sold on',
  idea: 'a broken plate that was mended: the seam is what you see',
  colors: { accent: '#7fb8a4', light: '#b9babf', dark: '#1f2624', plate: '#141a18', body: '#4a524f', trim: '#7fb8a4' },
  type: { s: 0.15, round: 0.6, wide: 1, slant: 0, track: 0.08, xh: 0.72, ends: 'soft' },
  aspect: 0.96,
  lockup: { cap: 0.6, gap: 0.3 },
  mark: (c, ink, acc) => {
    circle(c, { x: CX, y: CY, r: R });
    fill(c, ink);
    knock(c, () => {
      c.lineWidth = 0.17;
      c.lineJoin = 'miter';
      cracks(c);
      c.stroke();
    });
    c.save();
    c.beginPath();
    c.arc(CX, CY, R, 0, TAU);
    c.clip();
    c.beginPath();
    c.lineWidth = 0.075;
    c.strokeStyle = acc;
    c.lineJoin = 'miter';
    cracks(c);
    c.stroke();
    c.restore();
    c.beginPath();
  },
};
