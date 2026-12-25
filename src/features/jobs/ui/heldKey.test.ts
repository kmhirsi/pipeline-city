import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as storeApi from '@/app/store';
import { key, snap } from '@/core/ui/testdata';

const sent = vi.hoisted(() => [] as number[]);
vi.mock(import('@/app/store'), async (load): Promise<typeof storeApi> => {
  const real = await load();
  return {
    ...real,
    plugKey: (id) => {
      sent.push(id);
      return real.plugKey(id);
    },
  };
});
const { snapshot } = await import('@/app/store');
const { heldKey, pickKey } = await import('./heldKey');

const tray = [key({ id: 1 }), key({ id: 2 })];
const busy = snap({ tray, plugged: key({ id: 9 }) });

describe('a pick in the heap list', () => {
  beforeEach(() => {
    snapshot.value = null;
    heldKey.value = null;
    sent.length = 0;
  });

  it('goes straight into a free port', () => {
    snapshot.value = snap({ tray });
    pickKey(2);
    expect(sent).toStrictEqual([2]);
    expect(heldKey.value).toBeNull();
  });

  it('waits while the port is taken, then goes in once', () => {
    snapshot.value = busy;
    pickKey(2);
    snapshot.value = { ...busy };
    expect([sent, heldKey.value]).toStrictEqual([[], 2]);
    snapshot.value = snap({ tray });
    snapshot.value = snap({ tray });
    expect([sent, heldKey.value]).toStrictEqual([[2], null]);
  });

  it('is dropped when the key goes away, cannot run any more, or the game ends', () => {
    for (const next of [
      snap({ tray: [key({ id: 1 })] }),
      snap({ tray: [key({ id: 2, runnable: false })], plugged: key({ id: 9 }) }),
      null,
    ]) {
      snapshot.value = busy;
      pickKey(2);
      snapshot.value = next;
      expect(heldKey.value).toBeNull();
    }
    expect(sent).toStrictEqual([]);
  });

  it('a new pick replaces the one that waits', () => {
    snapshot.value = busy;
    pickKey(1);
    pickKey(2);
    expect(heldKey.value).toBe(2);
  });
});
