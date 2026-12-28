import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { booted } from '@/app/boot';
import { QUIET_MS, endWorker } from './endworker';

beforeEach(() => {
  vi.useFakeTimers();
  booted.value = false;
});
afterEach(() => {
  vi.useRealTimers();
  booted.value = false;
});

test('a worker ends some time after the game shows, not while the page boots', () => {
  const terminate = vi.fn<() => void>();
  endWorker({ terminate });
  vi.advanceTimersByTime(QUIET_MS * 10);
  expect(terminate).not.toHaveBeenCalled();
  booted.value = true;
  vi.advanceTimersByTime(QUIET_MS - 1);
  expect(terminate).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(terminate).toHaveBeenCalledOnce();
});

test('later in the game it ends after the same time', () => {
  booted.value = true;
  const terminate = vi.fn<() => void>();
  endWorker({ terminate });
  expect(terminate).not.toHaveBeenCalled();
  vi.advanceTimersByTime(QUIET_MS);
  expect(terminate).toHaveBeenCalledOnce();
});
