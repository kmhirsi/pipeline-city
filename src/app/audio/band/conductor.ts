// The conductor of the music: it changes the plan (`plan.ts`) when the game changes. Players enter on a bar line and leave on a beat, a new key starts on a
// beat, and an alarm stops the band. Pure: the caller gives the clock (seconds of the audio context) and a sink (`BandOut`).
import { MIX } from '../mixTokens';
import * as plan from './plan';
import * as score from './score';

const { ahead, room } = MIX.music;
const FIRST_BAR: score.BarAt = { piece: 0, bar: 0 };
const SAMPLE_BARS = 2;
/** The bar of the first piece where its tune starts: the sample of the music. */
const SAMPLE_AT: score.BarAt = { piece: 0, bar: 2 };

export interface Conductor {
  /** The game changed. */
  wish: (w: plan.Wish, now: number) => void;
  /** Plans the bars up to the look-ahead. Call it several times per bar. */
  tick: (now: number) => void;
  /** A critical alarm: the band stops at once, and only the room is heard for some seconds. */
  alarm: (now: number) => void;
  /** The test press: two full bars, on the next beat. */
  sample: (now: number) => void;
  /** The seconds to the next beat, or to the next half beat of the swing. 0 with no music. */
  wait: (now: number, to: 'beat' | 'swing') => number;
}

/** The players that `from` has and `to` has not. */
function leaving(from: plan.Mood, to: plan.Mood | null): Set<score.Player> {
  const a = plan.MOODS[from];
  const b = to === null ? null : plan.MOODS[to];
  const gone = new Set<score.Player>();
  if (b === null) {
    gone.add('keys');
  }
  for (const p of ['bass', 'drums', 'tune'] as const) {
    if (a[p] !== undefined && b?.[p] === undefined) {
      gone.add(p);
    }
  }
  return gone;
}

const isScreen = (a: plan.Mood | null, b: plan.Mood | null): boolean => (a === 'menu') !== (b === 'menu');

/** The players who leave stop on the next beat, the others go on, and the new ones enter on the next bar. */
function changeMood(st: plan.State, out: plan.BandOut, now: number): void {
  const { mood: from } = st;
  const { mood: to } = st.wish;
  st.mood = to;
  if (from === null) {
    out.dark(to === 'paused', now);
    return;
  }
  const beat = plan.nextBeat(st, now);
  out.cut(beat - plan.EARLY_S, { players: leaving(from, to), ...(to === null ? { fadeS: plan.DAMP_S * 3 } : {}) });
  if (from === 'paused' || to === 'paused') {
    out.dark(to === 'paused', beat);
  }
  const line = plan.nextOn(beat, st.barAt, plan.BAR_S);
  out.cut(line, {});
  plan.rewind(st, line);
  // A rest between two pieces ends when the player changes the screen.
  if (isScreen(from, to) && st.barAt > line) {
    st.barAt = line;
  }
}

/** The new key begins on the next beat: the old notes die away there, and the piano strikes the chord of the bar again. */
function changeKey(st: plan.State, out: plan.BandOut, now: number): void {
  const beat = plan.nextBeat(st, now);
  st.keyPc = st.wish.keyPc;
  out.cut(beat - plan.EARLY_S, { fadeS: plan.DAMP_S });
  const bar = st.planned.find((p) => p.at <= beat + 1e-6 && p.at + plan.BAR_S > beat + 1e-6);
  if (bar && bar.at < beat - 1e-6) {
    const gain = plan.moodGain(bar.arrangement);
    const at = { at: bar.at, shift: plan.shiftTo(st.keyPc), gain };
    out.play(
      [
        ...score.strikeAt(bar.pos, (beat - bar.at) / plan.BEAT_S),
        ...score.barNotes(bar.pos, plan.MOODS[bar.arrangement]),
      ]
        .map((n) => plan.place(n, at))
        // The chord the piano strikes now takes the place of one that comes right after it.
        .filter(
          (n, i) => n.at >= beat - plan.EARLY_S && (i < 4 || n.player !== 'keys' || n.at > beat + plan.BEAT_S / 2),
        ),
    );
  }
  plan.rewind(st, beat);
}

/** A pause and a new screen are followed at once. Any other change must hold for a bar: a short dip of a busy machine moves no player. */
function follow(st: plan.State, out: plan.BandOut, now: number): void {
  if (now < st.sampleEnd) {
    return;
  }
  const { mood: from } = st;
  const { mood: to, keyPc } = st.wish;
  if (st.begun && keyPc !== st.keyPc) {
    changeKey(st, out, now);
  }
  const atOnce = from === null || to === null || from === 'paused' || to === 'paused' || isScreen(from, to);
  if (to !== from && (atOnce || now - st.since >= plan.BAR_S)) {
    changeMood(st, out, now);
  }
}

function tick(st: plan.State, out: plan.BandOut, now: number): void {
  follow(st, out, now);
  if (st.mood === null && st.sample === 0) {
    return;
  }
  plan.begin(st, now);
  // A long stall of the page (or a time of silence): the music goes on at the bar where it would be now, in time.
  if (st.barAt + plan.BAR_S <= now) {
    st.barAt = plan.nextOn(now, st.barAt, plan.BAR_S);
  }
  while (st.barAt < now + ahead.bars * plan.BAR_S && (st.mood !== null || st.sample > 0)) {
    plan.planBar(st, out, now);
  }
}

/** The band stops at once. It starts again on a bar line, after some seconds of the room alone. */
function alarm(st: plan.State, out: plan.BandOut, now: number): void {
  if (!st.begun) {
    return;
  }
  out.cut(now, { fadeS: plan.DAMP_S });
  plan.rewind(st, now);
  plan.endSample(st);
  st.sampleEnd = 0;
  st.barAt = Math.max(st.barAt, plan.nextOn(now + room.alarmS, st.barAt, plan.BAR_S));
}

function sample(st: plan.State, out: plan.BandOut, now: number): void {
  plan.begin(st, now);
  const beat = plan.nextBeat(st, now);
  out.cut(beat - plan.EARLY_S, { fadeS: plan.DAMP_S });
  plan.rewind(st, beat);
  st.back ??= st.pos;
  st.pos = SAMPLE_AT;
  st.barAt = beat;
  st.sample = SAMPLE_BARS;
  st.sampleEnd = beat + SAMPLE_BARS * plan.BAR_S;
  out.dark(false, beat);
  tick(st, out, now);
}

function wait(st: plan.State, now: number, to: 'beat' | 'swing'): number {
  if (!st.begun || st.mood === null) {
    return 0;
  }
  const beat = plan.nextOn(now, st.barAt, plan.BEAT_S) - now;
  const swung = plan.nextOn(now, st.barAt + score.SWING * plan.BEAT_S, plan.BEAT_S) - now;
  return to === 'swing' ? Math.min(beat, swung) : beat;
}

/** `from`: the bar the music starts on. */
export function createConductor(out: plan.BandOut, from = FIRST_BAR): Conductor {
  const st = plan.newState(from);
  return {
    wish(w, now) {
      if (w.mood !== st.wish.mood) {
        st.since = now;
      }
      st.wish = w;
    },
    tick(now) {
      tick(st, out, now);
    },
    alarm(now) {
      alarm(st, out, now);
    },
    sample(now) {
      sample(st, out, now);
    },
    wait: (now, to) => wait(st, now, to),
  };
}
