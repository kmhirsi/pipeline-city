// The band in the audio engine (engine.ts): it opens the players on the graph, ticks the conductor, and tells the cues when the next beat is.
import * as conducting from './band/conductor';
import type { Wish } from './band/plan';
import { FIRST_FILES, createPlayer } from './band/player';
import { live } from './engineGraph';
import { audioPath, ready } from './engineLoad';
import { audioMix } from './mix';
import { busGains } from './volume';

type Graph = NonNullable<typeof live.graph>;

/** The conductor plans a bar (3 s) ahead: it looks this often. */
const TICK_MS = 250;

interface Band {
  readonly graph: Graph;
  readonly conductor: conducting.Conductor;
}
let band: Band | null = null;
let wish: Wish | null = null;

/** The band of the open graph. Null before the first gesture, and while the piano is not loaded. */
function bandNow(): Band | null {
  const g = live.graph;
  if (!g || !FIRST_FILES.every((f) => ready.has(audioPath(f)))) {
    return null;
  }
  if (band?.graph !== g) {
    band = {
      graph: g,
      conductor: conducting.createConductor(createPlayer(g.ctx, g.musicDuck, (f) => ready.get(audioPath(f)))),
    };
  }
  return band;
}

/** With the music turned down to nothing the band does not play at all. */
const silent = (): boolean => {
  const gains = busGains(audioMix.peek());
  return gains.music === 0 || gains.master === 0;
};

let timer: ReturnType<typeof setInterval> | null = null;

function tick(): void {
  const b = bandNow();
  if (!b || !wish) {
    return;
  }
  const now = b.graph.ctx.currentTime;
  b.conductor.wish(silent() ? { ...wish, mood: null } : wish, now);
  b.conductor.tick(now);
}

export function setMusic(next: Wish): void {
  wish = next;
  timer ??= setInterval(tick, TICK_MS);
  tick();
}

export function alarmMusic(): void {
  const b = bandNow();
  b?.conductor.alarm(b.graph.ctx.currentTime);
}

/** Seconds from now to the next beat of the music. 0 when none plays. */
export const secondsToBeat = (): number => (band ? band.conductor.wait(band.graph.ctx.currentTime, 'beat') : 0);
