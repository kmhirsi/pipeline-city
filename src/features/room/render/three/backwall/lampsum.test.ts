import { afterEach, describe, expect, it } from 'vitest';
import { Color, Vector3 } from 'three';
import { CEIL_Y } from '../roomplan';
import { RACK_LAMP_LIGHT, WALL_LAMP, WALL_LAMP_LIGHT } from './lamplit';
import { addLamps } from './lampsum';
import { RACK_LAMP } from './plan';

afterEach(() => {
  RACK_LAMP_LIGHT.value.setRGB(0, 0, 0);
  WALL_LAMP_LIGHT.value.setRGB(0, 0, 0);
});
const on = (at: Vector3, n: Vector3): number => {
  const c = new Color(0, 0, 0);
  addLamps(c, at, n);
  return c.r;
};

describe("the back wall's lamps on a flat, worked out on the page", () => {
  it('gives the light of the rack lamp to what looks at it, by the distance squared', () => {
    RACK_LAMP_LIGHT.value.setRGB(1e8, 0, 0);
    const lamp = new Vector3(RACK_LAMP.x, -CEIL_Y, RACK_LAMP.z),
      aim = new Vector3(RACK_LAMP.aim.x, -RACK_LAMP.aim.y, RACK_LAMP.aim.z).sub(lamp).normalize(),
      back = aim.clone().negate(),
      at = (d: number): Vector3 => lamp.clone().addScaledVector(aim, d);
    expect(on(at(10_000), back)).toBeCloseTo(1, 5);
    expect(on(at(20_000), back)).toBeCloseTo(0.25, 5);
    expect(on(at(10_000), aim)).toBe(0);
  });

  it("gives the wall lamp's light by the wall alone", () => {
    WALL_LAMP_LIGHT.value.setRGB(1e8, 0, 0);
    const { x, y, z } = WALL_LAMP,
      up = new Vector3(0, 1, 0);
    expect(on(new Vector3(x, y - 20_000, z), up)).toBeGreaterThan(0);
    expect(on(new Vector3(x, y - 20_000, 10_000), up)).toBe(0);
  });
});
