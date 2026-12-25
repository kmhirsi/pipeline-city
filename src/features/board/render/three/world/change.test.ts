// What changes between the machine shown and a snapshot (`change.ts`): the parts in the way, the order the parts move in, and when a loop's
// hoses move with them.
import { describe, expect, it } from 'vitest';
import { dev } from '@/core/ui/testdata';
import type { DeviceSnap } from '@/worker/game/types';
import { boardOf, changeOf, hosesCome, hosesGo, inOrder, movesIn, movesOut } from './change';

const TIERS = { boardTier: 3, caseTier: 3 };
const cpu = dev({ id: 'dev1', spec: 'cpu3', kind: 'cpu', slot: 'cpu0' }),
  cpu2 = dev({ id: 'dev2', spec: 'cpu4', kind: 'cpu', slot: 'cpu0' }),
  pump = dev({ id: 'dev3', spec: 'cooler2', kind: 'cooler', slot: 'cooler0' }),
  air = dev({ id: 'dev4', spec: 'cooler1', kind: 'cooler', slot: 'cooler0' }),
  rad = dev({ id: 'dev5', spec: 'rad2', kind: 'radiator', slot: 'rad-top' }),
  sink = dev({ id: 'dev6', spec: 'vsink1', kind: 'vrm-sink', slot: 'vrm-sink0' }),
  ram = dev({ id: 'dev7', spec: 'ram0', kind: 'ram', slot: 'dimm0' });

const boardWith = (devs: readonly DeviceSnap[]) => boardOf(devs, TIERS);

/** Do the hoses come off, and go on, for a change from some parts to others? */
function hoses(was: readonly DeviceSnap[], is: readonly DeviceSnap[]): [off: boolean, on: boolean] {
  const change = changeOf(was, is);
  return [hosesGo(change, boardWith(was)), hosesCome(change, boardWith(is))];
}

describe("the loop's hoses in a change", () => {
  it('come off before the pump, the radiator, or the CPU with its pump goes, and stay off: there is no loop', () => {
    expect(hoses([cpu, pump, rad], [cpu, rad])).toStrictEqual([true, false]);
    expect(hoses([cpu, pump, rad], [cpu, pump])).toStrictEqual([true, false]);
    expect(hoses([cpu, pump, rad], [rad])).toStrictEqual([true, false]);
  });

  it('go on after the part that makes the loop', () => {
    expect(hoses([cpu, rad], [cpu, pump, rad])).toStrictEqual([false, true]);
    expect(hoses([cpu, pump], [cpu, pump, rad])).toStrictEqual([false, true]);
    expect(hoses([cpu, air, rad], [cpu, pump, rad])).toStrictEqual([false, true]);
  });

  it('come off and go on again when the loop stays: a CPU swapped under its pump, a VRM sink under the hoses taken out', () => {
    expect(hoses([cpu, pump, rad], [cpu2, pump, rad])).toStrictEqual([true, true]);
    expect(hoses([cpu, pump, rad, sink], [cpu, pump, rad])).toStrictEqual([true, true]);
  });

  it('stay on their fittings for a part they do not cross, and for a VRM sink that only comes in (as on the stage)', () => {
    expect(hoses([cpu, pump, rad, ram], [cpu, pump, rad])).toStrictEqual([false, false]);
    expect(hoses([cpu, pump, rad], [cpu, pump, rad, sink])).toStrictEqual([false, false]);
    expect(hoses([cpu, air, rad], [cpu, rad])).toStrictEqual([false, false]);
  });
});

describe('the order the parts move in', () => {
  it('takes the cooler off the CPU first, and puts it back after the CPU', () => {
    expect(inOrder(boardWith([cpu, pump]), [cpu, pump], 'out')).toStrictEqual([pump, cpu]);
    expect(inOrder(boardWith([cpu, pump]), [pump, cpu], 'in')).toStrictEqual([cpu, pump]);
  });

  it('keeps the order of the parts that do not cover each other', () => {
    expect(inOrder(boardWith([cpu, ram]), [cpu, ram], 'out')).toStrictEqual([cpu, ram]);
    expect(inOrder(boardWith([cpu, ram]), [cpu, ram], 'in')).toStrictEqual([cpu, ram]);
  });

  it('moves the cooler aside for a CPU that is swapped under it, and only then', () => {
    const swap = changeOf([cpu, pump], [cpu2, pump]);
    expect(movesOut(swap)).toStrictEqual([cpu, pump]);
    expect(movesIn(swap)).toStrictEqual([cpu2, pump]);
    expect(changeOf([cpu, pump], [cpu2]).aside).toBeUndefined();
    expect(changeOf([pump], [cpu, pump]).aside).toBeUndefined();
  });
});
