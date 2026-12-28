import { assert, describe, expect, it } from 'vitest';
import { BoxGeometry, BufferAttribute, Color, Euler, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted, placedMerge } from './placedmerge';
import type * as placedmergeTypes from './placedmerge';

const at = (x: number, turn: number, size: number): Matrix4 =>
  new Matrix4().compose(
    new Vector3(x, 2 * x, -x),
    new Quaternion().setFromEuler(new Euler(turn, 0.3, -turn)),
    new Vector3(size, 1, 0.5),
  );
const look = (hex: number, roughness: number) => ({ color: new Color(hex), roughness, metalness: 1 - roughness });

/** By three's own copies: what the short way must give. */
const byCopies = (shapes: readonly placedmergeTypes.PlacedShape[]): threeTypes.BufferGeometry | null =>
  mergeGeometries(
    shapes.map(({ shape, at: m, paint }) => {
      const x = shape.clone().applyMatrix4(m),
        y = x.index ? x.toNonIndexed() : x;
      y.clearGroups();
      return painted(y, paint);
    }),
    false,
  );

const valuesOf = (g: threeTypes.BufferGeometry | null) => {
  assert.exists(g);
  return {
    index: g.index,
    groups: g.groups,
    attributes: Object.entries(g.attributes).map(([k, a]) => [k, a.itemSize, [...a.array]]),
  };
};

describe('shapes placed and painted as one', () => {
  const box = new BoxGeometry(2, 3, 4),
    ball = new SphereGeometry(1.5, 9, 6);

  it('are the same as by copies, with and without an index', () => {
    const shapes = [
      { shape: box, at: at(3, 0.4, 2), paint: look(0x3b_e3_ff, 0.3) },
      { shape: ball.toNonIndexed(), at: at(-7, 1.2, 0.7), paint: look(0xff_80_10, 0.8) },
      { shape: ball, at: at(0, 0, 1), paint: look(0x10_10_10, 0.5) },
    ];
    expect(valuesOf(placedMerge(shapes))).toStrictEqual(valuesOf(byCopies(shapes)));
  });

  it('leave the shapes as they were', () => {
    const was = valuesOf(box);
    placedMerge([{ shape: box, at: at(1, 1, 1), paint: look(0xff_ff_ff, 1) }]);
    expect(valuesOf(box)).toStrictEqual(was);
  });

  it('paint a shape that has paint again', () => {
    const shape = painted(box.clone(), look(0xff_ff_ff, 1)),
      shapes = [{ shape, at: at(1, 0.2, 1), paint: look(0x12_34_56, 0.2) }];
    expect(valuesOf(placedMerge(shapes))).toStrictEqual(valuesOf(byCopies(shapes)));
  });

  it('of whole numbers go by copies', () => {
    const shape = box.clone();
    shape.setAttribute('uv', new BufferAttribute(new Uint16Array(48).fill(32_768), 2, true));
    const shapes = [{ shape, at: at(1, 0.2, 1), paint: look(0x12_34_56, 0.2) }];
    expect(valuesOf(placedMerge(shapes))).toStrictEqual(valuesOf(byCopies(shapes)));
  });
});
