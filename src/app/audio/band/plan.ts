// The plan of the music: which bar comes when, and its notes with their times. Pure. `conductor.ts` changes the plan when the game changes.
import { MIX } from '../mixTokens';
import * as score from './score';

export const BEAT_S = 60 / MIX.music.tempoBpm;
export const BAR_S = BEAT_S * score.BEATS;

/** What the game does, as the music tells it. */
export type Mood = 'menu' | 'off' | 'idle' | 'working' | 'overload' | 'trouble' | 'paused';

export const MOODS: Readonly<Record<Mood | 'sample', score.Arrangement>> = {
  menu: { keys: 'full', tune: true },
  off: { keys: 'sparse' },
  idle: { keys: 'full', bass: 'two' },
  working: { keys: 'full', bass: 'full', drums: true, tune: true },
  overload: { keys: 'full', bass: 'pedal', drums: true },
  trouble: { keys: 'sparse', bass: 'pedal' },
  paused: { keys: 'sparse' },
  /** The test press in Settings: everybody, for two bars. */
  sample: { keys: 'full', bass: 'full', drums: true, tune: true },
};

/** What the director wants to hear: null is silence. `keyPc`: the key as a pitch class (0 = C). */
export interface Wish {
  readonly mood: Mood | null;
  readonly keyPc: number;
}

/** A note with its place in time (context seconds), in the key that plays. */
export interface PlannedNote {
  readonly player: score.Player;
  readonly instrument: score.Instrument;
  readonly sound: number | string;
  readonly at: number;
  /** Seconds; null: it rings out. */
  readonly length: number | null;
  readonly gain: number;
  readonly pan: number;
}

/** What plays the notes (`player.ts`). */
export interface BandOut {
  play: (notes: readonly PlannedNote[]) => void;
  /** Takes back the notes that start at `from` or later (of these players only). `fadeS`: the ones that sound by then fade out over it. */
  cut: (from: number, how: { players?: ReadonlySet<score.Player>; fadeS?: number }) => void;
  /** The piano gets darker (the clock stands), or clear again. */
  dark: (on: boolean, at: number) => void;
}

/** The score is written in F. */
const SCORE_PC = 5;
/** The shift from F to a key, the shorter way (-5 to 6). */
export const shiftTo = (keyPc: number): number => ((((keyPc - SCORE_PC + 5) % 12) + 12) % 12) - 5;

const { room } = MIX.music;
/** The first notes start this much after the call (s). */
const START_S = 0.06;
/** A stopped chord dies away over this (s): a new key, or a critical alarm. */
export const DAMP_S = 0.3;
/** A note may come this much before its beat (`score.ts`, the hand of the player). */
export const EARLY_S = 0.02 * BEAT_S;

interface Planned {
  readonly at: number;
  readonly pos: score.BarAt;
  readonly arrangement: Mood | 'sample';
}

export interface State {
  wish: Wish;
  /** When the wish last changed: a change must hold for a bar before the band follows it. */
  since: number;
  mood: Mood | null;
  keyPc: number;
  pos: score.BarAt;
  /** When the next bar to plan starts. Every bar line is a whole number of bars from it, every beat a whole number of beats. */
  barAt: number;
  /** The music has begun: the grid stands. */
  begun: boolean;
  /** When the music began (s): it does not rest in its first minutes. */
  beganAt: number;
  planned: Planned[];
  /** Bars of the sample still to plan, and when it ends. */
  sample: number;
  sampleEnd: number;
  /** Where the music goes on after the sample. */
  back: score.BarAt | null;
}

export const newState = (pos: score.BarAt): State => ({
  wish: { mood: null, keyPc: SCORE_PC },
  since: 0,
  mood: null,
  keyPc: SCORE_PC,
  pos,
  barAt: 0,
  begun: false,
  beganAt: 0,
  planned: [],
  sample: 0,
  sampleEnd: 0,
  back: null,
});

/** The first point `step` apart from `t0` at or after `t`. */
export const nextOn = (t: number, t0: number, step: number): number => t0 + Math.ceil((t - t0) / step - 1e-9) * step;

export const nextBeat = (st: State, now: number): number => nextOn(now + START_S, st.barAt, BEAT_S);

const following = ({ piece, bar }: score.BarAt): score.BarAt =>
  bar + 1 < score.barCount(piece) ? { piece, bar: bar + 1 } : { piece: piece + 1, bar: 0 };

/** The gain of a mood: its level at the default sliders is a target of the mix (`MIX.music.moodDb`). */
export const moodGain = (m: Mood | 'sample'): number => 10 ** (MIX.music.moodDb[m] / 20);

export const place = (n: score.BandNote, by: { at: number; shift: number; gain: number }): PlannedNote => ({
  player: n.player,
  instrument: n.instrument,
  sound: typeof n.sound === 'number' ? n.sound + by.shift : n.sound,
  at: by.at + n.beat * BEAT_S,
  length: n.beats === null ? null : n.beats * BEAT_S,
  gain: n.gain * by.gain,
  pan: n.pan,
});

function notesOf(st: State, bar: Planned): PlannedNote[] {
  const shift = shiftTo(st.keyPc);
  const gain = moodGain(bar.arrangement);
  return score.barNotes(bar.pos, MOODS[bar.arrangement]).map((n) => place(n, { at: bar.at, shift, gain }));
}

/** Forgets the bars planned from `t` on: they are planned again. */
export function rewind(st: State, t: number): void {
  const first = st.planned.find((p) => p.at >= t - 1e-6);
  if (first) {
    st.pos = first.arrangement === 'sample' ? (st.back ?? st.pos) : first.pos;
    st.barAt = first.at;
  }
  st.planned = st.planned.filter((p) => p.at < t - 1e-6);
}

/** The bars of quiet after a piece: none in the first minutes, then between `minS` and `maxS`. */
function restBars(st: State): number {
  if (st.barAt - st.beganAt < room.firstS) {
    return 0;
  }
  const lo = Math.ceil(room.minS / BAR_S);
  const hi = Math.floor(room.maxS / BAR_S);
  return lo + (score.spread(st.pos.piece) % (hi - lo + 1));
}

/** The music goes on where the sample came in. */
export function endSample(st: State): void {
  st.pos = st.back ?? st.pos;
  st.back = null;
  st.sample = 0;
}

/** Plans one bar and moves to the next one. */
export function planBar(st: State, out: BandOut, now: number): void {
  const bar: Planned = { at: st.barAt, pos: st.pos, arrangement: st.sample > 0 ? 'sample' : (st.mood ?? 'menu') };
  st.planned = [...st.planned.filter((p) => p.at > now - BAR_S), bar];
  out.play(notesOf(st, bar).filter((n) => n.at >= now));
  st.barAt += BAR_S;
  st.pos = following(st.pos);
  if (st.sample > 0) {
    st.sample--;
    if (st.sample === 0) {
      endSample(st);
      out.dark(st.mood === 'paused', st.barAt);
    }
  } else if (st.pos.bar === 0) {
    st.barAt += restBars(st) * BAR_S;
  }
}

/** The first bar starts now, and with it the grid. */
export function begin(st: State, now: number): void {
  if (st.begun) {
    return;
  }
  st.begun = true;
  st.barAt = now + START_S;
  st.beganAt = now;
  st.keyPc = st.wish.keyPc;
}
