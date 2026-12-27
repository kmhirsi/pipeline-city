import { describe, expect, it } from 'vitest';
import { atRack, coverOf, heldStep, shareInside, stepAt } from './viewStep';

describe('a step that is held at a border', () => {
  it('stays until the camera is clearly over it', () => {
    expect([0.48, 0.5, 0.53].map((share) => heldStep(share, false, 'case'))).toStrictEqual(['case', 'case', 'board']);
    expect([0.5, 0.47, 0.44].map((share) => heldStep(share, false, 'board'))).toStrictEqual(['board', 'board', 'case']);
  });

  it('gives way to the room view at once, and starts from the size', () => {
    expect(heldStep(0.5, true, 'case')).toBe('room');
    expect(heldStep(0.5, false, null)).toBe('board');
  });
});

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

describe('the Rack step', () => {
  it('lights while a rack fills half of the free area, and more of it than the board', () => {
    expect([atRack(0.8, 0.1), atRack(0.4, 0.1), atRack(0.6, 0.9)]).toStrictEqual([true, false, false]);
  });

  it('counts only what shows of the rack: one that lies under the picture is a strip', () => {
    const area = { x: 0, y: 0, w: 1000, h: 500 };
    expect(shareInside({ x: 100, y: 480, w: 700, h: 600 }, area)).toBe(0);
    expect(shareInside({ x: 100, y: -500, w: 700, h: 800 }, area)).toBeCloseTo(0.7);
    expect(shareInside({ x: 400, y: 30, w: 180, h: 440 }, area)).toBeCloseTo(0.88);
  });

  it('knows on a phone, where the case and the rack under it are as wide as the picture, which one shows more', () => {
    const phone = { x: 0, y: 48, w: 390, h: 692 },
      pc = { x: 35, y: 262, w: 325, h: 312 },
      rack = { x: 38, y: 625, w: 310, h: 300 };
    expect(coverOf(rack, phone)).toBeLessThan(coverOf(pc, phone));
  });
});
