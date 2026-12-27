// How a part hangs in the hand at a server, and where its way in starts.
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { must } from '@/core/render/must';
import { carrySeat } from './carry';
import { cardOf, cpuOf, fitOf, placeOf } from './fits';
import { CHASSIS } from './plan';

const seat = (spec: string, slot: string) => must(carrySeat(spec, slot, CHASSIS.short), `${spec} for ${slot}`);
/** Where an axis of the shop's model goes in the server's frame. */
const turned = (spec: string, slot: string, axis: readonly [number, number, number]): number[] =>
  new Vector3(...axis)
    .applyQuaternion(seat(spec, slot).turn)
    .toArray()
    .map((v) => Math.round(v) + 0);

describe('a part in the hand at a server', () => {
  it('starts over its place, a drive before the front, a supply behind the rear', () => {
    for (const [spec, slot] of [
      ['cpus1', 'socket-s0'],
      ['heats1', 'heatsink-s1'],
      ['ram3', 'dimm4'],
      ['fan80s', 'fan-bay2'],
    ] as const) {
      const { off } = seat(spec, slot);
      expect(off.y).toBeGreaterThan(0);
      expect(Math.abs(off.x) + Math.abs(off.z)).toBeLessThan(off.y);
    }
    expect(seat('ssd1', 'drive-bay3').off.z).toBeGreaterThan(0);
    expect(seat('psus1', 'psu-bay1').off.z).toBeLessThan(0);
  });

  it('stands as it will sit: a processor flat, a supply with its rear to the viewer behind it, a drive on its side', () => {
    expect(turned('cpus1', 'socket-s0', [0, 1, 0])).toStrictEqual([0, 1, 0]);
    expect(turned('psus1', 'psu-bay0', [0, 0, 1])).toStrictEqual([0, 0, -1]);
    expect(turned('ssd1', 'drive-bay0', [0, 1, 0])).toStrictEqual([1, 0, 0]);
  });

  it('has no seat where the model shows no part, and none for a thing that is no part', () => {
    expect(carrySeat('ram3', 'tpm0', CHASSIS.short)).toBeNull();
    expect(carrySeat('nothing', 'dimm0', CHASSIS.short)).toBeNull();
  });
});

describe('what the game says is in a server', () => {
  it('goes to the rows of the model by its slots', () => {
    const fit = fitOf('socket-s1=cpus1 dimm7=ram3 psu-bay0=psus1 tpm0=tpm1 drive-bay15=ssd1 fan-bay9=fan80s');
    expect([fit.cpu, fit.dimm[7], fit.psu, fit.caddy[15]]).toStrictEqual([
      [null, 'cpus1'],
      'ram3',
      ['psus1', null],
      'ssd1',
    ]);
    // (no such place)
    expect(fit.fan.every((f) => f === null)).toBe(true);
    expect([placeOf('heatsink-s0'), placeOf('tpm0'), placeOf('')]).toStrictEqual([
      { row: 'heatsink', k: 0 },
      null,
      null,
    ]);
  });

  it('knows a processor and a card by their specs', () => {
    expect(cpuOf('cpus1')?.kind).toBe('cpu');
    expect([cpuOf('ram3'), cpuOf(null), cardOf('ram3'), cardOf(null)]).toStrictEqual([null, null, null, null]);
  });
});
