// The bake jobs of the art's tiles (`artlod.ts`): the most wanted first, a few a frame.
import { sceneChanged } from './ondemand';

interface Job {
  key: string;
  pri: number;
  run: () => boolean;
  px: number;
}

/** What `add` takes: how much the job is wanted (the least first), the job, and the pixels of the drawing it makes. */
interface Wanted {
  pri: number;
  run: () => boolean;
  px?: number;
}

/** The graphics card takes so many pixels of new drawings beside a frame: the frames after a larger one bake nothing until it is paid off. */
const FRAME_PX = 1.2e6;

/** The bake jobs of every surface: `run` does the most wanted ones within a time budget each frame. */
export class BakeQueue {
  private jobs: Job[] = [];
  private dirty = false;
  /** The pixels baked that no frame has paid for yet. */
  private owed = 0;

  add(key: string, { pri, run, px = 0 }: Wanted): void {
    const j = this.jobs.find((x) => x.key === key);
    if (j) {
      if (pri < j.pri) {
        j.pri = pri;
        this.dirty = true;
      }
      return;
    }
    this.jobs.push({ key, pri, run, px });
    this.dirty = true;
  }

  /** Forget the jobs whose key starts with `prefix` (a surface that was taken down). */
  drop(prefix: string): void {
    this.jobs = this.jobs.filter((j) => !j.key.startsWith(prefix));
  }

  get size(): number {
    return this.jobs.length;
  }

  /** Runs jobs for `budgetMs`. `paced`: a frame that is seen, so large drawings come one by one, some frames apart (`FRAME_PX`). */
  run(budgetMs = 6, paced = false): void {
    this.owed = paced ? Math.max(0, this.owed - FRAME_PX) : 0;
    if (this.jobs.length === 0) {
      return;
    }
    if (this.dirty) {
      this.jobs.sort((a, b) => a.pri - b.pri);
      this.dirty = false;
    }
    const t0 = performance.now(),
      most = paced ? FRAME_PX : Infinity;
    while (performance.now() - t0 < budgetMs && this.owed < most) {
      const [j] = this.jobs;
      if (!j) {
        return;
      }
      let done = true;
      try {
        done = j.run();
      } catch {
        done = true;
      }
      if (!done) {
        return; // the baker is not ready yet: try again next frame
      }
      this.jobs.shift();
      this.owed += j.px;
      sceneChanged(); // a baked tile or face shows: views drawn on demand draw it
    }
  }
}
