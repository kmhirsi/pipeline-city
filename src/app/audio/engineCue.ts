// The cues of the audio engine (engine.ts): the boot loading, the key's files, playCue and the ducking.
// A cue whose file is not decoded yet is skipped, never delayed.
import * as tokens from './mixTokens';
import * as keyFiles from './keys';
import * as voicePool from './voices';
import * as volume from './volume';
import * as ambienceLoops from './ambience';
import { live } from './engineGraph';
import { BEAT_S } from './band/plan';
import { BAND_FILES } from './band/player';
import { secondsToBeat } from './engineBand';
import { audioPath, load, loopPath, noteFile, ready } from './engineLoad';

type Graph = NonNullable<typeof live.graph>;

const CUE = new Map<string, keyFiles.Cue>(tokens.MIX.cues.map((c): [string, keyFiles.Cue] => [c.id, c]));
const rr = new Map<string, number>();
/** The cue voices playing or queued. */
export const pool = new voicePool.VoicePool();
let loadingOn = false;
let keyPc = keyFiles.keyPcForLevel(1);

/** The files of a cue that load at boot: the F root of a pitched one, each take of a fixed one, none of the level-up stinger's (its key loads it). */
function bootFiles(c: keyFiles.Cue): readonly string[] {
  if (c.transpose === 'nearestRootRate') {
    return [keyFiles.rootFPath(c)];
  }
  return c.transpose === 'perKeyFile' ? [] : c.files;
}

/**
 * At boot (after `booted`): the menu music (the player is on the menu), the loops, the UI files, then the first file of every other cue, so each cue can be heard soon (its takes play in
 * order from the first). Then the further takes, and the current key.
 */
export function startLoading(): void {
  if (loadingOn) {
    return;
  }
  loadingOn = true;
  const all: readonly keyFiles.Cue[] = tokens.MIX.cues,
    ui = all.filter((c) => c.bus === 'ui').flatMap((c) => bootFiles(c)),
    rest = all.filter((c) => c.bus !== 'ui').map((c) => bootFiles(c));
  const files = [
    ...BAND_FILES,
    ...ambienceLoops.BOOT_LOOPS.map((id) => loopPath(id)),
    ...ui,
    ...rest.flatMap((f) => f.slice(0, 1)),
    ...rest.flatMap((f) => f.slice(1)),
  ];
  for (const f of files) {
    void load(f);
  }
  preloadKey(keyPc);
}

/** The files a key needs for its pitched and level-up cues (the nearest root of each, and the level-up of that key), and its stinger. */
function preloadKey(pc: number): void {
  for (const c of tokens.MIX.cues) {
    if (c.transpose === 'fixed') {
      continue;
    }
    void load(keyFiles.pickFile(c, pc, new Map()).path);
  }
  void load(noteFile(`music_fault_${keyFiles.keyName(pc)}`));
}

/** Load every file of every cue (the ?debug cue board). */
export function loadAll(): void {
  for (const c of tokens.MIX.cues) {
    for (const f of c.files) {
      void load(f);
    }
  }
}

/**
 * The level's key changed: the new key's files load, the sound follows at once. The next level's stinger loads too, so the
 * level-up after this one finds it decoded. The first snapshot of a game sets the level 1 key, so the level 2 stinger loads then.
 */
export function setKeyPc(pc: number): void {
  keyPc = pc;
  if (!loadingOn) {
    return;
  }
  preloadKey(pc);
  const next = (pc + tokens.MIX.transpose.stepSemitones) % 12;
  const stinger = CUE.get('level_up');
  if (stinger) {
    void load(keyFiles.pickFile(stinger, next, new Map()).path);
  }
  void load(noteFile(`music_levelup_${keyFiles.keyName(next)}`));
}

export interface PlayOpts {
  /** Seconds from now. */
  delayS?: number;
  gainDb?: number;
  /** `beat`: start on the music clock's next beat (at once with no music). */
  quantise?: 'beat';
  /** Event notes: at most this many start in one beat (a beat's time). The rest are merged (not played). */
  perBeat?: number;
}

/** The event starts counted in the current beat (`perBeat`): the beat's index and how many started in it. */
let beatTally = { beat: -1, n: 0 };

