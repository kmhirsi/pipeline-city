import { assert, describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { rackRig, untilLinked } from '@/worker/game/rack.testkit';
import * as model from './serversModel';

type View = Parameters<typeof model.rackViews>;

function view(fleet: readonly Game[]): View {
  const [first] = fleet;
  assert.exists(first);
  return [first.snapshot(), fleet.map((g) => g.machineSummary())];
}
const idOf = ([s, machines]: View, name: string): number =>
  model
    .rackViews(s, machines)
    .flatMap((v) => v.gear)
    .find((g) => g.name === name)?.id ?? -1;

describe('the racks in words', () => {
  it('names what stands in them, with its state', () => {
    const [s, machines] = view(rackRig({ servers: 2, bare: true }));
    const gear = model.rackViews(s, machines).flatMap((v) => v.gear);
    expect(gear.map((g) => [g.name, g.unit, g.word])).toStrictEqual([
      ['Switch', 9, 'Running'],
      ['Server 1', 1, 'Off'],
      ['Server 2', 3, 'Off'],
    ]);
    expect(model.placeText({ rack: 'half', unit: 3, units: 2 })).toBe('Half rack, units 3 and 4');
    expect(model.placeText({ rack: 'full', unit: 9, units: 1 })).toBe('Full rack, unit 9');
  });

  it('a speed is in the larger unit once it can be', () => {
    expect([model.mbit(100), model.mbit(2000)]).toStrictEqual(['100 Mbit/s', '2 Gbit/s']);
  });
});

describe('where gear can go', () => {
  const now = view(rackRig({ servers: 1, bare: true }));
  const units = (held: model.Held): number[] => model.placesFor(...now, held).map((p) => p.unit);

  it('new gear goes in each free unit', () => {
    expect(units({ buy: 'blank' })).toStrictEqual([3, 4, 5, 6, 7, 8]);
    expect(units({ buy: 'battery' })).toStrictEqual([3, 4, 5, 6, 7]);
  });

  it('gear can go one unit up over itself, and not where it stands', () => {
    expect(units({ id: idOf(now, 'Server 1') })).toStrictEqual([2, 3, 4, 5, 6, 7]);
  });

  it('a server that runs stays', () => {
    const fleet = rackRig({ servers: 1 });
    untilLinked(fleet);
    const running = view(fleet);
    expect(model.placesFor(...running, { id: idOf(running, 'Server 1') })).toStrictEqual([]);
  });

  it('a pointer over a unit means the place that starts there, or one that reaches over it', () => {
    const places = model.placesFor(...now, { buy: 'battery' });
    expect(model.placeAt(places, { rack: 'half', unit: 4 }, 2)).toStrictEqual({ rack: 'half', unit: 4 });
    expect(model.placeAt(places, { rack: 'half', unit: 8 }, 2)).toStrictEqual({ rack: 'half', unit: 7 });
    expect(model.placeAt(places, { rack: 'half', unit: 1 }, 2)).toBeNull();
    expect(model.placeAt(places, { rack: 'full', unit: 4 }, 2)).toBeNull();
  });
});

describe('the line of fact', () => {
  it('says what to do without a rack', () => {
    const [s] = view(rackRig({ servers: 0, noSwitch: true }));
    delete s.site;
    expect(model.serversFact(s, []).text).toContain('no rack yet');
  });

  it('a controller without power comes first', () => {
    const fact = model.serversFact(...view(rackRig({ servers: 1, bare: true })));
    expect(fact.tone).toBe('bad');
    expect(fact.text).toMatch(/^Server 1 does not answer: /u);
  });

  it('counts the servers that run, and their watts', () => {
    const fleet = rackRig({ servers: 1 });
    untilLinked(fleet);
    const fact = model.serversFact(...view(fleet));
    expect(fact.tone).toBe('ok');
    expect(fact.text).toMatch(/^1 of 1 server is on\. They take \d+ W/u);
  });
});
