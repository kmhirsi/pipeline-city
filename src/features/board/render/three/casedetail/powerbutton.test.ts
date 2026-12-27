import { describe, expect, it } from 'vitest';
import { hearContacts } from '@/app/audio/contacts';
import { mat } from '@/core/render/three/materials';
import { capDepth, PowerButton } from './powerbutton';

type PowerState = Parameters<PowerButton['step']>[0];
const OFF: PowerState = { powered: false, on: false, err: false },
  ON: PowerState = { powered: true, on: true, err: false };
const button = (): { b: PowerButton; glow: () => number } => {
  const on = mat(0),
    b = new PowerButton({ on, err: mat(0) });
  return { b, glow: () => on.emissiveIntensity };
};
const run = (b: PowerButton, s: PowerState, n: number): number[] =>
  Array.from({ length: n }, () => {
    b.step(s, 1 / 60);
    return b.cap.position.y;
  });

describe('the power button', () => {
  it('goes in in 0.06 s and is back 0.12 s later', () => {
    expect(capDepth(0)).toBe(0);
    expect(capDepth(0.06)).toBe(1);
    expect(capDepth(0.12)).toBeCloseTo(0.5, 5);
    expect(capDepth(0.18)).toBeCloseTo(0, 9);
  });

  it('is pressed when the machine is switched, and comes to rest', () => {
    const { b } = button();
    run(b, OFF, 2);
    expect(b.moving).toBe(false);
    const ys = run(b, ON, 30);
    expect(Math.min(...ys)).toBeLessThan(-12);
    expect(ys.at(-1)).toBeCloseTo(0, 9);
    expect(b.moving).toBe(false);
  });

  it('is heard once for each press, and not again while it is still down', () => {
    const { b } = button();
    let n = 0;
    hearContacts(() => {
      n++;
    });
    b.press();
    b.press();
    run(b, OFF, 30);
    expect(n).toBe(1);
    b.press();
    hearContacts(null);
    expect(n).toBe(2);
  });

  it('lights up over 0.2 s', () => {
    const { b, glow } = button();
    run(b, OFF, 1);
    run(b, ON, 6);
    expect(glow()).toBeCloseTo(0.75, 5);
    run(b, ON, 7);
    expect(glow()).toBe(1.5);
  });

  it('shows a machine that already runs as it is: lit, and not pressed', () => {
    const { b, glow } = button();
    expect(run(b, ON, 1)[0]).toBeCloseTo(0, 9);
    expect(glow()).toBe(1.5);
  });
});
