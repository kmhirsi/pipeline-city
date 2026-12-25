import { beforeEach, describe, expect, it, vi } from 'vitest';
import { airflowLens, networkLens, powerLens } from './hover';

const mem = new Map<string, string>();
const fresh = async () => {
  vi.resetModules();
  return import('./statusOverlay');
};

describe('the Status overlay switch', () => {
  beforeEach(() => {
    mem.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    });
  });

  it('is on by default, and the choice is remembered', async () => {
    const a = await fresh();
    expect(a.statusOverlay.value).toBe(true);
    a.toggleStatusOverlay();
    const b = await fresh();
    expect(b.statusOverlay.value).toBe(false);
  });

  it('works for the session when the storage is blocked', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    const a = await fresh();
    expect(a.statusOverlay.value).toBe(true);
    a.toggleStatusOverlay();
    expect(a.statusOverlay.value).toBe(false);
  });

  it('leaves the other overlays alone', async () => {
    const a = await fresh();
    powerLens.value = true;
    a.toggleStatusOverlay();
    a.toggleStatusOverlay();
    expect([powerLens.value, airflowLens.value, networkLens.value]).toStrictEqual([true, false, false]);
    powerLens.value = false;
  });
});
