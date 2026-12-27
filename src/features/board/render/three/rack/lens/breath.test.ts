// The air at the two ends of the servers that are shut.
import { expect, test } from 'vitest';
import { HALF_PLAN } from '../gear/layout';
import { mm } from '../plan';
import { offState, runningState } from '../state';
import { RackBreath } from './breath';

const units = HALF_PLAN.gear.filter((g) => g.kind === 'server').map((g) => g.unit),
  reads = (b: RackBreath) => ({ seen: b.A.reduce((n, a) => n + Math.sign(a), 0), warm: new Set(b.T) });

test('goes in at the front and out at the rear of a server that runs, as warm as the game says', () => {
  const air = new RackBreath(HALF_PLAN, units.slice(0, 1));
  air.step(0.1, [{ ...runningState(1), inletC: 24, outletC: 44 }]);
  expect(reads(air).seen).toBeGreaterThan(air.cap / 2);
  expect(reads(air).warm).toStrictEqual(new Set([24, 44]));
  const z = [...air.P].filter((_, i) => i % 3 === 2);
  expect(Math.max(...z)).toBeGreaterThan(mm(HALF_PLAN.rack.rail));
  expect(Math.min(...z)).toBeLessThan(mm(HALF_PLAN.rack.rail - HALF_PLAN.rack.chassis.d));
});

test('stands still behind dead fans and at a server that is off, and has no place at one that is out of the rack', () => {
  const dead = runningState(1);
  dead.fans = dead.fans.map(() => ({ speed: 0, failed: true }));
  const air = new RackBreath(HALF_PLAN, units);
  air.step(0.1, [dead, offState()]);
  expect(reads(air).seen).toBe(0);
  expect(new RackBreath(HALF_PLAN, [null]).cap).toBe(0);
});
