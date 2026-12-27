// A tutorial target in the case opens its side panel: a part, or the slot that it fills; what is reached from outside does not.
import { afterEach, describe, expect, it } from 'vitest';
import { Group } from 'three';
import { snapshot } from '@/app/store';
import { tag } from '@/core/render/three/pick';
import { dev } from '@/core/ui/testdata';
import { inCase } from './panel';
import { twoPcs } from './pcs.testkit';
import type { Core } from './world';

afterEach(() => {
  snapshot.value = null;
});

/** The world whose PC in focus holds a processor (`dev1` in the slot `cpu0`), a USB port and a key. */
function world(): Core {
  const { c, one, s } = twoPcs();
  one.root.add(...['dev1', 'usb', 'key:1'].map((x) => tag(new Group(), x)));
  snapshot.value = { ...s, devices: [dev({ id: 'dev1', slot: 'cpu0' })] };
  return c;
}

describe('a target in the case', () => {
  it('is a part, or the slot that a part fills', () => {
    const c = world();
    expect([inCase(c, 'dev1'), inCase(c, 'cpu0')]).toStrictEqual([true, true]);
  });

  it('is not a port on the outside, a key or a thing of the interface', () => {
    const c = world();
    expect(['usb', 'key:1', 'hud:shop'].map((x) => inCase(c, x))).toStrictEqual([false, false, false]);
  });
});
