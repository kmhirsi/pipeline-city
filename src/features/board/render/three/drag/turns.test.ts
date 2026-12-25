// How a carried shelf part is turned (`turns.ts`): the same way each time it is asked, for its socket.
import { describe, expect, it } from 'vitest';
import { Quaternion } from 'three';
import { CARRIED_KINDS, LEAN, seatTurn } from './turns';

describe('the turn of a carried part', () => {
  it.each([...CARRIED_KINDS])('%s keeps its turn when a caller leans the one it got', (kind) => {
    const first = seatTurn(kind, '', null),
      was = first.toArray();
    first.premultiply(LEAN);
    expect(seatTurn(kind, '', null).toArray()).toStrictEqual(was);
  });

  it('lays a SATA drive as it lies in the shop, and an M.2 drive flat on the board', () => {
    const shop = new Quaternion();
    expect(seatTurn('storage', 'sata0', null).angleTo(shop)).toBeCloseTo(0);
    expect(seatTurn('storage', 'm2_0', null).angleTo(shop)).toBeCloseTo(Math.PI / 2);
  });
});
