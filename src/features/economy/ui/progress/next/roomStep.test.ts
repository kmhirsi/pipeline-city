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
    level: { ...s.level, next: null },
    site: {
      ...site,
      power: { ...site.power, full: FULL, ...power },
      climate: { ...site.climate, ...climate },
    },
  };
};
const on = [machineAccount()],
  SERVER = offer('server2');

describe('the way to the full room', () => {
  it('is more watts: the wall circuit, one more server, a rack when the racks are full, then cards', () => {
    const server = SERVER,
      rack = offer('rack2'),
      wall = offer('circuit20');
    expect(roomStep(top([server, rack, wall]), on)).toMatchObject({
      need: 'Get the wall circuit',
      why: 'your room can do more',
      go: { to: 'shop', part: 'circuit20' },
    });
    expect(roomStep(top([server, rack]), on)?.need).toBe('Get one more server');
    expect(roomStep(top([{ ...server, affordable: false }]), on)?.need).toBe('Save for one more server');
    expect(roomStep(top([{ ...server, blocked: 'the racks are full' }, rack]), on)?.need).toBe('Get one more rack');
    expect(roomStep(top([]), on)?.need).toBe('Fit more graphics cards');
  });

  it('is a machine that is off, or the other circuit when this one has no power left', () => {
    const off = machineAccount({ id: 7, name: 'Server 6', powered: false }),
      s = top([SERVER]),
      short = { server2: { circuit: 'Room circuit', freeW: 0 } };
    expect(roomStep(s, [...on, off])?.need).toBe('Start Server 6');
    expect(roomStep(s, [off, { ...off, id: 8 }])?.need).toBe('Start the 2 machines that are off');
    expect(roomStep(top([SERVER], { short }), [...on, off])).toMatchObject({
      need: 'Move some load to the other circuit',
      why: 'the room circuit has no power left',
      go: { to: 'room' },
    });
  });

  it('is cooler air first in a hot room, also after the goal', () => {
    const hot = { airC: 40 },
      air = offer('aircon1');
    expect(roomStep(top([SERVER, air], {}, hot), on)).toMatchObject({
      need: 'Get an air conditioner',
      go: { to: 'shop', part: 'aircon1' },
    });
    const done = top([SERVER, air], { full: { ...FULL, at: 900 } }, hot);
    expect(roomStep(done, on)?.id).toBe('room:cool');
  });

  it('leaves room for a faster processor until the flat has no more to give', () => {
    expect(isRoomFull(top([], { full: { ...FULL, part: 0.3, at: 900 } }))).toBe(false);
    expect(isRoomFull(top([], { full: { ...FULL, part: 1, at: 900 } }))).toBe(true);
  });

  it('is nothing before the top level, after the goal, and while the room is good enough', () => {
    const s = top([SERVER]);
    expect(roomStep({ ...s, level: snap().level }, on)).toBeNull();
    expect(roomStep(top([SERVER], { full: { ...FULL, at: 900 } }), on)).toBeNull();
    expect(roomStep(top([SERVER], { full: { ...FULL, needs: 'hold' } }), on)).toBeNull();
    expect(roomStep(top([SERVER], { full: { ...FULL, needs: 'profit' } }), on)).toBeNull();
  });
});
