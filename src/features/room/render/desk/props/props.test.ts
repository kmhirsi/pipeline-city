import { assert, describe, expect, it, vi } from 'vitest';
import { FillGradient, Graphics, Texture } from 'pixi.js';
import {
  KEY_LEN,
  KEY_LEN_PLUGGED,
  WORKLOAD_COLOURS,
  drawKeyTimer,
  keyTimerSpot,
  lanyardColour,
  pluggedKeyArt,
} from './props';
import type { KeySnap } from '@/worker/game/game';
import { key as keySnap } from '@/core/ui/testdata';
import type { Theme } from '@/core/render/theme';

// The labels go through Pixi's Text (a canvas): only the shapes matter here.
// Labels are texts that never measure themselves here, with empty bounds like the empty containers they stood in for before.
vi.mock(import('@/core/render/ink'), async (orig) => {
  const pixi = await import('pixi.js');
  class BareText extends pixi.Text {
    protected override updateBounds(): void {
      this._bounds.clear();
    }
  }
  return { ...(await orig()), label: (str: string) => new BareText({ text: str }) };
});
// gradient fills draw on a canvas, which the tests do not have: here a gradient is a flat white texture
vi.spyOn(FillGradient.prototype, 'buildGradient').mockImplementation(function flat(this: FillGradient) {
  this.texture = Texture.WHITE;
});

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

const DARK: Theme = {
  bg: '#04060f',
  board: '#081628',
  trace: '#1e4270',
  sub: '#0d1636',
  die: '#111b46',
  pin: '#d4af5f',
  tile: '#18245c',
  ink: '#e2eaff',
  mute: '#8a97c2',
  line: '#2a366a',
  dot: '#18214a',
  on: '#08102a',
  alu: '#3be3ff',
  mul: '#a68bff',
  ld: '#ffc247',
  st: '#6dffa6',
  br: '#ff55dc',
  bad: '#ff5a78',
};

/** A queued key of the log workload, with `o` over it. */
const key = (o: Partial<KeySnap>) =>
  keySnap({
    id: 1,
    label: '#1 log',
    template: 'cli.log',
    type: 'log',
    jobNo: 1,
    arrivalTick: 0,
    deadlineTick: 100,
    age: 0,
    late: false,
    done: false,
    result: '',
    stage: 'tray',
    cls: 'cli',
    ...o,
  });

describe('the key in the USB port', () => {
  it('is cut at the port by a mask on a wrapper, never on the stick board.ts bakes to a texture (a mask on the baked container blanked the key at every far zoom)', () => {
    const art = pluggedKeyArt(DARK, key({ age: 5 })),
      o = must(art.objs[0]);
    expect(Boolean(o.vec.mask)).toBe(false);
    expect(o.vec.parent).not.toBe(o.node); // inside a wrapper...
    assert.exists(o.vec.parent);
    expect(o.vec.parent.parent).toBe(o.node);
    expect(Boolean(o.vec.parent.mask)).toBe(true); // ...which carries the mask
  });
});

/** Half the stick's length and its plug's, plugged in (compact) or full size. */
const stickOf = (compact: boolean): { half: number; plugL: number } =>
  compact ? { half: KEY_LEN_PLUGGED / 2, plugL: 200 } : { half: KEY_LEN / 2, plugL: 220 };

describe('the key: a colour for the workload, a dial for the time', () => {
  it('every workload kind has its own colour (an unknown one a neutral)', () => {
    const cols = Object.values(WORKLOAD_COLOURS);
    expect(new Set(cols).size).toBe(cols.length);
    for (const t of ['log', 'calc', 'checksum', 'scan', 'db', 'web', 'secure', 'gpu', 'npu', 'hpc']) {
      expect(Boolean(WORKLOAD_COLOURS[t]), `kind ${t}`).toBe(true);
    }
    expect(lanyardColour(key({ type: 'db' }))).toBe(WORKLOAD_COLOURS['db']);
    expect(lanyardColour(key({ type: 'zzz' }))).toMatch(/^#/u);
  });

  it.each([false, true])(
    'the dial (compact %s) sits inside the stick body, clear of the keyring and the collar',
    (compact) => {
      const sp = keyTimerSpot(compact),
        { half, plugL } = stickOf(compact);
      expect(sp.x - sp.r).toBeGreaterThan(-half + 102); // east of the keyring cap and the text's start
      expect(sp.x + sp.r).toBeLessThan(half - plugL - 54); // west of the collar band
      expect(sp.r).toBeLessThan(230 / 2 - 10); // and inside the body's height
    },
  );

  it('the dial is eaten as the age runs, ends empty when late, and a key with its result has none', () => {
    const g = new Graphics(),
      draw = (o: Partial<KeySnap>) => {
        drawKeyTimer(g, DARK, { key: key(o), compact: false });
        return g.context.instructions.length;
      };
    const fresh = draw({ age: 0 }),
      half = draw({ age: 50 }),
      late = draw({ age: 120, late: true }),
      done = draw({ done: true });
    expect(fresh).toBeGreaterThan(0);
    expect(half).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(0);
    expect(done).toBe(0);
  });
});
