import { assert, describe, expect, it } from 'vitest';
import { rackRig, untilLinked } from '@/worker/game/rack.testkit';
import * as model from './leadsModel';

/** Both leads in the room circuit, with these outlets in reach. */
const at = (outlets: model.Lead['outlets']): model.Lead[] => [
  { supply: 0, outlet: 'room', outlets },
  { supply: 1, outlet: 'room', outlets },
];

describe('the power leads', () => {
  it('a server has a lead for each supply, and a battery supply gives the first one another way', () => {
    const fleet = rackRig({ servers: 1 }),
      [first] = fleet;
    assert.exists(first);
    untilLinked(fleet);
    expect(model.leadsOf(first.snapshot(), 2)).toStrictEqual([
      { supply: 0, outlet: 'room', outlets: ['room'] },
      { supply: 1, outlet: 'room', outlets: ['room'] },
    ]);
    first.biz.site.racks.add({ kind: 'battery' }, { rack: 'half' });
    first.advanceBaseTick();
    const s = first.snapshot(),
      leads = model.leadsOf(s, 2);
    expect(leads.map((l) => [l.outlet, l.outlets.length])).toStrictEqual([
      ['battery', 2],
      ['room', 2],
    ]);
    expect(model.leadsNote(leads)).toContain('Two ways');
    expect(model.batteryIn(s, 'half')).toMatchObject({ circuit: 'room' });
  });

  it('says what one place for both means, and what to do', () => {
    expect(model.leadsNote(at(['room']))).toBe('Both are on one circuit: when it goes dark the server is off.');
    expect(model.leadsNote(at(['room', 'battery']))).toContain('Move one');
    expect(model.leadsNote(at(['room']).slice(1))).toContain('one supply');
  });
});
