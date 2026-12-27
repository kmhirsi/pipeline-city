// Feeds the Airflow overlay: every snapshot goes to the history, and the overlay gets a new model only when a number on the screen changes, a few times a second.
import * as signals from '@preact/signals';
import type { Snapshot } from '@/worker/game/game';
import * as past from './heatHistory';
import * as models from './heatModel';

/** The numbers change at most this often (ms of real time). */
const SHOW_MS = 250;

/** One machine's heat. */
export class HeatFeed {
  private readonly out = signals.signal<models.HeatModel | null>(null);
  private readonly plot = signals.signal<readonly past.Sample[]>([]);
  private last: models.HeatModel | null = null;
  private key = '';
  private lastAt = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  private wanted = false;

  constructor(private readonly history = new past.HeatHistory()) {}

  /** What to show; null before the first snapshot, and while nobody looks. */
  get now(): signals.ReadonlySignal<models.HeatModel | null> {
    return this.out;
  }

  /** The last minutes. */
  get samples(): signals.ReadonlySignal<readonly past.Sample[]> {
    return this.plot;
  }

  /** Every snapshot goes in, also while the overlay is off: its plot is there when it is turned on. */
  feed(s: Snapshot, tick = s.baseTick): void {
    const top = this.last?.top;
    this.last = models.modelOf(s, top ? models.tagOf(top) : null);
    const fresh = this.history.add(tick, this.last);
    if (this.wanted) {
      if (fresh) {
        this.plot.value = this.history.samples;
      }
      this.show();
    }
  }

  /** The overlay is on (or off). */
  want(on: boolean): void {
    this.wanted = on;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.key = '';
    if (on) {
      this.plot.value = this.history.samples;
      this.publish();
    } else {
      this.out.value = null;
    }
  }

  private show(): void {
    const wait = this.lastAt + SHOW_MS - performance.now();
    if (wait <= 0) {
      this.publish();
    } else {
      // (the last snapshot before a pause must show too)
      this.timer ??= setTimeout(() => {
        this.publish();
      }, wait);
    }
  }

  private publish(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.lastAt = performance.now();
    const key = this.last ? models.modelKey(this.last) : '';
    if (key !== this.key) {
      this.key = key;
      this.out.value = this.last;
    }
  }
}
