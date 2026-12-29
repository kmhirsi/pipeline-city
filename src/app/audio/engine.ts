// The Web Audio engine: buses, ducking, the file loader, and playCue. Main thread only.
// The AudioContext opens on the first pointer, key or touch event (no sound and no console error before it).
// Files decode with an OfflineAudioContext, so loading needs no gesture. A cue whose file is not decoded yet is skipped, never delayed.
// The parts: engineGraph (the graph), engineLoad (the files), engineCue (the cues and ducks),
// engineBand (the music), engineNotes (the stingers and notes) and engineLoops (the room and hum loops).
import * as tokens from './mixTokens';
import { buildGraph, fadeTo, live } from './engineGraph';
import { playCue, pool, setKeyPc } from './engineCue';
import { alarmMusic, setMusic } from './engineBand';
import { dropQueuedNotes, playMusicNote, playStinger, stopMusicNote } from './engineNotes';
import { dipLoop, setLoop, startLoop, stopLoop, syncLoops, wireLoops } from './engineLoops';

export { applyMix } from './engineGraph';
export { load, preload } from './engineLoad';
export { loadAll, playCue, setKeyPc, startLoading } from './engineCue';
export { startLoop, stopLoop } from './engineLoops';

/** The music duck of the open graph (null before the gesture). */
// oxlint-disable-next-line import/no-mutable-exports -- the tests read the duck of the graph the gesture opened
export let musicDuck: GainNode | null = null;
let suspendTimer: ReturnType<typeof setTimeout> | null = null;

// Test probe (ticket #67, `tools/audio-check.mjs`): read-only counts. Filled only when the page set `window.__audioProbe` before
// this module ran (the check's init script does). A normal game sets nothing here.
const isProbe = (p: unknown): p is Record<string, () => number> => typeof p === 'object' && p !== null;
const probe: unknown = Reflect.get(globalThis, '__audioProbe');
/** A refused resume or suspend (the browser's autoplay rule, a closed context): the next gesture or tab change tries again. */
const quietly = async (call: Promise<void> | undefined): Promise<void> => {
  try {
    await call;
  } catch {
    // Nothing to do.
  }
};
if (isProbe(probe)) {
  probe['voices'] = () => pool.list.length;
}

/** Open the graph: the loops get their level and dip, and the music duck is kept for the tests. */
function openGraph(): ReturnType<typeof buildGraph> {
  const g = buildGraph(wireLoops);
  musicDuck = g?.musicDuck ?? null;
  return g;
}

/** Open the context on the first gesture. Until then nothing plays. `onOpen` (the director's unlock) runs after the loops follow. */
export function unlockOnGesture(onOpen?: () => void): void {
  const go = (): void => {
    for (const e of tokens.MIX.unlock.events) {
      globalThis.removeEventListener(e, go, true);
    }
    live.graph ??= openGraph();
    if (!live.hidden) {
      void quietly(live.graph?.ctx.resume());
    }
    syncLoops();
    onOpen?.();
  };
  for (const e of tokens.MIX.unlock.events) {
    globalThis.addEventListener(e, go, true);
  }
}

/** The tab hides: the queued cues, stingers and notes drop, master fades out, and the context suspends later. */
function hide(g: NonNullable<typeof live.graph>): void {
  const now = g.ctx.currentTime;
  for (const [v, when] of g.queued) {
    if (when > now) {
      v.stop();
    }
  }
  g.queued.clear();
  dropQueuedNotes(now);
  fadeTo(g, 0, tokens.MIX.hiddenTab.fadeOutMs);
  suspendTimer ??= setTimeout(() => {
    suspendTimer = null;
    void quietly(g.ctx.suspend());
  }, tokens.MIX.hiddenTab.suspendAfterMs);
}

/**
 * The tab hid or came back (index.ts, on `visibilitychange`). Hidden: queued cues and stingers are dropped,
 * new cues are refused, master fades out (`hiddenTab.fadeOutMs`) and the context suspends after `suspendAfterMs`. Visible: the
 * context resumes and the fade comes back (`fadeInMs`). Only the tab does this; the game clock, a Pause and a Hold never reach here.
 * The band's clock is the context's: it waits with it.
 */
export function setHidden(hidden: boolean): void {
  live.hidden = hidden;
  const g = live.graph;
  if (!g) {
    return;
  }
  if (hidden) {
    hide(g);
    return;
  }
  if (suspendTimer !== null) {
    clearTimeout(suspendTimer);
  }
  suspendTimer = null;
  void quietly(g.ctx.resume());
  fadeTo(g, 1, tokens.MIX.hiddenTab.fadeInMs);
}

/** What the director drives (director.ts `CueSink`, the ambience calls of `AmbienceSink`, the music calls of `MusicSink`). */
export const engineSink = {
  playCue,
  setKeyPc,
  startLoop,
  stopLoop,
  setLoop,
  dipLoop,
  setMusic,
  alarmMusic,
  playStinger,
  playNote: playMusicNote,
  stopNote: stopMusicNote,
};
