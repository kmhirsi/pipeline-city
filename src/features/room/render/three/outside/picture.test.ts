import { assert, describe, expect, it } from 'vitest';
import { CityPicture, GROW } from './picture';

describe("the city picture's target", () => {
  it('does not copy its depth out of the samples: that holds the driver, and the alpha has it (`away.ts`)', () => {
    const t = new CityPicture().fit({ rw: 900, rh: 600, ss: 2, ms: 2 });
    expect(t.depthTexture).toBeNull();
    expect(t.resolveDepthBuffer).toBe(false);
    expect(t.depthBuffer).toBe(true);
    expect(t.samples).toBe(2);
  });

  it('holds the picture, and its sides are whole steps', () => {
    const t = new CityPicture().fit({ rw: 900, rh: 600, ss: 2, ms: 2 });
    expect(t.width).toBeGreaterThanOrEqual(900);
    expect(t.height).toBeGreaterThanOrEqual(600);
    expect(t.width % GROW).toBe(0);
    expect(t.height % GROW).toBe(0);
    expect(t.width - 900).toBeLessThan(GROW);
  });

  it('keeps one target while a zoom widens the box a few pixels each frame', () => {
    const p = new CityPicture();
    const made = new Set([p.fit({ rw: 1030, rh: 530, ss: 2, ms: 2 })]);
    for (let i = 1; i <= 100; i++) {
      made.add(p.fit({ rw: 1030 + i * 4, rh: 530 + i * 2, ss: 2, ms: 2 }));
    }
    // 400 px of growth: at most one step each way, not a hundred targets
    expect(made.size).toBeLessThanOrEqual(3);
  });

  it('only grows within one scale, and takes a new size with a new scale', () => {
    const p = new CityPicture();
    const big = p.fit({ rw: 2000, rh: 1200, ss: 2, ms: 2 });
    expect(p.fit({ rw: 800, rh: 400, ss: 2, ms: 2 })).toBe(big);
    const tall = p.fit({ rw: 800, rh: 1400, ss: 2, ms: 2 });
    expect(tall.width).toBe(big.width);
    expect(tall.height).toBeGreaterThanOrEqual(1400);
    const flat = p.fit({ rw: 400, rh: 200, ss: 1, ms: 2 });
    expect(flat.width).toBe(Math.ceil(400 / GROW) * GROW);
    expect(flat.height).toBe(Math.ceil(200 / GROW) * GROW);
  });

  it('draws the next picture under the last one: into the same samples, or without samples into two targets in turn', () => {
    const p = new CityPicture(),
      size = { rw: 800, rh: 400, ss: 2, ms: 2 },
      bare = { ...size, ms: 0 };
    expect(p.under(size)).toBeNull();
    const a = p.fit(size);
    expect(p.under(size)).toBe(a);
    expect(p.under({ ...size, rw: 4000 })).toBeNull();
    expect(p.under(bare)).toBeNull();
    const b = p.fit(bare),
      c = p.under(bare);
    expect(c).not.toBe(b);
    expect(p.target).toBe(b);
    assert.exists(c);
    p.finish(c);
    expect(p.target).toBe(c);
    expect(p.under(bare)).toBe(b);
  });

  it('has room for the margin of a moving eye, also when the picture alone fills whole steps', () => {
    const p = new CityPicture(),
      size = { rw: 4 * GROW, rh: 2 * GROW, ss: 2, ms: 2 };
    p.fit(size, 128);
    expect(p.under({ ...size, rw: size.rw + 128, rh: size.rh + 128 })).toBe(p.target);
  });

  it('makes a new target when the samples change', () => {
    const p = new CityPicture();
    const a = p.fit({ rw: 800, rh: 400, ss: 2, ms: 2 });
    const b = p.fit({ rw: 800, rh: 400, ss: 2, ms: 0 });
    expect(b).not.toBe(a);
    expect(b.samples).toBe(0);
  });
});