/** True when a cue at ctx time `at` may start: fewer than `perBeat` event cues start in its beat. It counts the start. */
function beatAllows(at: number, perBeat: number): boolean {
  const beat = Math.floor(at / BEAT_S + 1e-6);
  if (beat !== beatTally.beat) {
    beatTally = { beat, n: 0 };
  }
  if (beatTally.n >= perBeat) {
    return false;
  }
  beatTally.n++;
  return true;
}

/** A cue's source and gain, made by `playCue` and not started yet. */
interface CueVoice {
  g: Graph;
  id: tokens.CueId;
  cue: keyFiles.Cue;
  src: AudioBufferSourceNode;
  gain: GainNode;
  /** `performance.now()` when the pool admitted it. */
  t: number;
}

/** Puts a cue's voice in the pool. Stopping it fades it out; it leaves the pool (and the queue) when it stops or ends. */
function trackVoice({ g, id, cue, src, gain, t }: CueVoice): voicePool.VoiceRec {
  const { ctx } = g;
  const v: voicePool.VoiceRec = {
    cue: id,
    bus: cue.bus,
    prio: cue.priority,
    t,
    stop: () => {
      pool.remove(v);
      g.queued.delete(v);
      const at = ctx.currentTime;
      gain.gain.setTargetAtTime(0, at, 0.005);
      src.stop(at + 0.03);
    },
  };
  // oxlint-disable-next-line unicorn/prefer-add-event-listener -- a source has one end handler, and the test doubles model `onended`
  src.onended = () => {
    pool.remove(v);
    g.queued.delete(v);
    gain.disconnect();
  };
  pool.add(v);
  return v;
}

/** The start time of a cue: now, plus its delay, plus the wait for the next beat when it asks for one. */
function cueWhen(ctx: AudioContext, opts: PlayOpts): number {
  const wait = opts.quantise === 'beat' ? secondsToBeat() : 0;
  return ctx.currentTime + Math.max(0, opts.delayS ?? 0) + wait;
}

/** Play one cue now (or after `delayS`). Returns nothing: a refused, skipped or unloaded cue is silent. */
export function playCue(id: tokens.CueId, opts: PlayOpts = {}): void {
  const g = live.graph;
  const c = CUE.get(id);
  if (!g || live.hidden || g.ctx.state !== 'running' || !c) {
    return;
  }
  const pick = keyFiles.pickFile(c, keyPc, rr);
  const buf = ready.get(audioPath(pick.path));
  if (!buf) {
    void load(pick.path);
    return;
  }
  const { ctx } = g;
  const when = cueWhen(ctx, opts);
  if (opts.perBeat !== undefined && !beatAllows(when, opts.perBeat)) {
    return;
  }
  const now = performance.now();
  const adm = pool.admit(c, now);
  if (!adm.ok) {
    return;
  }
  for (const v of adm.evict) {
    v.stop();
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = pick.rate;
  const gain = ctx.createGain();
  gain.gain.value = volume.dB(opts.gainDb ?? 0);
  src.connect(gain).connect(g.bus[c.bus]);

  const v = trackVoice({ g, id, cue: c, src, gain, t: now });
  if (when > ctx.currentTime) {
    g.queued.set(v, when);
  }
  src.start(when);
  if (c.duckClass) {
    duck(tokens.MIX.ducking.cueDuckDb[c.duckClass], when);
  }
}

// Ducking: the deepest active duck wins; a shallower one only extends the hold.
let duckDepth = 0;
let duckEnd = 0;

/** Dip music and ambience by `db` (<= 0) from `when` (ctx time), then release after the hold. */
export function duck(db: number, when: number): void {
  const g = live.graph;
  if (!g) {
    return;
  }
  const { attackMs, holdMs, releaseMs } = tokens.MIX.ducking;
  const end = when + (attackMs + holdMs) / 1000;
  const active = when < duckEnd;
  const deeper = !active || db < duckDepth;
  if (deeper) {
    duckDepth = db;
  }
  const newEnd = Math.max(active ? duckEnd : 0, end);
  if (!deeper && newEnd <= duckEnd) {
    return;
  }
  duckEnd = newEnd;
  for (const n of g.duckNodes) {
    const p = n.gain;
    p.cancelScheduledValues(when);
    p.setTargetAtTime(volume.dB(duckDepth), when, attackMs / 3000);
    p.setTargetAtTime(1, duckEnd, releaseMs / 3000);
  }
}
