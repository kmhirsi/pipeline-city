// A server's supplies and its rack's gear follow the room's power (`rackpower.ts`).
import { afterEach, expect, test } from 'vitest';
import { snapshot } from '@/app/store';
import { must } from '@/core/render/must';
import { machineAccount, roomAccount } from '@/core/ui/testdata.fleet';
import { snap } from '@/core/ui/testdata';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { switchState } from '../rack/gear/state';
import { UPLINK, WIRED, gearState, portsOf } from '../rack/gearstate';
import { offState, runningState } from '../rack/state';
import { powerOf, stateOf, switchOf } from './rackpower';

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

const care = (bad: string): NonNullable<MachineSummary['care']> => ({ bad, fan: 0.6, inC: 24, outC: 36, hotC: 60 });

test('shows the parts that wear out and the ones that are dead, and the air', () => {
  const m = machineAccount({ kind: 'server', care: care('fan-bay1=worn fan-bay2=dead drive-bay3=dead psu-bay0=worn') }),
    s = stateOf(m, {}, STATES);
  expect(s.fans.slice(0, 3).map((f) => [f.failed, f.worn, f.speed])).toStrictEqual([
    [false, false, 0.6],
    [false, true, 0.35],
    [true, false, 0],
  ]);
  expect(s.drives.map((d) => d.failed).indexOf(true)).toBe(3);
  expect(s.supplies.map((p) => p.worn)).toStrictEqual([true, false]);
  expect([s.inletC, s.outletC, s.cpus[0]?.tempC]).toStrictEqual([24, 36, 60]);
});

test('takes nothing from a dead supply', () => {
  const m = machineAccount({ kind: 'server', wallW: 300, care: care('psu-bay0=dead') });
  expect(stateOf(m, {}, STATES).supplies.map((p) => p.watts)).toStrictEqual([0, 300]);
});

const warns = (kind: 'fault' | 'link'): boolean | undefined =>
  stateOf(machineAccount({ kind: 'server', warnings: [{ kind, text: '' }] }), {}, STATES).fault;

test('blinks for a fault of the server itself, not for its network', () => {
  expect([warns('fault'), warns('link')]).toStrictEqual([true, false]);
});

const port = (over: object) => ({ up: true, busy: 0, ...over });

test('lights the ports of the switch where the leads of the servers end', () => {
  const rackNet = {
    switches: [
      {
        rack: 'half',
        on: true,
        links: 1,
        down: 0.2,
        up: 0.7,
        ports: [
          port({}),
          port({ busy: 0.5, machine: 9 }),
          port({ machine: 9, managed: true }),
          port({ up: false, machine: 8 }),
        ],
      },
    ],
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the lamps read only these fields of the rack's network
  snapshot.value = { ...snap(), rackNet } as unknown as Snapshot;
  // (the server 9 is the second one from the foot)
  const sw = must(switchOf('half', [8, 9], { UPLINK, WIRED, portsOf, switchState }).switch, 'the switch'),
    [lan, second, managed] = portsOf(1);
  expect(sw.ports[UPLINK]).toMatchObject({ up: true, busy: 0.7 });
  expect(sw.ports[lan]).toMatchObject({ up: true, busy: 0.5 });
  expect([second, managed, portsOf(0)[0]].map((p) => sw.ports[p]?.up)).toStrictEqual([false, true, false]);
  expect(switchOf('full', [], { UPLINK, WIRED, portsOf, switchState })).toStrictEqual({});
});
