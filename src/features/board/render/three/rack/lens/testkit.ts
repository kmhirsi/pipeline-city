// A server and a rack as the game tells the overlays of them, for the tests.
import { switchState } from '../gear/state';
import { runningState } from '../state';
import type * as wordsTypes from './words';

/** A server that runs at 100 W, half busy, with 400 Mbit/s on its cable. */
export const serverNow = (over: Partial<wordsTypes.ServerNow> = {}): wordsTypes.ServerNow => ({
  name: 'Server 1',
  unit: 1,
  state: runningState(0.5),
  watts: 100,
  load: 0.5,
  mbps: 400,
  offline: false,
  word: { text: 'Runs the OS', bad: false },
  ...over,
});

/** A rack with these servers, its battery supply and its strips on the mains, and its switch on. */
export const rackNow = (
  servers: readonly wordsTypes.ServerNow[],
  power: wordsTypes.RackNow['power'] = {},
): wordsTypes.RackNow => ({
  name: 'Half rack',
  servers,
  power: {
    switch: { ...switchState({ 0: 0.4 }), on: true },
    battery: { mode: 'line', charge: 1, watts: 220, worn: false },
    strips: { a: { amps: 0.5, tripped: false }, b: { amps: 1, tripped: false } },
    ...power,
  },
  uplink: { mbps: 1000, used: 400, full: false },
});
