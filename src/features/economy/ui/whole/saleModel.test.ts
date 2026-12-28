import { describe, expect, it } from 'vitest';
import type * as choices from '@/app/placeChoices';
import type { MachineSummary } from '@/worker/game/typesFleet';
import { saleOf } from './saleModel';

const machine = (over: Partial<MachineSummary>): MachineSummary => ({
  id: 2,
  kind: 'pc',
  name: 'PC 2',
  powered: false,
  phase: 'off',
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
  worth: { shell: 100, parts: 900, count: 9 },
  ...over,
});

const room = (...machines: MachineSummary[]): choices.RoomNow => ({
  machines,
  site: {
    racks: [{ id: 'half', kind: 'half', place: 'under', units: 9, depth: 400, gear: [], worth: 5000 }],
    power: { cut: false, circuits: [], batteries: [], strips: {} },
  },
});

describe('the card of a sale', () => {
  it('says what a PC brings with its parts and without them', () => {
    const now = room(machine({ caseTier: 1 }));
    expect(saleOf({ machine: 2 }, now)).toMatchObject({
      name: 'PC 2',
      art: 'case1',
      all: 1000,
      shell: 100,
      count: 9,
      notes: [],
      why: null,
    });
  });

  it('says that it goes off and that its clients go elsewhere', () => {
    const now = room(machine({ powered: true, clients: ['web'] }));
    expect(saleOf({ machine: 2 }, now)?.notes).toStrictEqual([
      'PC 2 goes off first.',
      'Its clients go to your other machines.',
    ]);
  });

  it('counts the servers of a rack, and tells why one keeps it here', () => {
    const at = { rack: { id: 'half' as const, unit: 1 }, kind: 'server' as const },
      worth = { shell: 1, parts: 2, count: 3, stays: 'no' },
      now = room(
        machine({ ...at, name: 'Server 1', powered: true }),
        machine({ ...at, id: 3, name: 'Server 2', powered: true, worth }),
      );
    expect(saleOf({ rack: 'half' }, now)).toMatchObject({
      name: 'Half rack',
      all: 6003,
      shell: 5101,
      count: 12,
      shellWords: 'The rack, its gear and the 2 servers without parts',
      notes: ['Server 1 and Server 2 go off first.'],
      why: 'no',
    });
  });

  it('is nothing once the thing is gone', () => {
    expect(saleOf({ machine: 7 }, room())).toBeNull();
    expect(saleOf({ rack: 'full' }, room())).toBeNull();
  });
});
