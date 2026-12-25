import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '@/worker/protocol';
import { ScreenFeed } from './feed';
import { job, osOf, snap, TEXT_MONITOR } from './testutil';
import type { ScreenImage } from './types';

/** The words the screen drew, in order. */
let words: string[] = [];

// a 2D context that takes any call, measures text by its length and keeps the words
const ctx: unknown = new Proxy(
  {},
  {
    get(_t, name) {
      if (name === 'measureText') {
        return (t: string) => ({ width: t.length * 10 });
      }
      if (name === 'fillText') {
        return (t: string) => words.push(t);
      }
      return name === 'createLinearGradient' || name === 'createRadialGradient'
        ? () => ({ addColorStop: () => null })
        : () => null;
    },
    set: () => true,
  },
);

beforeEach(() => {
  words = [];
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterEach(() => vi.unstubAllGlobals());

const PX = 1600;
function shown(feed: ScreenFeed, s: Snapshot, now: number): ScreenImage {
  const img = feed.frame(s, PX, now);
  assert.exists(img);
  return img;
}

/** The machine with nothing to do, at a tick. */
const idle = (tick: number): Snapshot => snap({ phase: 'idle-os', os: osOf([]), baseTick: tick });

describe('ScreenFeed', () => {
  it('draws each monitor in the shape of its screen', () => {
    const wide = shown(new ScreenFeed(), snap(), 0),
      text = shown(new ScreenFeed(), snap({ devices: TEXT_MONITOR }), 0);
    expect([wide.kind, wide.w, wide.h]).toStrictEqual(['graphics', 1600, 900]);
    expect([text.kind, text.w, text.h]).toStrictEqual(['text', 1600, 1000]);
    expect(new ScreenFeed().frame(snap({ devices: [] }), PX, 0)).toBeNull();
  });

  it('draws again only when what it says changes: an idle machine costs nothing', () => {
    const feed = new ScreenFeed(),
      { rev } = shown(feed, idle(1), 0);
    for (let i = 1; i < 200; i++) {
      expect(shown(feed, idle(1 + i), i * 100).rev).toBe(rev);
    }
  });

  it('draws at most about three times a second while a program runs', () => {
    const feed = new ScreenFeed(),
      { rev } = shown(feed, snap(), 0);
    let last = rev;
    for (let ms = 16; ms <= 10_000; ms += 16) {
      last = shown(feed, snap({ baseTick: 100 + ms }), ms).rev;
    }
    expect(last - rev).toBeGreaterThan(20);
    expect(last - rev).toBeLessThanOrEqual(34);
  });

  it('shows a change of state at once', () => {
    const feed = new ScreenFeed(),
      { rev } = shown(feed, snap(), 0);
    expect(shown(feed, snap({ monitorLive: false }), 16).rev).toBe(rev + 1);
    expect(words).toContain('NO SIGNAL');
  });

  it('says every word a player needs, on both monitors', () => {
    const os = osOf([job('7 fib', 'running'), job('5 hash', 'result', -1)]),
      key = { plugged: { id: 4, label: '#4 dot' }, keyActivity: 'done' };
    for (const devices of [snap().devices, TEXT_MONITOR]) {
      words = [];
      shown(new ScreenFeed(), snap({ os, devices, ...key }), 0);
      const all = words.join(' ');
      expect(all).toContain('QUEUE OS');
      expect(all).toContain('fib');
      expect(all).toContain('KEY #4 dot DONE');
      words = [];
      const failed = { phase: 'error', postFailed: true, os: null, display: 'POST FAILED: NO RAM' };
      shown(new ScreenFeed(), snap({ devices, ...failed }), 0);
      expect(words.join(' ')).toMatch(/POST FAILED.*NO RAM/u);
    }
  });
});
