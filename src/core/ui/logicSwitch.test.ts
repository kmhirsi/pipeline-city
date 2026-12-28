// The tooltip of the small switch on a shelf.
import { expect, test } from 'vitest';
import type { Snapshot } from '../../worker/protocol';
import { describeSwitch } from './logicSwitch';

type Net = NonNullable<Snapshot['rackNet']>;
type Switch = Net['switches'][number];
const offer = { price: 0, block: null };
const SWITCH: Switch = {
  id: -6,
  name: 'small switch on the shelf at the west wall',
  rack: null,
  shelf: 'w',
  on: true,
  above: null,
  links: 1,
  mbps: 1000,
  fast: false,
  down: 0.25,
  up: 0.1,
  full: false,
  held: 0,
  queueMB: 0,
  ports: [
    { up: true, busy: 0.25 },
    { up: true, busy: 0.1, machine: 4 },
    ...Array.from({ length: 6 }, () => ({ up: false, busy: 0 })),
  ],
  offers: { cable: offer, modules: offer },
};
const net = (over: Partial<Switch>): Net => ({
  router: { ports: 4, used: 4 },
  switches: [{ ...SWITCH, ...over }],
  balancer: null,
  controllers: [],
});

test.each([
  [{}, '2 of its 8 ports are in use: 250 Mbit/s of 1,000 Mbit/s go to the router'],
  [{ above: -1 }, '2 of its 8 ports are in use: 250 Mbit/s of 1,000 Mbit/s go to the next switch'],
  [{ full: true }, 'Its cable to the router is full: 1,000 Mbit/s for all that hangs on it'],
  [{ links: 0 }, 'It has no cable to the router: every jack of the router is in use'],
  [{ on: false }, 'It has no power, so the PCs on it have no network'],
])('says what it does with %o', (over, plain) => {
  expect(describeSwitch('switch.w', net(over))).toStrictEqual({ title: 'Small switch', plain });
});

test('has nothing to say of what the game does not have', () => {
  expect(describeSwitch('switch.a', net({}))).toBeNull();
  expect(describeSwitch('aircon', net({}))).toBeNull();
});
