// The solved air of the PCs (docs/render/air.md): a worker solves the air of a PC once the PC is in the view, long before the player opens the airflow lens,
// and the page keeps it for each of the last PCs. Without a worker (a test, or one that failed) the lens solves it here, a slice a frame.
import { endWorker } from '@/core/render/three/endworker';
import { AirSim } from './build';
import type * as planTypes from './planTypes';
import { unpacked } from './sent';

/** The PCs whose air stays (about 3 MB each). */
const KEPT = 8;

export class AirFlows {
  /** By the plan's key, the last one used at the end. */
  private readonly sims = new Map<string, AirSim>();
  private worker: Worker | null = null;
  private failed = typeof Worker === 'undefined';
  /** The plan the worker solves now, and the newest one that waits for it. */
  private now: planTypes.AirPlan | null = null;
  private next: planTypes.AirPlan | null = null;

  /** Does the worker solve one now? */
  get busy(): boolean {
    return this.now !== null;
  }

  /** The air of `plan`; null while the worker solves it. */
  of(plan: planTypes.AirPlan): AirSim | null {
    const sim = this.sims.get(plan.key) ?? (this.failed ? new AirSim(plan) : null);
    if (sim) {
      this.keep(sim);
    } else {
      this.next = this.now?.key === plan.key ? null : plan;
      this.ask();
    }
    return sim;
  }

  private keep(sim: AirSim): void {
    const { sims } = this;
    sims.delete(sim.plan.key);
    sims.set(sim.plan.key, sim);
    const [oldest] = sims.keys();
    if (sims.size > KEPT && oldest !== undefined) {
      sims.delete(oldest);
    }
  }

  /** Give the plan that waits to the worker, once that has nothing to do. */
  private ask(): void {
    if (this.now || !this.next) {
      return;
    }
    this.now = this.next;
    this.next = null;
    this.worker ??= this.start();
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `Worker.postMessage` has no target origin; the rule means `window.postMessage`
    this.worker.postMessage(this.now);
  }

  private start(): Worker {
    const w = new Worker(new URL('flow.worker.ts', import.meta.url), { type: 'module' });
    w.addEventListener('message', ({ data }: MessageEvent<AirSim>) => {
      this.keep(unpacked(data));
      this.now = null;
      this.ask();
    });
    for (const failure of ['error', 'messageerror']) {
      w.addEventListener(failure, () => {
        this.failed = true;
        this.dispose();
      });
    }
    return w;
  }

  dispose(): void {
    if (this.worker) {
      endWorker(this.worker);
    }
    this.worker = null;
    this.now = null;
    this.next = null;
    this.sims.clear();
  }
}
