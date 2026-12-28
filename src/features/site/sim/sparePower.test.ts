// What a sale of a machine says of the power before the player pays.

import { expect, test } from 'vitest';
import { must } from '@/core/sim/must';
import { rackRig } from '@/worker/game/rack.testkit';
import { CIRCUITS, ratedW } from './circuits';
import { inPlay, wattsOf } from './expected';
import { powerAll } from './fleetPower';

const ROOM_W = ratedW(must(CIRCUITS[0], 'the room circuit'));

test('a sale says that there is no power left for one more machine, and how much there is', () => {
  const first = must(rackRig({ servers: 1 })[0], 'first'),
    { biz } = first;
  expect(powerAll(biz, true)).toMatchObject({ ok: true });
  expect(first.siteSnap().site.power.short).toBeUndefined();
  biz.site.climate.airCon = { model: 'aircon1', on: true, targetC: 25, circuit: 'room', coolingW: 0, drawW: 0 };
  const used = biz.machines.map((m) => inPlay(m));
  biz.site.climate.airCon.drawW = ROOM_W - wattsOf(biz, used, true).room - 10;
  const { short } = first.siteSnap().site.power;
  expect(short?.['copy']?.circuit).toBe('Room circuit');
  expect(short?.['copy']?.freeW).toBeCloseTo(10);
  expect(short).toHaveProperty('pc2');
  expect(short).toHaveProperty('server1');
});
