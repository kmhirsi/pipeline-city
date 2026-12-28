/* oxlint-disable import/max-dependencies -- the room, its keys and the sounds they make */
import { Vector3 } from 'three';
import { describe, expect, it, test } from 'vitest';
import * as contacts from '@/app/audio/contacts';
import { HOME } from '@/core/render/three/stand';
import { CASE, MONITOR, setLayoutTier } from '@/features/board/render/layout/layout';
import { CASE_FRONT } from '../roomplan';
import { CARRY_S } from './carry';
import { landingOf } from './heapkeys';
import { keyInAir, mailStep, setKeys, toPort } from './keys';
import { endsFrom, largestStep, logKey, nearest, placeOf, play, roomWith, wayIn } from './keys.testkit';
import { PORT_END } from './portkey';

const PORT = new Vector3(PORT_END.at.x, PORT_END.at.y, PORT_END.at.z);
const HALF_KEY = 480;

/** Is a key's centre so near the case or the monitor that the key could touch it? (The last stretch goes into the port on purpose.) */
const touches = (p: Vector3): boolean =>
  (p.z < CASE_FRONT + HALF_KEY && p.x > CASE.x - HALF_KEY && p.distanceTo(PORT) > 950) ||
  (p.z < CASE_FRONT && p.x < MONITOR.x + MONITOR.w + HALF_KEY);

describe('a key carried to the port', () => {
  it.each([1, 2, 3])('sets out from its own place, whichever key it is (key %i)', (id) => {
    const tray = [logKey(1), logKey(2), logKey(3)],
      { room, heap } = roomWith(tray),
      from = placeOf(room, heap, id),
      left = tray.filter((k) => k.id !== id);
    setKeys(room, left, logKey(id));
    expect(room.carries[0]?.key.position.distanceTo(from)).toBeCloseTo(0, 6);
    expect(keyInAir(room)).toBe(id);
    expect(heap.lying).toHaveLength(2);
    expect(endsFrom(play(room, CARRY_S + 0.1), PORT)[1]).toBeLessThan(5);
    expect(keyInAir(room)).toBeNull();
    expect(room.keys.children).toHaveLength(0);
  });

  it('moves with no jump, and straight along the port over the last stretch', () => {
    const { room } = roomWith([logKey(1)]);
    setKeys(room, [], logKey(1));
    const ps = play(room, CARRY_S + 0.1),
      last = ps.filter((p) => p.distanceTo(PORT) < 190),
      off = last.map((p) => Math.hypot(p.y - PORT.y, p.z - PORT.z));
    expect(largestStep(ps)).toBeLessThan(600);
    expect(last.length).toBeGreaterThan(5);
    expect(Math.max(...off)).toBeLessThan(1);
  });

  it('is in the port at once in a loaded game', () => {
    const { room } = roomWith([logKey(2)], logKey(1));
    expect(room.carries).toHaveLength(0);
    expect(keyInAir(room)).toBeNull();
  });

  it('keeps a letter that brought it playing on when it is taken out of it', () => {
    const { room } = roomWith([]);
    setKeys(room, [logKey(1)], null);
    expect(room.flights).toHaveLength(1);
    setKeys(room, [], logKey(1));
    expect(room.flights).toHaveLength(1);
    play(room, CARRY_S + 0.1);
    expect(room.carries).toHaveLength(0);
  });
});

/** What is reported while `act` runs. */
function heard(act: () => void): contacts.Contact[] {
  const out: contacts.Contact[] = [];
  contacts.hearContacts((c) => {
    out.push(c);
  });
  act();
  contacts.hearContacts(null);
  return out;
}

describe('what is heard of a key', () => {
  it('is that it is home in the port as it gets there, not when it sets out', () => {
    const { room } = roomWith([logKey(1)]);
    setKeys(room, [], logKey(1));
    expect(
      heard(() => {
        play(room, CARRY_S / 3);
      }),
    ).toStrictEqual([]);
    expect(
      heard(() => {
        play(room, CARRY_S);
      }),
    ).toStrictEqual([{ what: 'key', at: 'in' }]);
  });

  it('is that it lies on the desk when it comes back unserved', () => {
    const { room } = roomWith([], logKey(1));
    setKeys(room, [logKey(1)], null);
    expect(
      heard(() => {
        play(room, CARRY_S + 0.1);
      }),
    ).toStrictEqual([{ what: 'key', at: 'lie' }]);
  });

  it('is its letter as it opens, then the key on the heap', () => {
    const { room } = roomWith([]);
    setKeys(room, [logKey(1)], null);
    const all = heard(() => {
      for (let i = 0; i < 600; i++) {
        mailStep(room, i / 60, 1 / 60);
      }
    });
    expect(all).toStrictEqual([
      { what: 'letter', at: 'open' },
      { what: 'key', at: 'lie' },
    ]);
  });
});

