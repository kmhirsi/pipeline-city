// The hole in the dim layer (pointerDraw.ts `drawHole`): what a card that holds the clock speaks of stays lit.
import { describe, expect, it } from 'vitest';
import { drawHole } from './pointerDraw';

/** The parts of the dim layer that `drawHole` writes to, and how often it wrote. */
function fakeDim() {
  const vars: Record<string, string> = {};
  const seen = { vars, plate: false, writes: 0 };
  const dim: unknown = {
    dataset: {},
    classList: {
      toggle: (_: string, on: boolean) => {
        seen.plate = on;
      },
    },
    style: {
      setProperty: (name: string, value: string) => {
        vars[name] = value;
        seen.writes += 1;
      },
    },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the test's stand-in for the element: only what the code writes
  return { dim: dim as HTMLElement, seen };
}

describe('the hole in the dim layer', () => {
  it('has the four edges of the target, and is written only when the target moved', () => {
    const { dim, seen } = fakeDim();
    drawHole(dim, { world: null, rect: { x: 10.4, y: 20, w: 100, h: 40 }, hud: true, plate: true });
    expect(seen.vars).toStrictEqual({
      '--hole-l': '10px',
      '--hole-t': '20px',
      '--hole-r': '110px',
      '--hole-b': '60px',
    });
    expect(seen.plate).toBe(true);
    drawHole(dim, { world: null, rect: { x: 10.4, y: 20, w: 100, h: 40 }, hud: true, plate: true });
    expect(seen.writes, 'the same place writes nothing').toBe(4);
  });

  it('closes when there is no target', () => {
    const { dim, seen } = fakeDim();
    drawHole(dim, { world: null, rect: { x: 0, y: 0, w: 10, h: 10 }, hud: true });
    drawHole(dim, null);
    expect(seen.vars).toStrictEqual({ '--hole-l': '', '--hole-t': '', '--hole-r': '', '--hole-b': '' });
  });
});
