import { describe, expect, it } from 'vitest';
import { coverCard, restBox } from './HudInsets';

const SCREEN = { width: 1600, height: 900, gap: 8 };
/** What a card at this place covers. */
function covered(x: number, y: number, size: [w: number, h: number]) {
  const [width, height] = size,
    next = { top: 0, right: 0, bottom: 0, left: 0 };
  const r = { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON: () => ({}) };
  coverCard(next, r, SCREEN);
  return next;
}

describe('what a card covers of the view', () => {
  it('a short card in a top corner (the tutorial card) moves nothing, and never counts the height under it', () => {
    const none = { top: 0, right: 0, bottom: 0, left: 0 };
    expect(covered(0, 90, [375, 123])).toStrictEqual(none);
    expect(covered(1225, 90, [375, 123])).toStrictEqual(none);
  });

  it('a wide card at the top covers the band above its foot', () => {
    expect(covered(0, 60, [1600, 140])).toStrictEqual({ top: 208, right: 0, bottom: 0, left: 0 });
  });

  it('a card at the bottom covers the bottom, a tall one its side', () => {
    expect(covered(400, 600, [800, 300])).toStrictEqual({ top: 0, right: 0, bottom: 308, left: 0 });
    expect(covered(1200, 70, [400, 800])).toStrictEqual({ top: 0, right: 408, bottom: 0, left: 0 });
  });

  it('the shelf counts where it stands after its slide, at every step of the slide', () => {
    const rest = { left: 260, top: 588, width: 1080, height: 218 };
    expect(restBox(rest, 'none')).toStrictEqual(rest);
    expect(restBox({ ...rest, top: 830 }, 'matrix(1, 0, 0, 1, 0, 242)')).toStrictEqual(rest);
    expect(restBox({ ...rest, left: 300 }, 'matrix(1, 0, 0, 1, 40, 0)')).toStrictEqual(rest);
  });
});
