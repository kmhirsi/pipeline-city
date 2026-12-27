// The battery supply's numbers agree with each other and with a real one's (rackbattery.ts).
import { describe, expect, it } from 'vitest';
import { RACK_BATTERY, batteryMinutes, batteryWattHours, chargeHours, wallWatts } from './rackbattery';

const NEW = { charge: 1, health: 1 };

describe('the battery supply', () => {
  it('holds 432 watt-hours and takes them back in some hours', () => {
    expect(batteryWattHours()).toBe(432);
    expect(chargeHours()).toBeCloseTo(3.5, 1);
  });

  it('carries its full load for about 6 minutes, and half of it more than twice as long', () => {
    const full = batteryMinutes(RACK_BATTERY.watts, NEW),
      half = batteryMinutes(RACK_BATTERY.watts / 2, NEW);
    expect(full).toBeGreaterThan(5);
    expect(full).toBeLessThan(7);
    expect(half / full).toBeCloseTo(2 ** RACK_BATTERY.peukert, 5);
  });

  it('gives less than the watt-hours in it, at any load', () => {
    for (const watts of [200, 600, 1350]) {
      expect((batteryMinutes(watts, NEW) / 60) * watts).toBeLessThan(batteryWattHours());
    }
  });

  it('lasts less when it is worn or not full, and for ever with no load', () => {
    expect(batteryMinutes(600, { charge: 0.5, health: 0.8 })).toBeCloseTo(0.4 * batteryMinutes(600, NEW), 8);
    expect(batteryMinutes(0, NEW)).toBe(Infinity);
  });

  it('draws the load, its loss and its charger from the wall, within the circuit at its full load', () => {
    expect(wallWatts(970, false)).toBeCloseTo(1000, 5);
    expect(wallWatts(970, true)).toBeCloseTo(1150, 5);
    expect(wallWatts(RACK_BATTERY.watts, false)).toBeLessThan(1440);
  });
});
