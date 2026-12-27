// The leads of a rack as its overlays light them: where each line goes, and what it carries.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { HALF_PLAN } from '../gear/layout';
import { leadsOf } from '../gear/leads';
import { offState } from '../state';
import { hangOf, facesOf } from './marks';
import { rackNow, serverNow } from './testkit';
import { netLines, netLives, powerLevels, powerLines, wattsOn } from './wires';
import type * as wiresTypes from './wires';

const wires: wiresTypes.Wire[] = leadsOf(HALF_PLAN).map((l) => ({
  name: l.name,
  pts: l.shape({ servers: [0, 0], switch: 0, battery: 0 }).way.map(([x, y, z]) => [x, y, z]),
  r: l.r,
}));
const now = rackNow([serverNow(), serverNow({ unit: 3 })]);
const as = (over: Parameters<typeof serverNow>[0]): ReturnType<typeof rackNow> => rackNow([serverNow(over)]);
const heightOf = (unit: number): number => must(facesOf(HALF_PLAN, unit), 'its faces').front.at[1];

describe('the lines of the power', () => {
  it('are the leads of the power only, each with its place on the scale', () => {
    const lines = powerLines(wires);
    expect(lines.map((l) => l.id).toSorted()).toStrictEqual(
      expect.arrayContaining(['battery in', 'power 0a', 'power 0b', 'power 1a', 'power 1b', 'strip a']),
    );
    expect(lines.filter((l) => /data|patch/u.test(l.id))).toStrictEqual([]);
    const levels = powerLevels(lines, now);
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  });

  it('carry what the supplies, the strips and the battery supply say', () => {
    const { supplies } = must(now.servers[0], 'a server').state;
    expect(wattsOn('power 0a', now)).toBe(must(supplies[0], 'a supply').watts);
    expect(wattsOn('power 7a', now)).toBe(0);
    expect(wattsOn('strip a', now)).toBe(115);
    expect(wattsOn('battery in', now)).toBe(220);
    const out = rackNow([], { battery: { mode: 'battery', charge: 1, watts: 220, worn: false } });
    expect(wattsOn('battery in', out)).toBe(0);
  });
});

describe('the lines of the network', () => {
  const lines = netLines(wires);

  it('know whose each lead is: three of each server at its own jacks and at the panel, and the way to the router', () => {
    const whose = lines.flatMap(({ of }) => [of].filter((x) => x !== null).map(({ j, jack }) => `${j}.${jack}`));
    expect(whose.toSorted()).toStrictEqual(['0.0', '0.1', '0.2', '1.0', '1.1', '1.2'].flatMap((x) => [x, x]));
    expect(lines.filter((l) => l.of === null)).toHaveLength(2);
  });

  it('live as the servers do', () => {
    const lan = { of: { j: 0, jack: 0 } },
      control = { of: { j: 0, jack: 2 } };
    expect(netLives(lan, now)).toMatchObject({ state: 1 });
    expect(netLives(lan, now).pace).toBeGreaterThan(0);
    expect(netLives(lan, as({ offline: true })).state).toBe(2);
    const sleeps = as({ state: { ...offState(), power: 'standby' } });
    expect([lan, control].map((w) => netLives(w, sleeps).state)).toStrictEqual([0, 1]);
    expect(netLives({ of: null }, { ...now, uplink: null }).state).toBe(0);
  });
});

describe('the places of the words and the plates', () => {
  it('are beside each device of the rack, from the foot up; none for what does not stand there', () => {
    const [low = 0, high = 0] = HALF_PLAN.gear.filter((g) => g.kind === 'server').map((g) => g.unit);
    expect(heightOf(high)).toBeGreaterThan(heightOf(low));
    expect(hangOf(HALF_PLAN, low)).toMatchObject({ kind: 'side', y: heightOf(low) });
    expect(hangOf(HALF_PLAN, 'rack')?.kind).toBe('over');
    expect(hangOf(HALF_PLAN, 33)).toBeNull();
    expect(facesOf(HALF_PLAN, 33)).toBeNull();
  });
});
