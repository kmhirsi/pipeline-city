// A PC that stands with no machine shows what its machine would.
import { assert, describe, expect, it } from 'vitest';
import { Box3, Color, Group, Vector3 } from 'three';
import { snap } from '@/core/ui/testdata';
import { spotAt } from '../world/places';
import type { Machine3D } from '../machine3d';
import { Husk, isHusk } from './husk';
import { newRow } from './model';

const isMachine = (x: unknown): x is Machine3D => typeof x === 'object' && x !== null && 'root' in x;

/** A machine that runs, as a husk reads it. */
function machine(): Machine3D {
  const rotor = new Group();
  rotor.rotation.z = -2;
  const m: unknown = {
    root: new Group(),
    spot: spotAt('b-mid', null),
    caseBox: new Box3(new Vector3(), new Vector3(1, 2, 3)),
    rest: new Map(),
    accent: new Color(1, 0, 0),
    caseRgb: true,
    button: { on: 1, err: 0 },
    fans: [{ speed: 0.5, needs: null, rotor }],
  };
  assert(isMachine(m));
  return m;
}
const on = snap({ boardTier: 2, caseTier: 2 }),
  running = { ...on, powered: true };

describe('a PC with no machine', () => {
  it('goes on from where its machine was', () => {
    const h = new Husk(machine()),
      row = newRow();
    h.fill(row, 1);
    expect([row.on, row.fans, row.angle]).toStrictEqual([1, 0.5, -2]);
    expect(row.glow.r).toBeGreaterThan(0);
    expect(isHusk(h)).toBe(true);
    expect(h.root.position.z).toBe(spotAt('b-mid', null).at.z);
  });

  it('turns its fans while it runs, and goes dark when it is off', () => {
    const h = new Husk(machine()),
      row = newRow();
    h.frame(running, { dt: 5 });
    h.fill(row, 1);
    expect(row.fans).toBeGreaterThan(0.9);
    expect(row.on).toBe(1);
    h.frame({ ...on, powered: false }, { dt: 30 });
    h.fill(row, 1);
    expect(row.on).toBe(0);
    expect(row.fans).toBeLessThan(0.01);
    expect(row.glow.r).toBe(0);
  });
});
