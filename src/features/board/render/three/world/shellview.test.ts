// The view over a swap of the board or the case: it stays, and follows only a case of another size.
import { describe, expect, it } from 'vitest';
import { matchView } from './shellview';

const box = ([x, y, w, h]: readonly [number, number, number, number]) => ({ x, y, w, h });
const small = { outer: box([100, 400, 1000, 600]), inner: box([120, 440, 900, 500]) };
const large = { outer: box([100, 0, 1200, 1000]), inner: box([130, 60, 1000, 900]) };
const view = { x: 600, y: -700, z: 50, yaw: 0.4, pitch: 0.1, height: 1200, fov: 26 };

describe('the view over a swap', () => {
  it('stays as it is over a case of the same size', () => {
    expect(matchView(view, small, { ...small })).toBe(view);
  });

  it('shows a larger case as it showed the old one: its middle, from the same side, as large on the screen', () => {
    const v = matchView(view, small, large);
    expect(v).toMatchObject({ x: 700, y: -500, z: 50, yaw: 0.4, pitch: 0.1, fov: 26 });
    expect(large.outer.h / v.height).toBeCloseTo(small.outer.h / view.height, 9);
  });

  it('comes back to where it was when the old case comes back', () => {
    const back = matchView(matchView(view, small, large), large, small);
    expect(back.x).toBeCloseTo(view.x, 9);
    expect(back.y).toBeCloseTo(view.y, 9);
  });

  it('keeps a close view at its scale, on the same place of the board', () => {
    const near = { ...view, height: 200 };
    expect(matchView(near, small, large)).toStrictEqual({ ...near, x: 610, y: -320 });
  });

  it('stays when the player looks at something else', () => {
    const desk = { ...view, x: -3000 };
    expect(matchView(desk, small, large)).toBe(desk);
  });
});
