// The switch's overlay as data (docs/render/rack.md "The overlays"): the frames wait their turn, and their way over the chip has no gap.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { FrameTraffic, QUEUE_SLOTS, flowsOf } from './frames';
import type * as framesTypes from './frames';
import { along, shareOf, wayOf } from './switchroute';

const gap = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((v, i) => v - (b[i] ?? Number.NaN)));
/** How far a frame at this place of a queue has gone. */
const waiting = (place: number): number => shareOf({ from: 0, to: 1, stage: 'queue', u: 0, place });

/** Steps the traffic, and looks at each picture. */
function watch(t: FrameTraffic, sec: number, look: (frames: readonly framesTypes.Frame[]) => void): void {
  for (let s = 0; s < sec; s += 1 / 30) {
    t.step(1 / 30);
    look(t.frames);
  }
}

describe('the frames in the switch', () => {
  it('lets one frame at a time cross to a port, the oldest of a queue first', () => {
    const t = new FrameTraffic([
        { from: 0, to: 9, rate: 2 },
        { from: 1, to: 9, rate: 2 },
      ]),
      done = new Set<framesTypes.Frame>();
    watch(t, 20, (frames) => {
      expect(frames.filter((f) => f.stage === 'cross').length).toBeLessThanOrEqual(1);
      for (const f of frames.filter((o) => o.stage === 'out')) {
        done.add(f);
      }
    });
    expect(done.size).toBeGreaterThan(8);
    expect(new Set([...done].map((f) => f.from)).size).toBe(2);
  });

  it('fills a queue when its port sends more than goes out, and never over its size', () => {
    const t = new FrameTraffic([0, 1, 2, 3].map((from) => ({ from, to: 9, rate: 5 })));
    let most = 0;
    watch(t, 30, () => {
      most = Math.max(most, t.queueOf(0).length);
    });
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(QUEUE_SLOTS);
  });

  it('has no gap in the way from port to port', () => {
    const from = 3,
      to = 24,
      start = (stage: framesTypes.Stage) => must(wayOf({ from, to, stage })[0], 'the start'),
      end = (stage: framesTypes.Stage) => must(wayOf({ from, to, stage }).at(-1), 'the end');
    expect(gap(end('in'), start('queue'))).toBeLessThan(1);
    expect(gap(end('queue'), start('cross'))).toBeLessThan(1);
    expect(gap(end('cross'), start('out'))).toBeLessThan(1);
  });

  it('moves up in the queue as the ones before it leave', () => {
    expect(waiting(0)).toBeCloseTo(1);
    expect(waiting(1)).toBeLessThan(waiting(0));
    expect(waiting(QUEUE_SLOTS)).toBeLessThan(waiting(1));
  });

  it('finds a point by its share of the way', () => {
    const way = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 30, 0],
    ] as const;
    expect(along(way, 0)).toStrictEqual([0, 0, 0]);
    expect(along(way, 0.5)).toStrictEqual([10, 10, 0]);
    expect(along(way, 2)).toStrictEqual([10, 30, 0]);
  });

  it('makes flows only for busy ports, to and from the uplink', () => {
    const ports = [
      { up: true, busy: 0.5 },
      { up: false, busy: 0.5 },
      { up: true, busy: 0 },
      { up: true, busy: 1 },
    ];
    expect(flowsOf(ports, 3).map(({ from, to }) => [from, to])).toStrictEqual([
      [0, 3],
      [3, 0],
    ]);
    expect(flowsOf(ports, 1)).toStrictEqual([]);
  });
});
