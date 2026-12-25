// Signals on the board's traces: when two parts talk, a short bright packet runs along the lanes between them, the trace it has gone
// along stays lit behind it, and the light dies away a moment after it arrives. Nothing is lit between messages. Which bus talks, when and in
// which direction is the caller's (live.ts).
// The packets in flight are here. `three/tracelight/` draws them in 3D, in the copper itself (`live`, `rev`). `frame` draws them flat, in Pixi: two plain
// strokes a lane, a trail and a head (Pixi cuts each stroke into triangles for every drawing: round caps and joins are the largest part of that).

import { Graphics } from 'pixi.js';
import { mix } from '@/core/render/ink';
import { slice, surfaced } from './arc';
import type { Lane } from './routes';

export { slice } from './arc';

/** How fast a signal runs along a trace (world units per game ms), and the shortest and longest time one trip takes (ms). */
const SIGNAL_SPEED = 9;
export const MIN_MS = 170;
export const MAX_MS = 340;
/** How long a trace stays lit after the packet has arrived (ms). */
export const FADE_MS = 420;
/** Length of the packet's bright head along the trace (world units). */
const HEAD = 150;
const MAX_RUNS = 64;
/** The flat drawing lights at most this many lanes of a wide link (a x16 slot has 32): it strokes each lit lane twice. */
export const MAX_LIT = 8;

/** One message on a set of parallel lanes. `dir` 1 runs from each lane's first point to its last, -1 the other way. */
export interface Run {
  lanes: Lane[];
  dir: 1 | -1;
  color: string;
  bright: string;
  w: number;
  /** Its strength (`gainOf`). */
  gain: number;
  t0: number;
  dur: number;
  /** When its trace is dark again. */
  end: number;
}

/** How long one trip along `lanes` takes (ms): the longest lane at the signal's speed, between `MIN_MS` and `MAX_MS`. */
export const tripMs = (lanes: readonly Lane[]): number => {
  const lengths = lanes.map((l) => l.len),
    longest = Math.max(0, ...lengths);
  return Math.max(MIN_MS, Math.min(MAX_MS, longest / SIGNAL_SPEED));
};

/**
 * How strong a message is when the last one on its lanes left `gap` ms before it: a lone one is whole, a busy lane's are softer. So a stream reads
 * as a steady flow of light, and never flashes. With `crowd` other messages in flight each is a little softer still.
 */
export const gainOf = (gap: number, crowd = 0): number =>
  Math.max(0.5, Math.min(1, 0.4 + gap / 900)) / (1 + Math.min(crowd, 8) / 16);

/** One message to put on the lanes. */
export interface Send {
  lanes: Lane[];
  dir: number;
  color: string;
  /** Game time the message starts at. */
  now: number;
  w: number;
  /** Extra wait before it starts (ms). */
  delay?: number;
}

/** One stroke of a packet on one lane: `from..to` is travelled distance. */
interface Stroke {
  lane: Lane;
  from: number;
  to: number;
  color: string;
  alpha: number;
}

/** The packets in flight on one layer. */
export class BusFlow {
  readonly g = new Graphics();
  private runs: Run[] = [];
  /** When each bundle (its first lane) last had a message. */
  private readonly last = new WeakMap<Lane, number>();
  /** It goes up when a message starts or all are cleared: a drawing that keeps the packets reads them again. */
  rev = 0;

  constructor() {
    this.g.blendMode = 'add';
  }

  /** The packets in flight, the oldest first (some may still wait for their start). */
  get live(): readonly Run[] {
    return this.runs;
  }

  /** Start a message on `lanes` at game time `now` (+ `delay`). Returns how long the trip takes, so a next hop can start when this one ends. */
  send({ lanes, dir, color, now, w, delay = 0 }: Send): number {
    const dur = tripMs(lanes),
      t0 = now + delay,
      [lead] = lanes;
    const crowd = this.runs.filter((r) => r.t0 + r.dur > t0).length,
      gain = gainOf(lead ? t0 - (this.last.get(lead) ?? -Infinity) : Infinity, crowd);
    if (lead) {
      this.last.set(lead, t0);
    }
    this.runs.push({
      lanes,
      dir: dir < 0 ? -1 : 1,
      color,
      bright: mix(color, '#ffffff', 0.35),
      w,
      gain,
      t0,
      dur,
      end: t0 + dur + FADE_MS,
    });
    if (this.runs.length > MAX_RUNS) {
      this.runs.shift();
    }
    this.rev++;
    return dur;
  }

  clear(): void {
    this.rev += Number(this.runs.length > 0);
    this.runs.length = 0;
    this.g.clear();
  }

  /** Let the packets that are over at `now` go (for a drawing of its own: `frame` does it too). */
  step(now: number): void {
    this.runs = this.runs.filter((r) => now < r.end);
  }

  get busy(): boolean {
    return this.runs.length > 0;
  }

  /** Draw the packets at game time `now`; `show` false (the interior is hidden) only lets them age. */
  frame(now: number, zoom: number, show: boolean): void {
    const { g } = this;
    g.clear();
    this.step(now);
    if (!show) {
      return;
    }
    const minW = 2.2 / Math.max(zoom, 0.05);
    for (const r of this.runs) {
      const age = now - r.t0;
      if (age < 0) {
        continue;
      }
      const u = Math.min(1, age / r.dur),
        fade = age > r.dur ? 1 - (age - r.dur) / FADE_MS : 1;
      const w = Math.max(r.w, minW),
        every = Math.ceil(r.lanes.length / MAX_LIT);
      for (const lane of r.lanes.filter((_, i) => (i + 1) % every === 0)) {
        const d = u * lane.len,
          head = Math.min(HEAD, lane.len * 0.3);
        this.paint(r.dir, w, { lane, from: 0, to: d - head, color: r.color, alpha: 0.3 * fade });
        this.paint(r.dir, w, { lane, from: d - head, to: d, color: r.bright, alpha: 0.9 * fade });
      }
    }
  }

  private paint(dir: number, width: number, { lane, from, to, color, alpha }: Stroke): void {
    const { g } = this;
    // travelled distance `from..to` counts from the lane's start when dir is 1, from its end when dir is -1
    for (const [a, b] of dir > 0 ? surfaced(lane, from, to) : surfaced(lane, lane.len - to, lane.len - from)) {
      const pts = slice(lane, a, b);
      const [start, ...rest] = pts;
      if (!start || rest.length === 0) {
        continue;
      }
      g.moveTo(start[0], start[1]);
      for (const [x, y] of rest) {
        g.lineTo(x, y);
      }
      g.stroke({ width, color, alpha });
    }
  }
}
