import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QUICK_TASKS } from '@/features/sandbox/sim/benchtasks';

const KEY = 'pipeline-city.marks';

const results = Object.fromEntries(QUICK_TASKS.map((id) => [id, { id, score: 3500, seconds: 1 }]));
const cheap = { results, price: 30_000, loadW: 400, fans: 8 },
  quiet = { results, price: 90_000, loadW: 400, fans: 1 };

/** The module as a new page has it. */
async function page() {
  vi.resetModules();
  return import('./heldMarks');
}

describe('the marks of the build challenges', () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => kept.set(k, v),
    });
  });

  it('come once each, add up and stay for the next page', async () => {
    const one = await page();
    expect(one.earnMarks(cheap)).toBe(true);
    expect(one.earnMarks(cheap)).toBe(false);
    expect(one.earnMarks(quiet)).toBe(true);
    const two = await page();
    expect([...two.buildMarks.value]).toStrictEqual(['cheap', 'quiet']);
    expect(two.earnMarks(cheap)).toBe(false);
  });

  it('read a damaged list as no marks, and leave out a mark that is not known', async () => {
    kept.set(KEY, '{');
    const broken = await page();
    expect(broken.buildMarks.value.size).toBe(0);
    kept.set(KEY, '["quiet","gone"]');
    const old = await page();
    expect([...old.buildMarks.value]).toStrictEqual(['quiet']);
  });
});
