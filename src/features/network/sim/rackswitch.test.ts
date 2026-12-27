// The rack switch's numbers agree with each other (rackswitch.ts).
import { describe, expect, it } from 'vitest';
import { RACK_SWITCH, queueSeconds, switchCapacity, switchWatts } from './rackswitch';

describe('the rack switch', () => {
  it('moves 128 Gbit/s: every port at its full speed, both ways', () => {
    expect(switchCapacity()).toBe(128);
  });

  it('draws less than its supply gives with every link up at full traffic', () => {
    const most = switchWatts({ copper: RACK_SWITCH.copper.ports, cages: RACK_SWITCH.cages.ports }, 1);
    expect(most).toBeCloseTo(32.2, 1);
    expect(most).toBeLessThan(RACK_SWITCH.supplyWatts);
    expect(switchWatts({ copper: 0, cages: 0 }, 0)).toBe(RACK_SWITCH.watts.idle);
  });

  it('empties a full packet memory through one copper port in about 13 ms', () => {
    expect(queueSeconds(RACK_SWITCH.buffer, RACK_SWITCH.copper.mbps) * 1000).toBeCloseTo(12.6, 1);
  });
});
