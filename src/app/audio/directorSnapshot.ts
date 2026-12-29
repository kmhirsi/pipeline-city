// What a snapshot plays: the key, the ambience and music inputs, the cues of its new notes, the stinger and the state rules.
import { keyPcForLevel } from './keys';
import { cueForNote } from './events';
import * as musicNotes from './musicNotes';
import * as stressModel from './stress';
import * as directorState from './directorState';
import { breakerCues, hardFault, seenState, stateCues } from './stateRules';
import type { DirectorSnap } from './director';
import type { GameEvent } from '../../worker/game/types';

type State = directorState.DirectorState;
/** Plays the music note of an event, `at` seconds from now, in the key `pc` (`director.ts`). */
export type PlayNotes = (spec: musicNotes.NoteSpec, at: number, pc: number) => void;

/** Seconds between the cues of one snapshot: the notes of one tick play in log order, 40 ms apart. */
export const NOTE_GAP_S = 0.04;
/** At most this many note cues start in one beat: the rest of a crowd merge. */
const EVENTS_PER_BEAT = 4;

/** The key, the hum and the music's inputs. */
function feedSound(st: State, s: DirectorSnap): void {
  st.gameKeyPc = keyPcForLevel(s.level.level);
  const key = directorState.shownKey(st, st.gameKeyPc);
  directorState.setKey(st, key);
  st.ambience.onSnapshot({ powered: s.powered === true && !st.server, devices: s.devices ?? [] });
  st.music.onPhase(s.phase);
  st.music.onKey(st.gameKeyPc);
  st.music.onStress(stressModel.stressAmount(s));
  st.sandbox = s.sandbox === true;
}

/** The cues played for one snapshot: how many, and the note kinds that played one. */
interface Played {
  count: number;
  families: Set<string>;
}

interface LogPass {
  /** A queued swap finished in this snapshot. */
  swapDone: boolean;
  playNotes: PlayNotes;
}

/** The cue of each new note, 40 ms apart, with its music note. */
function playLog(st: State, fresh: readonly GameEvent[], { swapDone, playNotes }: LogPass): Played {
  const played: Played = { count: 0, families: new Set() };
  let swapCued = false;
  for (const e of fresh) {
    let id = cueForNote(e);
    if (id === 'install' && swapDone) {
      id = swapCued ? null : 'swap_done';
      swapCued = true;
    }
    const at = played.count * NOTE_GAP_S;
    if (id) {
      // A state rule of the same family is skipped (one fault, not two).
      played.families.add(e.kind);
      st.sink.playCue(id, { delayS: at, perBeat: EVENTS_PER_BEAT });
      played.count++;
    }
    // The event's music note plays with its cue (not in place of it), in the level's key. No key yet: none.
    const spec = musicNotes.noteSpecFor(e);
    if (spec && st.keyPc !== null) {
      playNotes(spec, at, st.keyPc);
    }
  }
  return played;
}

/**
 * A level note plays the stinger once, for the level now shown (several levels in one tick: one stinger).
 * A level change with no note (a load, a new game, a sandbox level) moves the key and plays nothing.
 */
function levelStinger(st: State, lvl: number, noted: boolean): void {
  if (noted) {
    directorState.stinger(st, lvl);
  } else {
    st.stingerLevel = lvl;
  }
  st.level = lvl;
}

/** The state rules against the last snapshot. A save loaded (the tick went back) is one snapshot of silence, like the notes. */
function playStateRules(st: State, s: DirectorSnap, played: Played): void {
  const before = st.prevState;
  const now = seenState(s, before);
  st.prevState = now;
  const loaded = before?.baseTick !== undefined && now.baseTick !== undefined && now.baseTick < before.baseTick;
  if (!before || loaded) {
    return;
  }
  // (a breaker is a thing in the room: it snaps at once, with the fault's tone after it)
  for (const id of breakerCues(before, now)) {
    st.sink.playCue(id);
  }
  let i = played.count;
  for (const id of stateCues(before, now, played.families)) {
    st.sink.playCue(id, { delayS: i++ * NOTE_GAP_S });
  }
  // The music's fault stinger is its own sound: a note of the same fault does not skip it.
  if (hardFault(before, now)) {
    st.music.onFault();
  }
}

/** The notes of what happens to a machine itself. Money, clients and levels are of the business: they sound whichever machine they came from. */
const AT_THE_MACHINE: ReadonlySet<string> = new Set(['install', 'cable', 'power', 'key', 'job', 'ecc', 'fault', 'net']);

/** The player hears a machine only while it is in view. (The toast that names the other machine has its own sound.) */
const heard = (e: GameEvent, machine: number): boolean => (e.machine ?? 1) === machine || !AT_THE_MACHINE.has(e.kind);

/** Another machine came into view: what it does now is no change of the last one. */
function lookAt(st: State, machine: number): void {
  if (st.machine !== machine) {
    st.machine = machine;
    st.prevPending = null;
    st.prevState = null;
  }
}

/** `machine`: the id of the machine in view, whose snapshot this is. */
export function onSnapshot(
  st: State,
  s: DirectorSnap,
  { machine, playNotes }: { machine: number; playNotes: PlayNotes },
): void {
  lookAt(st, machine);
  const fresh = st.notes.fresh(s.log).filter((e) => heard(e, machine));
  feedSound(st, s);
  // A swap finished when the queue shrank. Its `install` notes play one `swap_done` (SPEC §3.2, "Swap done").
  const pending = s.pendingSwaps?.length ?? 0;
  const swapDone = st.prevPending !== null && pending < st.prevPending;
  st.prevPending = pending;
  const played = playLog(st, fresh, { swapDone, playNotes });
  const noted = fresh.some((e) => e.kind === 'level');
  levelStinger(st, s.level.level, noted);
  playStateRules(st, s, played);
  if (st.racks.beepDue(s.site?.power.batteries ?? [], st.clock())) {
    st.sink.playCue('battery_beep');
  }
}
