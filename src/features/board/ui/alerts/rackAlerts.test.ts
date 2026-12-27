// The marks of the servers of the racks that are not in view.
import { assert, describe, expect, it } from 'vitest';
import type { MachineSummary } from '@/worker/game/typesFleet';
import { rackAlerts, serverOf } from './rackAlerts';

const machine = (over: Partial<MachineSummary> = {}): MachineSummary => ({
  id: 3,
  kind: 'server',
  name: 'Server 1',
  powered: true,
  phase: 'running',
  programsPerMinute: 0,
  incomePerMinute: 0,
  work: [],
  freePlaces: 0,
  atOnce: 1,
  load: 0,
  wallW: 0,
  clients: [],
  offline: null,
  lacks: {},
  slow: [],
  warnings: [],
  rack: { id: 'half', unit: 3, loose: [] },
  ...over,
});
const WEAR = { kind: 'wear', text: 'a drive dies soon' } as const;

describe('the marks of the servers in the racks', () => {
  it('stands on the server that has a fault, with all of it in one text', () => {
    const [mark, ...more] = rackAlerts([machine({ warnings: [WEAR, WEAR] }), machine({ id: 4 })], 1);
    expect(more).toStrictEqual([]);
    expect(mark).toMatchObject({ at: 'rack.half.u3', title: 'Server 1', level: 'warn', text: 'A drive dies soon.' });
    assert.exists(mark);
    expect(serverOf(mark)).toBe(3);
  });

  it('says that a power cord is out', () => {
    const words = [['psu-bay0'], ['psu-bay0', 'psu-bay1']].map(
      (loose) => rackAlerts([machine({ rack: { id: 'full', unit: 12, loose } })], 1)[0]?.text,
    );
    expect(words).toStrictEqual(['A power cord is out.', 'No power cord is in.']);
  });

  it('says that the network cable of one that runs is out, and not of one that is still built', () => {
    const rack = { id: 'half', unit: 1, loose: ['lan'] } as const;
    const marks = [true, false].map((powered) =>
      rackAlerts([machine({ powered, rack: { ...rack, loose: ['lan'] } })], 1),
    );
    expect(marks.map(([m]) => m?.text)).toStrictEqual(['The network cable is out.', undefined]);
  });

  it('is red for what stops a server', () => {
    const levels = (['power', 'post', 'fault', 'burnt', 'hot', 'raid'] as const).map(
      (kind) => rackAlerts([machine({ warnings: [{ kind, text: 'x' }] })], 1)[0]?.level,
    );
    expect(levels).toStrictEqual(['bad', 'bad', 'bad', 'bad', 'warn', 'warn']);
  });

  it('leaves out the server in view, which has marks on its parts, and a PC, which has its plate', () => {
    const { rack: _, ...pc } = machine({ id: 2, kind: 'pc', warnings: [WEAR] });
    expect(rackAlerts([machine({ warnings: [WEAR] }), pc], 3)).toStrictEqual([]);
  });
});
