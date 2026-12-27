import { afterEach, expect, test } from 'vitest';
import { DEFAULTS, PRESETS } from '@/app/graphics';
import { MENU_HOUR } from '@/app/menu/shot';
import { behindMenu, snapshot } from '@/app/store';
import { snap } from '@/core/ui/testdata';
import { DAY_S, START_HOUR } from '@/features/room/render/shell/room';
import { dayStep } from './clock';

afterEach(() => {
  snapshot.value = null;
  behindMenu.value = false;
});

test('the day goes on at every tier but Low, where it holds its hour', () => {
  snapshot.value = snap({});
  const clock = { day: 0 },
    hours = DAY_S / 24;
  expect(dayStep(clock, { ...DEFAULTS, ...PRESETS.high }, hours)).toBeCloseTo(START_HOUR + 1, 6);
  expect(dayStep(clock, { ...DEFAULTS, ...PRESETS.medium }, hours)).toBeCloseTo(START_HOUR + 2, 6);
  expect(dayStep(clock, { ...DEFAULTS, ...PRESETS.low }, hours)).toBeCloseTo(START_HOUR + 2, 6);
});

test('behind the menu the day runs to the hour of the menu, the short way, and stands there', () => {
  snapshot.value = snap({});
  behindMenu.value = true;
  const g = { ...DEFAULTS, ...PRESETS.high },
    clock = { day: 0 };
  let hour = 0;
  for (let i = 0; i < 600; i++) {
    hour = dayStep(clock, g, 1 / 60);
  }
  expect(hour).toBeCloseTo(MENU_HOUR, 3);
  expect(dayStep(clock, g, 10)).toBeCloseTo(MENU_HOUR, 3);
});
