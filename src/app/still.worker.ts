/// <reference lib="webworker" />
// Makes the next boot screen's still (`saveStill`, boot.ts) out of a snapshot of the canvas: it draws the snapshot small and encodes it here, so
// only this thread waits for the graphics card. Each message carries a snapshot; the answer is the JPEG.
import type * as bootTypes from './boot';

// the DOM lib types `self` as a window: in this module it is the worker's scope
declare const self: DedicatedWorkerGlobalScope;

/** The still's width (px). */
const WIDTH = 480;

/** The JPEG of a snapshot, or null where the browser gives no 2D context here. */
const encode = async (shot: ImageBitmap): Promise<Blob | null> => {
  const c = new OffscreenCanvas(WIDTH, Math.max(1, Math.round((WIDTH * shot.height) / shot.width)));
  const g = c.getContext('2d');
  g?.drawImage(shot, 0, 0, c.width, c.height);
  shot.close();
  return g ? c.convertToBlob({ type: 'image/jpeg', quality: 0.62 }) : null;
};

const answer = (still: bootTypes.StillAnswer): void => {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker's postMessage takes no target origin
  self.postMessage(still);
};

self.addEventListener('message', (e: MessageEvent<ImageBitmap>) => {
  void (async (): Promise<void> => {
    try {
      answer(await encode(e.data));
    } catch {
      answer(null); // (the next boot shows the still it had)
    }
  })();
});
