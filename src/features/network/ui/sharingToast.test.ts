// The toast that says that the router shares the clients (sharingToast.ts): once, when it begins by itself.
import { afterEach, expect, test } from 'vitest';
import { snapshot } from '@/app/store';
import { snap } from '@/core/ui/testdata';
import { toasts } from '@/core/ui/toastState';
import type { Sharing } from '../sim/sharing';
import { SHARING_HINT } from './sharingToast';

const split = { everyday: [1], maths: [1], data: [1], web: [1], secure: [1], compute: [1] };
const see = (mode: Sharing, baseTick: number): void => {
  snapshot.value = snap({ baseTick, sharing: { mode, split, idle: null } });
};
const shown = (): boolean => toasts.value.some((t) => t.id === SHARING_HINT.id);

afterEach(() => {
  snapshot.value = null;
  toasts.value = [];
});

test('is silent for a game that is loaded with the sharing on, and for a player who sets it himself', () => {
  see('on', 1000);
  see('hand', 1001);
  see('on', 1002);
  expect(shown()).toBe(false);
});

test('speaks when the second machine comes on the network', () => {
  see('wait', 2000);
  expect(shown()).toBe(false);
  see('on', 2001);
  expect(shown()).toBe(true);
});