describe('a key that leaves the port', () => {
  it('goes back to its place when its job is not done: no letter', () => {
    const { room, heap } = roomWith([], logKey(1));
    setKeys(room, [logKey(1)], null);
    expect(room.flights).toHaveLength(0);
    expect(heap.lying).toHaveLength(0);
    const ps = play(room, CARRY_S + 0.1);
    expect(endsFrom(ps, PORT)[0]).toBeLessThan(20);
    expect(endsFrom(ps, placeOf(room, heap, 1))[1]).toBeLessThan(5);
    expect(heap.lying).toHaveLength(1);
  });

  it('turns round in the air when it is called back, and again', () => {
    const { room, heap } = roomWith([logKey(1)]);
    setKeys(room, [], logKey(1));
    const a = play(room, 0.4);
    setKeys(room, [logKey(1)], null);
    const b = play(room, 0.2);
    setKeys(room, [], logKey(1));
    const all = [...a, ...b, ...play(room, CARRY_S + 0.3)];
    expect(largestStep(all)).toBeLessThan(600);
    expect(endsFrom(all, PORT)[1]).toBeLessThan(5);
    expect(heap.lying).toHaveLength(0);
    expect(room.carries).toHaveLength(0);
  });

  it('fades out on its way when its client takes it back', () => {
    const { room } = roomWith([], logKey(1));
    setKeys(room, [logKey(1)], null);
    play(room, 0.3);
    setKeys(room, [], null);
    expect(play(room, 0.15)).toHaveLength(9);
    play(room, 0.1);
    expect(room.carries).toHaveLength(0);
    expect(room.keys.children).toHaveLength(0);
  });

  it('goes out in its letter once its job is done, also while the game is paused', () => {
    const { room } = roomWith([], logKey(1));
    setKeys(room, [], null);
    expect(room.flights.map((f) => f.out)).toStrictEqual([true]);
    play(room, 0.5);
    expect(room.flights[0]?.key.position.x).toBeLessThan(PORT.x - 500);
    play(room, 3);
    expect(room.flights).toHaveLength(0);
    expect(room.keys.children).toHaveLength(0);
  });

  it('waits to be in the port before its letter takes it', () => {
    const { room } = roomWith([logKey(1)]);
    setKeys(room, [], logKey(1));
    play(room, 0.2);
    setKeys(room, [], null);
    expect([room.carries.length, room.flights[0]?.t]).toStrictEqual([1, 0]);
    play(room, CARRY_S);
    expect(room.carries).toHaveLength(0);
    expect(room.flights[0]?.t).toBeGreaterThan(0);
  });

  it('keeps clear of the next key, which comes in as it goes', () => {
    const { room } = roomWith([logKey(2)], logKey(1));
    setKeys(room, [logKey(1)], logKey(2));
    expect(room.carries.map((c) => c.id)).toStrictEqual([2, 1]);
    expect(nearest(room)).toBeGreaterThan(500);
  });
});

test('a key in its letter is framed where it comes to lie, until it lies there', () => {
  const { room, heap } = roomWith([logKey(1)]);
  setKeys(room, [logKey(1), logKey(2)], null);
  expect(landingOf(room, 1)).toBeNull();
  const { x, y, z } = placeOf(room, heap, 2);
  expect(landingOf(room, 2)).toStrictEqual({ x, y, z });
  room.flights = [];
  expect(landingOf(room, 2)).toBeNull();
});

test.each([
  [0, 0],
  [1, 1],
  [4, 1],
  [8, 2],
  [64, 3],
])('at game speed %i a new letter plays at %i times its pace', (speed, pace) => {
  const { room } = roomWith([]);
  setKeys(room, [logKey(1)], null);
  mailStep(room, 10, 0.1);
  mailStep(room, 10 + speed * 0.1, 0.1);
  expect(room.flights[0]?.t).toBeCloseTo(pace * 0.1, 6);
});

test.each([0, 1, 2, 3])('the ways into the port keep clear of the case and the monitor (tier %i)', (t) => {
  setLayoutTier(t, t);
  const near = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((id) => wayIn(id)).filter((p) => touches(p));
  setLayoutTier(3, 3);
  expect(near).toStrictEqual([]);
});

describe('the port of another PC', () => {
  const PC2 = { x: -36_000, y: -6000, z: -1200, turn: 0 },
    PORT2 = PORT.clone().add(new Vector3(PC2.x, PC2.y, PC2.z));

  it('takes no key along: the last PC keeps the one in its port, and nothing moves', () => {
    const { room } = roomWith([logKey(2)], logKey(1));
    toPort(room, PC2);
    setKeys(room, [logKey(2)], logKey(3));
    expect([room.carries, room.flights]).toStrictEqual([[], []]);
    toPort(room, HOME);
    setKeys(room, [logKey(2)], logKey(1));
    expect([room.carries, room.flights]).toStrictEqual([[], []]);
  });

  it('is where the next key goes, round that case’s corner, with no jump', () => {
    const { room } = roomWith([logKey(1)]);
    toPort(room, PC2);
    setKeys(room, [logKey(1)], null);
    setKeys(room, [], logKey(1));
    const ps = play(room, 3);
    expect(endsFrom(ps, PORT2)[1]).toBeLessThan(5);
    expect(keyInAir(room)).toBeNull();
    expect(largestStep(ps)).toBeLessThan(1600);
  });
});
