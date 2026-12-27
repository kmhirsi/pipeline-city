// HIROBA, boards with more places for big cards (docs/BRAND_CHOICE.md).
import { fill, poly } from './kit';
import type * as kitTypes from './kit';

/** The houses round the square: one in each corner, as an angle that leaves the streets open. `sx` and `sy` say which corner. */
const CORNERS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];
const REACH = 0.4,
  DEEP = 0.17,
  SQUARE = 0.2;

export const hiroba: kitTypes.Brand = {
  id: 'hiroba',
  word: 'HIROBA',
  makes: 'boards with room to grow',
  idea: 'a town square from above: a house at each corner, the open place lit',
  colors: { accent: '#d2c3a5', light: '#ece6d8', dark: '#25211d', plate: '#1a1714', body: '#25211d', trim: '#d2c3a5' },
  type: { s: 0.14, round: 0.12, wide: 1.16, slant: 0, track: 0.16 },
  aspect: 1,
  lockup: { cap: 0.48, gap: 0.32 },
  mark: (c, ink, acc) => {
    for (const [sx, sy] of CORNERS) {
      const x = (v: number): number => sx + v * (1 - 2 * sx),
        y = (v: number): number => sy + v * (1 - 2 * sy);
      poly(c, [x(0), y(0), x(REACH), y(0), x(REACH), y(DEEP), x(DEEP), y(DEEP), x(DEEP), y(REACH), x(0), y(REACH)]);
      fill(c, ink);
    }
    // (the place, a square on its point, so that the four streets lead to it)
    poly(c, [0.5, 0.5 - SQUARE, 0.5 + SQUARE, 0.5, 0.5, 0.5 + SQUARE, 0.5 - SQUARE, 0.5]);
    fill(c, acc);
  },
};
