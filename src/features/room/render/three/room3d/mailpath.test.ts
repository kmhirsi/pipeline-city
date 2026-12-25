import { describe, expect, it } from 'vitest';
import { keyPose, letterPose } from './mailpath';

const STAGE = { x: 0, y: 1000, z: 0 },
  END = { at: { x: 2000, y: 0, z: 500 }, from: { x: 0, y: 700, z: 0 } };

describe('letterPose', () => {
  it('comes in from the upper west, rests closed, then opens and fades out', () => {
    const start = letterPose(0),
      rest = letterPose(0.3),
      gone = letterPose(1);
    expect(start.x).toBeLessThan(-1000);
    expect(start.y).toBeGreaterThan(1000);
    expect(start.alpha).toBe(0);
    expect(rest.alpha).toBe(1);
    expect(rest.flap).toBe(1);
    expect(letterPose(0.5).flap).toBe(-1);
    expect(gone.alpha).toBe(0);
  });
});

describe('keyPose', () => {
  it('waits in the letter, rises out, and ends on its place, turned to lie flat', () => {
    expect(keyPose(0.1, STAGE, END).phase).toBe('wait');
    expect(keyPose(0.5, STAGE, END).phase).toBe('rise');
    expect(keyPose(0.75, STAGE, END).phase).toBe('carry');
    const end = keyPose(1, STAGE, END);
    expect(end.phase).toBe('settle');
    expect(end.p).toStrictEqual(END.at);
    expect(end.turn).toBe(1);
  });

  it('moves without a jump from the carry to the end', () => {
    const a = keyPose(0.899, STAGE, END).p;
    expect(Math.hypot(a.x - END.at.x, a.y - END.at.y, a.z - END.at.z)).toBeLessThan(20);
  });
});
