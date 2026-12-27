// The poses of the rack's gear and the energy in its battery supply, as data (docs/render/rack.md "The gear", "The overlays").
import { describe, expect, it } from 'vitest';
import { RACK_BATTERY } from '@/features/board/sim/rackbattery';
import { leadPose, movedKeys, slideOut } from './gearpose';
import { HALF_PLAN } from './layout';
import { legWatts } from './powerview';
import { shareAt } from './preview';

describe('the poses', () => {
  it('takes the leads off before the device moves', () => {
    const third = leadPose(HALF_PLAN, { switch: { out: 1 / 3 }, battery: { out: 0.1 } });
    expect(third.switch).toBeCloseTo(1);
    expect(third.battery).toBeCloseTo(0.3);
    expect(slideOut(1 / 3)).toBeCloseTo(0);
    expect(slideOut(1)).toBe(1);
  });

  it('names what is off its place', () => {
    expect(movedKeys(HALF_PLAN, {}).size).toBe(0);
    expect(
      [...movedKeys(HALF_PLAN, { servers: [0, 0.2], blanks: { 3: 1 }, battery: { cover: 1 } })].toSorted(),
    ).toStrictEqual(['battery 1', 'blank 3', 'server 6']);
  });

  it('goes there, rests, comes back and rests', () => {
    expect([0, 500, 1000, 1800, 2400, 3500].map((t) => shareAt(t, 1))).toStrictEqual([0, 0.5, 1, 1, 0.5, 0]);
  });
});

describe('the energy in the battery supply', () => {
  const state = { charge: 0.5, watts: 700, worn: false } as const;
  it('comes from the wall, or from the battery, with the losses', () => {
    const line = legWatts({ ...state, mode: 'line' }),
      out = legWatts({ ...state, mode: 'battery' }),
      charging = legWatts({ ...state, mode: 'charging' });
    expect(line).toMatchObject({ out: 700, charge: 0, battery: 0 });
    expect(line.wall).toBeGreaterThan(700);
    expect(out).toMatchObject({ wall: null, out: 700 });
    expect(out.battery).toBeGreaterThan(700);
    expect(Number(charging.wall) - Number(line.wall)).toBeCloseTo(RACK_BATTERY.chargerWatts);
    expect(Object.values(legWatts({ ...state, mode: 'off' }))).toStrictEqual([0, 0, 0, 0]);
  });
});
