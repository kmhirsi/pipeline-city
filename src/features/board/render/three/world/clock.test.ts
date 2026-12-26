import { expect, test } from 'vitest';
import { DEFAULTS, PRESETS } from '@/app/graphics';
import { DAY_S, START_HOUR } from '@/features/room/render/shell/room';
import { dayStep } from './clock';

test('the day goes on at every tier but Low, where it holds its hour', () => {
  const clock = { day: 0 },
    hours = DAY_S / 24;
  expect(dayStep(clock, { ...DEFAULTS, ...PRESETS.high }, hours)).toBeCloseTo(START_HOUR + 1, 6);
  expect(dayStep(clock, { ...DEFAULTS, ...PRESETS.medium }, hours)).toBeCloseTo(START_HOUR + 2, 6);
  expect(dayStep(clock, { ...DEFAULTS, ...PRESETS.low }, hours)).toBeCloseTo(START_HOUR + 2, 6);
});
