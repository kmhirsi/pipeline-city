import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { TYPE_IDS, typeLevel } from './clientTypes';
import { MARKET, MINUTE, NEWS, RIVAL } from './config';
import { landNews, planNews, rivalsAnswer } from './news';
import { newBusinessRng, newState } from './state';
import type { BusinessState, PerType } from './types';

function market(): BusinessState {
  const s = newState();
  s.marketOpened = 600;
  return s;
}

/** The first news of a market, as text. */
function tell(seed: number): string {
  const s = market();
  planNews(s, newBusinessRng(seed), { tick: 600, level: 9 });
  return JSON.stringify(s.news);
}

/** An even pull in each type but Web. */
const pull = (web: number): PerType => ({ everyday: 1, data: 1, web, secure: 1, compute: 1, maths: 1 });

describe('the news', () => {
  it('a change is known ahead of time and comes true as it was told', () => {
    const s = market();
    planNews(s, newBusinessRng(3), { tick: 600, level: 5 });
    expect(s.news).toHaveLength(NEWS.ahead);
    const first = must(s.news[0], 'news');
    const second = must(s.news[1], 'news');
    expect(first.at).toBe(600 + NEWS.first * MINUTE);
    expect(second.at).toBeGreaterThan(first.at);
    const { type } = first;
    landNews(s, first.at - 1);
    expect(s.types[type].goal).toBe(1);
    landNews(s, first.at);
    expect(s.types[type].goal).toBeCloseTo(must(first.mul, 'change'), 9);
    expect(first.up).toBe(must(first.mul, 'change') > 1);
  });

  it('ten hours of news stay inside the bounds, on types that the level has', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = market();
      const rng = newBusinessRng(seed);
      const seen = new Set<string>();
      for (let tick = 600; tick < 600 * MINUTE; tick += 10) {
        planNews(s, rng, { tick, level: 5 });
        landNews(s, tick);
        for (const t of TYPE_IDS) {
          expect(s.types[t].goal).toBeGreaterThanOrEqual(MARKET.demand[0] - 1e-6);
          expect(s.types[t].goal).toBeLessThanOrEqual(MARKET.demand[1] + 1e-6);
        }
        for (const n of s.news) {
          seen.add(n.type);
        }
      }
      expect([...seen].toSorted()).toStrictEqual(TYPE_IDS.filter((t) => typeLevel(t) <= 5).toSorted());
    }
  });

  it('the same seed tells the same news', () => {
    expect(tell(5)).toBe(tell(5));
    expect(tell(5)).not.toBe(tell(6));
  });
});

describe('the rivals', () => {
  it('they leave a player alone who takes little', () => {
    const s = market();
    rivalsAnswer(s, { tick: 600, pull: pull(1.1), types: TYPE_IDS });
    expect(s.news).toHaveLength(0);
  });

  it('the strongest one in the type answers a loss, tells it first, and rests before the next', () => {
    const s = market();
    rivalsAnswer(s, { tick: 600, pull: pull(3), types: TYPE_IDS });
    expect(s.news).toHaveLength(1);
    expect(s.news[0]).toMatchObject({
      type: 'web',
      move: { rival: 'quick', kind: 'cut' },
      at: 600 + RIVAL.notice * MINUTE,
    });
    rivalsAnswer(s, { tick: 700, pull: pull(3), types: TYPE_IDS });
    expect(s.news).toHaveLength(1);
    landNews(s, 600 + RIVAL.notice * MINUTE);
    expect(s.rivals.web.quick.cuts).toBe(1);
  });

  it('a cut is taken back once the player takes nothing', () => {
    const s = market();
    s.rivals.web.quick.cuts = 1;
    rivalsAnswer(s, { tick: 600, pull: pull(0.8), types: TYPE_IDS });
    expect(s.news[0]).toMatchObject({ up: false, move: { rival: 'quick', kind: 'raise' } });
  });
});
