// The power button of every machine at once: who starts, who stays off, and why.

import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { fullDrawW } from '../../board/sim';
import { fleetRig } from '@/worker/game/fleet.testkit';
import type { Game } from '@/worker/game/game';
import { handleMessage, newHost } from '@/worker/host';
import { rackRig } from '@/worker/game/rack.testkit';
import { CIRCUITS, ratedW } from './circuits';
import { wattsOf } from './expected';
import { powerAll } from './fleetPower';

const on = (fleet: readonly Game[]): boolean[] => fleet.map((g) => g.powered);

/** The first two machines of a fleet, and its business. */
const pair = (fleet: readonly Game[]): { first: Game; second: Game; biz: Game['biz'] } => {
  const first = must(fleet[0], 'first'),
    second = must(fleet[1], 'second');
  return { first, second, biz: first.biz };
};

const ROOM_W = ratedW(must(CIRCUITS[0], 'the room circuit'));

const refusal = (r: ReturnType<typeof powerAll>): string => (r.ok ? '' : r.reason);

/** How many of five machines start in a room of this temperature. At 25 °C it holds them all, with nothing to spare. */
const startedAt = (airC: number): number => {
  const fleet = rackRig({ servers: 4 }),
    { biz } = pair(fleet),
    all = fleet.reduce((sum, g) => sum + fullDrawW(g.board), 0);
  powerAll(biz, false);
  biz.site.climate.airC = airC;
  const drawW = ROOM_W - all * 0.53 - wattsOf(biz, [], true).room;
  biz.site.climate.airCon = { model: 'aircon1', on: true, targetC: 25, circuit: 'room', coolingW: 0, drawW };
  powerAll(biz, true);
  return on(fleet).filter(Boolean).length;
};

describe('every machine at once', () => {
  it('stops them all, and starts them all again', () => {
    const fleet = fleetRig(['pc']),
      host = newHost();
    host.game = pair(fleet).first;
    handleMessage(host, { type: 'powerAll', on: false });
    expect(on(fleet)).toStrictEqual([false, false]);
    expect(handleMessage(host, { type: 'powerAll', on: true }).map((m) => m.type)).toStrictEqual(['snapshot']);
    expect(on(fleet)).toStrictEqual([true, true]);
  });

  it('starts the others when one is not built, and says which one stays off', () => {
    const fleet = rackRig({ servers: 1, bare: true }),
      { first, biz } = pair(fleet);
    first.powerButton();
    expect(on(fleet)).toStrictEqual([false, false]);
    expect(refusal(powerAll(biz, true))).toMatch(/^Server 1 stays off: /u);
    expect(on(fleet)).toStrictEqual([true, false]);
  });

  it('leaves off what would trip a breaker', () => {
    const fleet = rackRig({ servers: 4 }),
      { biz } = pair(fleet),
      all = fleet.reduce((sum, g) => sum + fullDrawW(g.board), 0);
    powerAll(biz, false);
    // (what else hangs on the circuit leaves room for a half of the fleet, also before the first tick, as in a loaded game)
    const drawW = ROOM_W - all / 4;
    biz.site.climate.airCon = { model: 'aircon1', on: true, targetC: 25, circuit: 'room', coolingW: 0, drawW };
    expect(refusal(powerAll(biz, true))).toContain('the room circuit could trip its breaker');
    expect(on(fleet)).toContain(true);
    expect(on(fleet)).toContain(false);
  });

  it('starts fewer in a hot room: each machine takes more there', () => {
    expect(startedAt(25)).toBe(5);
    expect(startedAt(45)).toBeLessThan(5);
  });

  it('lets a server that waits for the power keep waiting', () => {
    const { second, biz } = pair(rackRig({ servers: 1 }));
    second.powerButton();
    biz.site.power.waiting.add(second.id);
    expect(powerAll(biz, true)).toMatchObject({ ok: true });
    expect(biz.site.power.waiting.has(second.id)).toBe(true);
    expect(second.powered).toBe(false);
  });
});
