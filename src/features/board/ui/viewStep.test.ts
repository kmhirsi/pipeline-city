import { describe, expect, it } from 'vitest';
import { stepAt } from './viewStep';

// The board's share of the free area at each flight, measured in the game (the room, the case, the board, the die).
describe('the View ladder lights the step the camera is at', () => {
  it.each([
    [0.229, 'room'],
    [0.261, 'room'],
    [0.416, 'case'],
    [0.433, 'case'],
    [0.556, 'board'],
    [0.956, 'board'],
    [7.676, 'chip'],
  ] as const)('a share of %f, away from the room view, is the step %s', (share, step) => {
    expect(stepAt(share, false)).toBe(step);
  });

  // 390 x 844 and 844 x 390: the room flight leaves the board at 0.42 of the free area, the same as the case flight.
  it('on a phone the room view is the Room step, not the Case step its size says', () => {
    expect(stepAt(0.422, true)).toBe('room');
    expect(stepAt(0.422, false)).toBe('case');
  });

  it('the room view wins at any size, so the step is lit from the start of the flight back', () => {
    expect(stepAt(6.4, true)).toBe('room');
  });
});
