import { describe, expect, it } from 'vitest';
import { clip, levelAt } from './perfLevel';

const free = { x: 0, y: 0, w: 1600, h: 800 };
const far = { share: 0.41, room: false, free, parts: [] };
/** A part in the middle of the view that fills this share of its height. */
const middle = (id: string, share: number) => ({
  id,
  rect: { x: 700, y: 400 - 400 * share, w: 200, h: 800 * share },
});
/** The board fills the view and the processor this share of it. */
const near = (share: number) => ({ ...far, share: 1, parts: [middle('cpu', share)] });

describe('the level of the Performance overlay', () => {
  it('follows the size of the board', () => {
    const levels = [0.22, 0.41, 0.56, 7].map((share) => levelAt({ ...far, share }, null));
    expect(levels).toStrictEqual(['room', 'case', 'board', 'board']);
  });

  it('is the room at the room view, however large the machine is on a phone', () => {
    expect(levelAt({ ...far, share: 0.5, room: true }, 'case')).toBe('room');
  });

  it('does not flip while the camera rests at a border', () => {
    const at = [0.47, 0.49, 0.48, 0.5].map((share) => levelAt({ ...far, share }, 'case'));
    expect(at).toStrictEqual(['case', 'case', 'case', 'case']);
    expect(levelAt({ ...far, share: 0.53 }, 'case')).toBe('board');
    expect(levelAt({ ...far, share: 0.47 }, 'board')).toBe('board');
  });

  it('is one part when that part fills the view', () => {
    expect(levelAt(near(0.5), 'board')).toBe('board');
    expect(levelAt(near(0.7), 'board')).toBe('part:cpu');
    expect(levelAt(near(0.55), 'part:cpu')).toBe('part:cpu');
    expect(levelAt(near(0.45), 'part:cpu')).toBe('board');
  });

  it('means the smaller of two parts that both fill the view, and only one under its centre', () => {
    const beside = { id: 'gpu', rect: { x: 0, y: 0, w: 600, h: 800 } };
    const parts = [middle('ram', 2), middle('cpu', 0.8), beside];
    expect(levelAt({ ...far, share: 1, parts }, 'board')).toBe('part:cpu');
    expect(levelAt({ ...far, share: 1, parts: [beside] }, 'board')).toBe('board');
  });

  it('never speaks of one part from the case view', () => {
    expect(levelAt({ ...far, parts: [middle('gpu', 0.9)] }, 'case')).toBe('case');
  });
});

describe('the part of a rect in the free area', () => {
  it('cuts it, and is null outside', () => {
    expect(clip({ x: -50, y: 700, w: 100, h: 200 }, free)).toStrictEqual({ x: 0, y: 700, w: 50, h: 100 });
    expect(clip({ x: 1700, y: 0, w: 10, h: 10 }, free)).toBeNull();
  });
});
