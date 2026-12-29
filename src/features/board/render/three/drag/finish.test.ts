// The end of a key's drag on the port of the PC that is not in focus: the key goes to that PC, or the label says why not.
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectCable, plugKeyAt } from '@/app/commands';
import { selected } from '@/app/hover';
import { finishHeld } from './finish';
import type { DragEnv, Release } from './types';

vi.mock<Record<string, unknown>>(import('@/app/commands'), async (real) => ({
  ...(await real()),
  plugKeyAt: vi.fn<() => void>(),
  connectCable: vi.fn<() => void>(),
}));

const isEnv = (x: unknown): x is DragEnv => typeof x === 'object' && x !== null && 'keys' in x;

/** What the drag asks of the scene, with the other PC's port under the pointer. */
function scene(there: ReturnType<DragEnv['otherPort']>) {
  const letGo = vi.fn<(plugs: boolean) => void>(),
    toast = vi.fn<(text: string) => void>(),
    env: unknown = {
      inside: () => true,
      idAt: () => null,
      inMachine: () => false,
      onPort: () => false,
      otherPort: () => there,
      boxOf: () => null,
      toast,
      keys: { take: vi.fn<() => void>(), move: vi.fn<() => void>(), letGo },
      carried: {},
      hand: null,
    };
  assert(isEnv(env));
  return { env, letGo, toast };
}

const HELD = { key: 7, plugged: false, why: 'A key is already in the USB port', name: 'USB key', over: null };
const at = (cancelled = false): Release => ({ cx: 10, cy: 10, cancelled });

beforeEach(() => {
  vi.mocked(plugKeyAt).mockClear();
});

describe('a key let go on the other PC', () => {
  it('goes into that PC, whatever is in the port of the one in focus', () => {
    const { env, letGo } = scene({ machine: 2, why: null });
    finishHeld(env, HELD, at());
    expect(plugKeyAt).toHaveBeenCalledWith(7, 2);
    expect(letGo).toHaveBeenCalledWith(true);
  });

  it('goes back when that port has a key, and says so', () => {
    const { env, letGo, toast } = scene({ machine: 2, why: 'A key is already in its USB port' });
    finishHeld(env, HELD, at());
    expect(plugKeyAt).not.toHaveBeenCalled();
    expect(letGo).toHaveBeenCalledWith(false);
    expect(toast).toHaveBeenCalledWith('A key is already in its USB port', 10, 10);
  });

  it('goes nowhere when the drag is called off', () => {
    const { env } = scene({ machine: 2, why: null });
    finishHeld(env, HELD, at(true));
    expect(plugKeyAt).not.toHaveBeenCalled();
  });
});

/** The scene with this place of a server under the pointer. */
function over(id: string | null) {
  const { env, toast } = scene(null);
  return { env: { ...env, idAt: () => id, inMachine: (x: string, cable: string) => cable.endsWith(x) }, toast };
}

describe('a power cord of a server let go', () => {
  const cord = { cable: 'cord:psu-bay1', name: 'Power cord 2', live: false, over: null };
  beforeEach(() => {
    vi.mocked(connectCable).mockClear();
  });

  it('goes in on its own supply', () => {
    const { env, toast } = over('psu-bay1');
    finishHeld(env, { ...cord, pulled: false }, at());
    expect(connectCable).toHaveBeenCalledWith('cord:psu-bay1');
    expect(toast).not.toHaveBeenCalled();
  });

  it('says where it goes when it is let go beside it, but not when it was only pulled out', () => {
    const { env, toast } = over('psu-bay0');
    finishHeld(env, { ...cord, pulled: true }, at());
    expect(toast).not.toHaveBeenCalled();
    finishHeld(env, { ...cord, pulled: false }, at());
    expect(connectCable).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Drop the plug on its power supply.', 10, 10);
  });
});

describe('a plug that the machine runs on, let go', () => {
  const plug = { cable: 'atx', name: '24-pin power', live: true, pulled: false, stays: true, over: null };

  it('opens its card, which has the press that switches off first; not when the drag is called off', () => {
    const { env } = scene(null);
    finishHeld(env, plug, at(true));
    expect(selected.value).toBeNull();
    finishHeld(env, plug, at());
    expect(selected.value).toBe('cable.atx');
    selected.value = null;
  });
});
