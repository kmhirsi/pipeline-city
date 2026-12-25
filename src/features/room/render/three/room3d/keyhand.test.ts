import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CASE } from '@/features/board/render/layout/layout';
import { CASE_FRONT } from '../roomplan';
import { letGoKey, moveKey, takeKey } from './keyhand';
import { mailStep, setKeys } from './keys';
import { endsFrom, largestStep, logKey, placeOf, play, roomWith } from './keys.testkit';
import { PORT_END } from './portkey';
import type { RoomParts } from './types';

const DT = 1 / 60,
  PORT = new Vector3(PORT_END.at.x, PORT_END.at.y, PORT_END.at.z),
  BY_PORT = new Vector3(PORT.x - 500, PORT.y - 300, PORT.z + 400),
  OUT = new Vector3(PORT.x + 2000, PORT.y - 1000, CASE_FRONT + 1500);

/** Step `secs`; where the key in the hand is on each frame. */
const hold = (room: RoomParts, secs: number): Vector3[] =>
  Array.from({ length: Math.round(secs / DT) }, () => {
    mailStep(room, 0, DT);
    return room.hand ? [room.hand.key.position.clone()] : [];
  }).flat();

/** A room whose key 1 is in the hand, held at `at`. */
function holding(at: Vector3): ReturnType<typeof roomWith> {
  const r = roomWith([logKey(1), logKey(2)]);
  takeKey(r.room, 1);
  moveKey(r.room, at, false);
  hold(r.room, 0.5);
  return r;
}

describe('a key in the hand', () => {
  it('leaves the heap from its own place and follows the pointer', () => {
    const { room, heap } = roomWith([logKey(1), logKey(2)]),
      from = placeOf(room, heap, 1);
    expect(takeKey(room, 1)).toBe(true);
    expect(room.hand?.key.position.distanceTo(from)).toBeCloseTo(0, 6);
    expect(heap.parts[0]?.count).toBe(1);
    moveKey(room, OUT, false);
    expect(endsFrom(hold(room, 0.5), OUT)[1]).toBeLessThan(5);
  });

  it('is not taken when it is not there', () => {
    const { room } = roomWith([logKey(1)]);
    expect(takeKey(room, 7)).toBe(false);
    expect(room.hand).toBeNull();
  });

  it('goes back to its place when it is let go beside the port', () => {
    const { room, heap } = holding(OUT);
    letGoKey(room, false);
    const ps = hold(room, 0.5);
    expect(largestStep(ps)).toBeLessThan(900);
    expect(room.hand).toBeNull();
    expect(room.keys.children).toHaveLength(0);
    expect(heap.parts[0]?.count).toBe(2);
    expect(endsFrom(ps, placeOf(room, heap, 1))[1]).toBeLessThan(100);
  });

  it('goes into the port from where the hand let it go', () => {
    const { room } = holding(BY_PORT);
    letGoKey(room, true);
    setKeys(room, [logKey(2)], logKey(1));
    expect(room.hand).toBeNull();
    expect(room.carries[0]?.key.position.distanceTo(BY_PORT)).toBeLessThan(5);
    const ps = play(room, 1);
    expect(largestStep(ps)).toBeLessThan(200);
    expect(endsFrom(ps, PORT)[1]).toBeLessThan(5);
    expect(room.keys.children).toHaveLength(0);
  });

  it('goes back when the game does not take it', () => {
    const { room, heap } = holding(BY_PORT);
    letGoKey(room, true);
    hold(room, 0.9);
    expect(room.hand?.home).toBeNull();
    hold(room, 0.6);
    expect(room.hand).toBeNull();
    expect(heap.parts[0]?.count).toBe(2);
  });

  it('goes all the way back to the heap when it is called back on its way in', () => {
    const { room, heap } = holding(BY_PORT);
    letGoKey(room, true);
    setKeys(room, [logKey(2)], logKey(1));
    play(room, 0.1);
    setKeys(room, [logKey(1), logKey(2)], null);
    const ps = hold(room, 1);
    expect(endsFrom(ps, BY_PORT)[0]).toBeLessThan(200);
    expect(endsFrom(ps, placeOf(room, heap, 1))[1]).toBeLessThan(100);
    expect([room.carries.length, room.keys.children.length, heap.parts[0]?.count]).toStrictEqual([0, 0, 2]);
  });

  it('keeps out of the case on its way home from beside the port', () => {
    const { room } = holding(BY_PORT);
    letGoKey(room, false);
    const inside = hold(room, 0.5)
      .filter((p) => p.z < CASE_FRONT + 200)
      .filter((p) => p.x > CASE.x - 480);
    expect(inside).toStrictEqual([]);
  });
});

describe('a key that expires', () => {
  it('fades where it lies, and is gone', () => {
    const { room, heap } = roomWith([logKey(1), logKey(2)]),
      at = placeOf(room, heap, 1);
    setKeys(room, [logKey(2)], null);
    const ps = play(room, 0.38);
    expect(ps).toHaveLength(23);
    expect(Math.max(...endsFrom(ps, at))).toBeCloseTo(0, 6);
    play(room, 0.1);
    expect([room.carries.length, room.keys.children.length]).toStrictEqual([0, 0]);
  });

  it('fades out of the hand', () => {
    const { room } = holding(OUT);
    setKeys(room, [logKey(2)], null);
    expect(room.hand).toBeNull();
    expect(room.carries[0]?.key.position.distanceTo(OUT)).toBeLessThan(5);
  });
});
