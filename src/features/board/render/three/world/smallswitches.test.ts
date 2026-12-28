/* oxlint-disable import/max-dependencies -- the test joins a room, a shelf and the game's network */
// The small switches of the snapshot hang on their shelves: each once, again when a cable comes or goes, and none when the game has none.
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { snapshot } from '@/app/store';
import { must } from '@/core/render/must';
import { findById } from '@/core/render/three/pick';
import { into } from '@/core/render/three/stand';
import { BAYS, SHELF } from '@/features/room/render/three/spots';
import type { Snapshot } from '@/worker/protocol';
import { quietCanvas } from '../testutil';
import { emptyRoom, twoPcs } from './pcs.testkit';
import { smallStep } from './smallswitches';

quietCanvas();
afterEach(() => {
  snapshot.value = null;
});

type Switch = NonNullable<Snapshot['rackNet']>['switches'][number];
const offer = { price: 0, block: null };
/** The switch of the west wall, with a cable to the router and these PCs in its ports. */
const switchOf = (pcs: readonly number[]): Switch => ({
  id: -6,
  name: 'small switch',
  rack: null,
  shelf: 'w',
  on: true,
  above: null,
  links: 1,
  mbps: 1000,
  fast: false,
  down: 0,
  up: 0,
  full: false,
  held: 0,
  queueMB: 0,
  ports: Array.from({ length: 8 }, (_, p) => {
    const machine = pcs[p - 1];
    return { up: p === 0, busy: 0, ...(machine === undefined ? {} : { machine }) };
  }),
  offers: { cable: offer, modules: offer },
});

/** A room, and what a frame does with these switches in the game. */
function room() {
  const { c, s } = twoPcs(),
    here = Object.assign(emptyRoom(), { casters: [] });
  c.held.room = here;
  Object.assign(c.stage, { camera: new PerspectiveCamera(), H: 900 });
  let t = 0;
  const frame = (switches: Switch[]): void => {
    snapshot.value = { ...s, rackNet: { router: { ports: 4, used: 4 }, switches, balancer: null, controllers: [] } };
    smallStep(c, (t += 1));
  };
  return { c, frame, root: () => findById(here.root, 'switch.w') };
}

test('a small switch hangs on the post of its shelf, and goes with it', async () => {
  const { c, frame, root } = room();
  frame([]);
  expect(c.held.small.asked).toBe(false);
  frame([switchOf([2])]);
  await vi.waitFor(() => {
    expect(c.held.small.models).not.toBeNull();
  });
  frame([switchOf([2])]);
  const first = must(root(), 'the switch'),
    [x, , z] = into(BAYS.w.at, first.position.toArray()),
    out = new Vector3(0, 0, 1).transformDirection(first.matrixWorld);
  expect([Math.round(x), Math.round(z)]).toStrictEqual([-SHELF.w / 2 + SHELF.post, SHELF.z1]);
  // (the west wall's shelf looks to the east)
  expect(out.x).toBeCloseTo(1);
  frame([switchOf([2])]);
  expect(root()).toBe(first);
  frame([switchOf([2, 3])]);
  expect(root()).not.toBe(first);
  frame([]);
  expect(root()).toBeNull();
});
