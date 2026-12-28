// What each place of the room says to a PC and to a rack in the hand.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { machineAccount, roomAccount } from '@/core/ui/testdata.fleet';
import type { Snapshot } from '../worker/protocol';
import * as choice from './placeChoices';

type Rack = Snapshot['site']['racks'][number];
const rack = (id: Rack['id'], kind: Rack['kind'], place: Rack['place']): Rack => ({
  id,
  kind,
  place,
  units: 9,
  depth: 400,
  gear: [],
});
const at = (place: 'desk' | 'bench' | 'a-mid' | null, id: number, name = `PC ${id}`) =>
  machineAccount({ id, name, place, powered: false });
/** The room's circuit, with 1,000 W on it. */
const circuit: Snapshot['site']['power']['circuits'][number] = {
  id: 'room',
  name: 'Room circuit',
  amps: 10,
  ratedW: 2300,
  continuousW: 1840,
  owned: true,
  closed: true,
  warm: false,
  strain: 0,
  watts: 1000,
  tripIn: null,
  latchIn: 0,
  loads: [],
};
const room = (machines: choice.RoomNow['machines'], ...racks: Rack[]): choice.RoomNow => ({
  machines,
  site: { racks, power: { ...roomAccount().power, circuits: [circuit] } },
});

const handIn = (thing: choice.Thing, now: choice.RoomNow): choice.InHand => must(choice.handOf(thing, now), 'it');
const says = (thing: choice.Thing, now: choice.RoomNow, place: string): choice.Choice =>
  must(
    choice.choicesFor(handIn(thing, now), now).find((c) => c.id === place),
    'the place',
  );

describe('a PC in the hand', () => {
  const now = room([at('desk', 1), at(null, 2)], rack('full', 'full', 'c'));
  const pc = { machine: 2 };

  it('goes to a free place, with the free power of its circuit and what comes with it', () => {
    const bench = says(pc, now, 'bench');
    expect(bench).toMatchObject({ why: null, here: false, side: 'desk' });
    expect(bench.power).toBe('Room circuit: 840 W free');
    expect(says(pc, now, 'a-mid').notes).toMatch(/^A shelf comes with it\./u);
  });

  it('hears what stands in the way', () => {
    expect(says(pc, now, 'desk')).toMatchObject({ why: 'PC 1 stands there', by: 'PC 1' });
    expect(says(pc, now, 'c')).toMatchObject({ why: 'Full rack stands there', suits: false });
    // (a full tower is higher than the desk's foot room)
    const tower = room([machineAccount({ id: 2, place: null, caseTier: 2 })]);
    expect(says(pc, tower, 'under').why).toMatch(/is too high for it$/u);
    expect(says(pc, now, 'c-mid').why).not.toBeNull();
  });

  it('that already has a neighbour in the bay needs no new shelf', () => {
    const beside = room([at('a-mid', 1), at(null, 2)]);
    expect(says(pc, beside, 'a-low').notes).toBe('');
  });

  it('can stay where it is', () => {
    const own = says({ machine: 1 }, now, 'desk'),
      all = choice.choicesFor(handIn({ machine: 1 }, now), now);
    expect(own).toMatchObject({ here: true, why: null });
    expect(choice.freeOf(all).map((c) => c.id)).not.toContain('desk');
  });
});

describe('a rack in the hand', () => {
  const now = room([at('desk', 1)], rack('half', 'half', null), rack('rack2', 'full', null));

  it('has a name that says what it is', () => {
    expect(handIn({ rack: 'half' }, now).name).toBe('Half rack');
    expect(handIn({ rack: 'rack2' }, now).name).toMatch(/^2nd rack \(.*full/iu);
  });

  it('goes under the desk when it is a half one, and to the wall when it is a full one', () => {
    expect(says({ rack: 'half' }, now, 'under').why).toBeNull();
    expect(says({ rack: 'rack2' }, now, 'under').why).not.toBeNull();
    expect(says({ rack: 'rack2' }, now, 'c').why).toBeNull();
  });

  it('stays while one of its machines runs', () => {
    const on = machineAccount({
      id: 3,
      name: 'Server 1',
      kind: 'server',
      powered: true,
      rack: { id: 'half', unit: 1 },
    });
    expect(choice.runsIn({ rack: 'half' }, room([on]))?.name).toBe('Server 1');
    expect(choice.runsIn({ rack: 'rack2' }, room([on]))).toBeNull();
  });
});
