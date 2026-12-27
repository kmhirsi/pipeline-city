// A server's supplies and its rack's gear follow the room's power (`rackpower.ts`).
import { afterEach, expect, test } from 'vitest';
import { snapshot } from '@/app/store';
import { machineAccount, roomAccount } from '@/core/ui/testdata.fleet';
import { snap } from '@/core/ui/testdata';
import { gearState } from '../rack/gearstate';
import { offState, runningState } from '../rack/state';
import { powerOf, stateOf } from './rackpower';

const STATES = { offState, runningState };

afterEach(() => {
  snapshot.value = null;
});

test('shares what a server takes over the supplies that have power', () => {
  const m = machineAccount({ kind: 'server', wallW: 300 }),
    watts = (dead: boolean): number[] =>
      stateOf(m, { strips: { a: { amps: 0, tripped: dead }, b: { amps: 2, tripped: false } } }, STATES).supplies.map(
        (s) => s.watts,
      );
  expect(watts(false)).toStrictEqual([150, 150]);
  expect(watts(true)).toStrictEqual([0, 300]);
});

test('leaves the controller of a server that is off on, until no cord has power', () => {
  const m = machineAccount({ kind: 'server', powered: false }),
    dead = { amps: 0, tripped: true };
  expect(stateOf(m, {}, STATES).power).toBe('standby');
  expect(stateOf(m, { strips: { a: dead, b: dead } }, STATES).power).toBe('off');
});

test("puts the game's battery and its strips on the gear", () => {
  const site = roomAccount();
  site.power.strips.half = { a: { amps: 3.14, dark: false }, b: { amps: 0, dark: true } };
  snapshot.value = { ...snap(), site };
  const s = gearState([runningState()], false, powerOf('half'));
  expect(s.strips).toStrictEqual({ a: { amps: 3.1, tripped: false }, b: { amps: 0, tripped: true } });
  expect(s.battery.mode).toBe('line');
});
