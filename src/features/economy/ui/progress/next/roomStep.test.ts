// What the line under the level bar says at the top level, on the way to the full room.
import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { Snapshot } from '@/worker/protocol';
import { isRoomFull, roomStep } from './roomStep';

type Offer = Snapshot['purchases'][number];
type Room = Snapshot['site'];

const offer = (id: string, o: Partial<Offer> = {}): Offer => ({
  id,
  name: id,
  kind: 'rack',
  price: 1,
  affordable: true,
  ...o,
});
const FULL = { part: 0.1, needs: 'more' as const, minutes: 0, goalMinutes: 5, at: null };
/** The top level, with this in the shop and this room. */
const top = (purchases: Offer[], power: Partial<Room['power']> = {}, climate: Partial<Room['climate']> = {}) => {
  const s = snap({ purchases }),
    { site } = s;
  return {
    ...s,
    level: { ...s.level, next: null as number | null },
    site: {
      ...site,
      power: { ...site.power, full: FULL, ...power },
      climate: { ...site.climate, ...climate },
    },
  };
};
const SERVER = offer('server2');
const step = (s: ReturnType<typeof top>) => roomStep({ s, machines: [machineAccount()], view: 1, alerts: [] });

describe('the way to the full room', () => {
  it('is more watts: the wall circuit, one more server, a rack when the racks are full', () => {
    const rack = offer('rack2'),
      wall = offer('circuit20');
    expect(step(top([SERVER, rack, wall]))).toMatchObject({
      head: 'Your room can do more',
      fix: { price: 1, act: { send: [{ type: 'purchase', id: 'circuit20' }] } },
    });
    expect(step(top([SERVER, rack]))?.fix?.act).toStrictEqual({ send: [{ type: 'purchase', id: 'server2' }] });
    expect(step(top([{ ...SERVER, blocked: 'the racks are full' }, rack]))?.fix?.act).toStrictEqual({
      go: { to: 'whole', id: 'rack2' },
    });
  });

  it('names nothing that the player cannot have now', () => {
    expect(step(top([{ ...SERVER, affordable: false }]))).toBeNull();
    expect(step(top([]))).toBeNull();
  });

  it('is the other circuit when this one has no power left', () => {
    const short = { server2: { circuit: 'Room circuit', freeW: 0 } };
    expect(step(top([SERVER], { short }))).toMatchObject({
      why: 'The room circuit has no power left. Move some load to the other one.',
      fix: { act: { go: { to: 'room' } } },
    });
  });

  it('is cooler air first in a hot room, also after the goal; the one that is off is free', () => {
    const hot = { airC: 40 },
      air = offer('aircon1'),
      done = { full: { ...FULL, at: 900 } },
      airCon = {
        model: 'aircon1',
        on: false,
        targetC: 24,
        name: 'Air conditioner',
        maxW: 2000,
        gain: 3,
        live: true,
        circuit: 'room',
        coolingW: 0,
        drawW: 0,
      } as const;
    expect(step(top([SERVER, air], {}, hot))).toMatchObject({ id: 'room:cool', fix: { price: 1 } });
    expect(step(top([SERVER, air], done, hot))?.id).toBe('room:cool');
    expect(step(top([SERVER], done, { ...hot, airCon }))?.fix?.act).toStrictEqual({
      send: [{ type: 'setAirCon', on: true }],
    });
  });

  it('leaves room for a faster processor until the flat has no more to give', () => {
    expect(isRoomFull(top([], { full: { ...FULL, part: 0.3, at: 900 } }))).toBe(false);
    expect(isRoomFull(top([], { full: { ...FULL, part: 1, at: 900 } }))).toBe(true);
  });

  it('is nothing before the top level, after the goal, and while the room is good enough', () => {
    const s = top([SERVER]);
    expect(step({ ...s, level: snap().level })).toBeNull();
    for (const full of [
      { ...FULL, at: 900 },
      { ...FULL, needs: 'hold' as const },
      { ...FULL, needs: 'profit' as const },
    ]) {
      expect(step(top([SERVER], { full }))).toBeNull();
    }
  });
});
