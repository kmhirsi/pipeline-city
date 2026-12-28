// The end of a worker that has done its work (docs/render/load.md). The browser waits for the worker's thread on the page's own thread. While the
// driver's threads compile the boot's programs, that thread gets no turn: the end of three workers held the page for 1.6 s. So a worker ends
// once the game shows and those threads are done.
import { booted } from '@/app/boot';

/** From the game's first picture to the end of the workers (ms). */
export const QUIET_MS = 4000;

/** Ends `w` once the page is quiet. It must have nothing left to do. */
export function endWorker(w: Pick<Worker, 'terminate'>): void {
  const off = booted.subscribe((on) => {
    if (on) {
      setTimeout(() => {
        off();
        w.terminate();
      }, QUIET_MS);
    }
  });
}
