// The file loader of the audio engine (engine.ts): fetch, then decode, one file at a time. A failed file warns once.
// Files decode with an OfflineAudioContext, so loading needs no gesture.
import * as tokens from './mixTokens';
import * as musicTrack from './music';
import type * as ambienceLoops from './ambience';

/** The decoded files, by engine path (`audio/sfx/x.ogg`). */
export const ready = new Map<string, AudioBuffer>();
/** A file that was asked for: its promise, and how it settles. */
interface Job {
  readonly path: string;
  readonly done: Promise<AudioBuffer | null>;
  readonly settle: (buf: AudioBuffer | null) => void;
  /** The music needs it now: it goes before the files that wait in turn. */
  soon: boolean;
}
const cache = new Map<string, Job>();
/** The files that wait for their turn, next first: the `soon` ones, then the rest. */
const waiting: Job[] = [];
let working = false;
let decoder: OfflineAudioContext | null = null;

/** A file path as the engine keys it: `audio/sfx/x.ogg` (keys.ts). `sfx/x.ogg` (relative to the audio folder) is the same file. */
export const audioPath = (path: string): string =>
  path.startsWith(tokens.MIX.basePath) ? path : `${tokens.MIX.basePath}${path}`;
/** A music stem: `music/stems/<id>.ogg`. */
export const stemFile = (id: string): string => `music/stems/${id}.ogg`;
/** The one-shot notes (the fault stinger): `music/notes/music_fault_<KEY>.ogg`. */
export const noteFile = (id: string): string => `music/notes/${id}.ogg`;
/** A room or hum loop: `ambience/<id>.ogg`. */
export const loopPath = (id: ambienceLoops.LoopId): string => `ambience/${id}.ogg`;

/** Fetch and decode one file. A failure logs one warning and gives null. */
async function fetchDecode(path: string): Promise<AudioBuffer | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}${path}`);
    if (!r.ok) {
      throw new Error(`HTTP ${r.status}`);
    }
    decoder ??= new OfflineAudioContext(1, 1, tokens.MIX.sampleRate);
    const buf = await decoder.decodeAudioData(await r.arrayBuffer());
    // A music stem is stitched once, here: each decode makes a new buffer, and the cache keeps it (music.ts `stitchStem`).
    if (path.includes('/music/stems/')) {
      const channels = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
      musicTrack.stitchStem(
        channels,
        path.includes(`/${musicTrack.MENU_ID}.`) ? tokens.MIX.music.menuLoopSamples : tokens.MIX.music.loopSamples,
      );
    }
    return buf;
  } catch (error) {
    // oxlint-disable-next-line no-console -- a missing or broken audio file is a build fault: the game goes on without it
    console.warn('audio load failed', path, error);
    return null;
  }
}

/** Work through the files that wait, one at a time. A file that was forgotten meanwhile (`unloadPath`) is not kept. */
async function work(): Promise<void> {
  if (working) {
    return;
  }
  working = true;
  for (let job = waiting.shift(); job; job = waiting.shift()) {
    // oxlint-disable-next-line no-await-in-loop -- one file at a time, so the decodes do not pile up in memory
    const buf = await fetchDecode(job.path);
    if (buf && cache.get(job.path) === job) {
      ready.set(job.path, buf);
    }
    job.settle(buf);
  }
  working = false;
}

/** Put a job in the line: after the other `soon` ones, or last. */
function enqueue(job: Job): void {
  const firstInTurn = job.soon ? waiting.findIndex((w) => !w.soon) : -1;
  waiting.splice(firstInTurn === -1 ? waiting.length : firstInTurn, 0, job);
}

/**
 * One file at a time: fetch, then decode. A failed file logs one warning and is never tried again. `soon`: the file goes before
 * the ones that wait in turn, also when it waits among them already.
 */
// oxlint-disable-next-line typescript/promise-function-async -- every caller gets the one cached promise of the file
export function load(file: string, order: 'inTurn' | 'soon' = 'inTurn'): Promise<AudioBuffer | null> {
  const path = audioPath(file);
  const soon = order === 'soon';
  const known = cache.get(path);
  if (known) {
    const i = soon && !known.soon ? waiting.indexOf(known) : -1;
    if (i !== -1) {
      waiting.splice(i, 1);
      known.soon = true;
      enqueue(known);
    }
    return known.done;
  }
  let settle!: Job['settle'];
  const done = new Promise<AudioBuffer | null>((resolve) => {
    settle = resolve;
  });
  const job: Job = { path, done, settle, soon };
  cache.set(path, job);
  enqueue(job);
  void work();
  return done;
}

/** Load these files in order, one at a time (the queue keeps the order). Resolves once each has loaded or failed. */
export async function preload(files: readonly string[]): Promise<void> {
  await Promise.all(files.map(async (f) => load(f)));
}

/** Forget a file: the next `load` fetches it again. One that waits leaves the line, and one that loads now is not kept. */
export function unloadPath(path: string): void {
  ready.delete(path);
  const job = cache.get(path);
  cache.delete(path);
  const i = job ? waiting.indexOf(job) : -1;
  if (job && i !== -1) {
    waiting.splice(i, 1);
    job.settle(null);
  }
}
