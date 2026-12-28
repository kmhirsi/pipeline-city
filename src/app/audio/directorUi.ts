// What the UI's holds and crash play (SPEC §3.2; the clock itself has no cue: the music and the ambience follow it), and what the hands do on the screen (SPEC §3.4). `director.ts` owns the director.
import * as musicTrack from './music';
import * as directorState from './directorState';
import { cueForContact } from './contactCues';
import type { Contact } from './contacts';
import type { UiInput } from './director';

export type { Contact } from './contacts';

type State = directorState.DirectorState;

/** The cues of one change of the UI input. */
function changeCues(st: State, before: UiInput, u: UiInput): void {
  // The level-up popup opens: its stinger, unless a note of that level already played it. Before any snapshot (after a reset) nothing plays.
  const popup = u.levelUp ?? null;
  if (popup !== null && popup !== before.levelUp && st.level !== null) {
    directorState.stinger(st, popup);
  }
  // A sim crash plays the error cue.
  if (u.crashed && !before.crashed) {
    st.sink.playCue('ui_error');
  }
  // A hold starts: the in-game menu plays its panel cue. The level-up and tutorial popups play nothing.
  if (u.hold === 'menu' && before.hold !== 'menu') {
    st.sink.playCue('ui_panel_open');
  }
}

export function onUi(st: State, u: UiInput): void {
  st.ambience.onSpeed(u.speed);
  st.racks.onSpeed(u.speed);
  st.music.onSpeed(u.speed);
  st.music.onStopped(u.speed === 0);
  st.eventCap = musicTrack.EVENT_NOTES_PER_BEAT * musicTrack.speedMix(u.speed).density;
  const before = st.prevUi;
  st.prevUi = u;
  if (before) {
    changeCues(st, before, u);
  }
}

/** A contact's cue. The menu's machine and the gallery's parts move too: they stay silent. */
export function onContact(st: State, c: Contact): void {
  const cue = st.scene === 'game' || st.scene === 'build' ? cueForContact(c) : null;
  if (cue) {
    st.sink.playCue(cue.id, { delayS: cue.delayS });
  }
}
