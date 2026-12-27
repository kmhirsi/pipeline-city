import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { roomGeo } from '../../shell/room';
import { NO_RACKS } from '../backwall/backwall';
import { RACK_PLACE } from '../backwall/plan';
import { FLOOR_Y, FRONT_Z, RUG } from '../roomplan';
import { shadesOf } from './shapes';
import { ShadeSheets } from './sheets';

const { x1 } = roomGeo().desk,
  names = (r: Parameters<typeof shadesOf>[0]): string[] => shadesOf(r, x1).map((s) => s.shape);

/** The corners of sheet `k` in the world, as their least and most of each axis. */
function reach(sheets: ShadeSheets, k: number): { lo: Vector3; hi: Vector3 } {
  const m = new Matrix4(),
    lo = new Vector3(Infinity, Infinity, Infinity),
    hi = lo.clone().negate();
  sheets.mesh.getMatrixAt(k, m);
  for (const c of [0, 1, 2, 3]) {
    const p = new Vector3(c & 1, c >> 1, 0).applyMatrix4(m);
    lo.min(p);
    hi.max(p);
  }
  return { lo, hi };
}

describe('the shade sheets', () => {
  it('follow what stands in the room', () => {
    expect(names(NO_RACKS)).toStrictEqual(['drawers', 'fig', 'cabinet']);
    expect(names({ half: true, full: false })).toStrictEqual(['half', 'fig', 'cabinet']);
    expect(names({ half: true, full: true })).toStrictEqual(['half', 'fig', 'full']);
    const sheets = new ShadeSheets();
    sheets.set(shadesOf(NO_RACKS, x1));
    // (the drawer unit has the glass behind it: a sheet on the floor alone)
    expect(sheets.mesh.count).toBe(5);
    sheets.set([]);
    expect(sheets.mesh.count).toBe(0);
  });

  it('lay the full rack its shade on the floor before the wall and on the wall behind it', () => {
    const sheets = new ShadeSheets();
    sheets.set([{ shape: 'full', x: RACK_PLACE.x, z: RACK_PLACE.z, turn: RACK_PLACE.turn }]);
    const floor = reach(sheets, 0),
      wall = reach(sheets, 1);
    expect(floor.hi.z).toBeCloseTo(FRONT_Z, 0);
    expect(floor.lo.z).toBeLessThan(RACK_PLACE.z - RACK_PLACE.d);
    // (it reaches the rug: it lies over its pile)
    expect(floor.lo.y).toBeGreaterThan(RUG.h - FLOOR_Y);
    expect(wall.lo.z).toBeCloseTo(wall.hi.z, 3);
    expect(FRONT_Z - wall.lo.z).toBeGreaterThan(100);
    expect(FRONT_Z - wall.lo.z).toBeLessThan(200);
    expect(wall.lo.y).toBeCloseTo(-FLOOR_Y, 0);
    expect(wall.hi.y).toBeGreaterThan(RACK_PLACE.h - FLOOR_Y);
  });
});
