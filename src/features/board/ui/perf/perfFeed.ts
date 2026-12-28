// Feeds the Performance overlay: every snapshot goes to the model, and the overlay gets the numbers a few times a second, so the text can be read at any game speed.
import * as signals from '@preact/signals';
import type { Snapshot } from '@/worker/game/game';
import * as slow from '../../render/perf/bottleneck';
import { PerfMeter } from '../../render/perf/meter';
import type { PerfReading } from '../../render/perf/types';
import { HeldName } from './perfHold';
import { Settle } from './perfRest';

/** The numbers change at most this often (ms of real time). */
const SHOW_MS = 250;

export interface PerfNow {
  powered: boolean;
  readings: PerfReading[];
  bottleneck: slow.Bottleneck | null;
  /** The device ids of the AI cards. */
  aiCards: string[];
  /** The spec of the processor. */
  cpu: string | null;
}

const aiCardsOf = (s: Snapshot): string[] => s.devices.filter((d) => d.kind === 'npu').map((d) => d.id);

/** One machine's numbers. */
export class PerfFeed {
  private readonly out = signals.signal<PerfNow | null>(null);
  private readonly meter = new PerfMeter();
  private readonly watch = new slow.BottleneckWatch();
  private readonly name = new HeldName();
  private readonly settle = new Settle();
  private last: PerfNow | null = null;
  private lastAt = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  private wanted = false;

  /** The numbers to show; null before the first snapshot, and while nobody looks. */
  get now(): signals.ReadonlySignal<PerfNow | null> {
    return this.out;
  }

  /** The last numbers, also while the overlay is off (the Machine window). */
  read(): PerfNow | null {
    return this.last;
  }

  /** Every snapshot goes in, also while the overlay is off: its numbers are there when it is turned on. */
  feed(s: Snapshot): void {
    const readings = this.meter.feed(s);
    const bottleneck = this.name.take(this.watch.update(readings, s), s.powered, performance.now());
    const shown = this.settle.take(readings, s.powered, performance.now());
    const flipped = this.last?.powered !== s.powered;
    const cpu = s.devices.find((d) => d.kind === 'cpu')?.spec ?? null;
    this.last = { powered: s.powered, readings: shown, bottleneck, aiCards: aiCardsOf(s), cpu };
    if (this.wanted) {
      this.show(flipped);
    }
  }

  /** The overlay is on (or off). */
  want(on: boolean): void {
    this.wanted = on;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.out.value = on ? this.last : null;
  }

  private show(atOnce: boolean): void {
    const wait = this.lastAt + SHOW_MS - performance.now();
    if (atOnce || wait <= 0) {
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
    this.out.value = this.last;
  }
}
