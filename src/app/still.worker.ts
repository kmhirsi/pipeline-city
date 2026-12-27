/// <reference lib="webworker" />
// Makes the next boot screen's still (`saveStill`, boot.ts) out of a snapshot of the canvas: it draws the snapshot and encodes it here, so
// only this thread waits for the graphics card. Each message carries a snapshot; the answer is the WebP.
import type * as bootTypes from './boot';

// the DOM lib types `self` as a window: in this module it is the worker's scope
declare const self: DedicatedWorkerGlobalScope;

/** The still's largest width (px): it stands sharp behind the menu. */
const WIDTH = 1920;

/** The WebP of a snapshot, or null where the browser gives no 2D context here. */
const encode = async (shot: ImageBitmap): Promise<Blob | null> => {
  const w = Math.min(WIDTH, shot.width),
    c = new OffscreenCanvas(w, Math.max(1, Math.round((w * shot.height) / shot.width)));
  const g = c.getContext('2d');
  g?.drawImage(shot, 0, 0, c.width, c.height);
  shot.close();
  return g ? c.convertToBlob({ type: 'image/webp', quality: 0.82 }) : null;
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
