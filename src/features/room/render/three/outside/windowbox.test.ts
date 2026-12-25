import { assert, expect, test } from 'vitest';
import { cropOf, growCrop } from './windowbox';

test("the window's crop stays in the frame; grown for a moving eye it may pass the frame's edge", () => {
  const box = { x0: -1, y0: -0.5, x1: 0, y1: 0.5, nearest: 1, behind: false },
    crop = cropOf(box, { fw: 800, fh: 400, moved: true });
  expect(crop).toStrictEqual({ rx: 0, rr: 402, ry: 98, rb: 302 });
  assert.exists(crop);
  expect(growCrop(crop, 8)).toStrictEqual({ rx: -8, rr: 410, ry: 90, rb: 310 });
});
