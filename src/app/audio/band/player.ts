// The players of the music: they sound the notes of the conductor from the note files (`tokens/band.ts`), a bar ahead on the audio clock.
// One source and one gain per note. The piano and the tune share one room (a convolver), and the tune has an echo in the time of the swing.
import { MIX } from '../mixTokens';
import { BAND_NOTES, BAND_SCALE, ROOM_ENERGY } from '../tokens/band';
import * as plan from './plan';
import * as score from './score';

const { band } = MIX.music;

/** The note file of an instrument, and the room: `music/band/<name>.ogg`. */
const bandFile = (name: score.Instrument | 'room'): string => `music/band/${name}.ogg`;
/** What the first bar needs, then the rest. */
export const FIRST_FILES = [bandFile('keysSoft'), bandFile('keysHard'), bandFile('room')];
export const BAND_FILES = [...FIRST_FILES, bandFile('pluck'), bandFile('bass'), bandFile('drums'), bandFile('vibes')];

/** A note let go dies away over this (s). */
const RELEASE_S = 0.25;
/** The least time from now to a note that still starts in time (s). */
const LATE_S = 0.005;

/** Where a note stands in its file, and the rate that brings it to its pitch. */
interface Cut {
  readonly start: number;
  readonly length: number;
  readonly rate: number;
}

const PITCHES = new Map<score.Instrument, readonly number[]>();
function pitchesOf(instrument: score.Instrument): readonly number[] {
  const known = PITCHES.get(instrument) ?? Object.keys(BAND_NOTES[instrument]).map(Number);
  PITCHES.set(instrument, known);
  return known;
}

function nearest(of: readonly number[], to: number): number {
  let best = Infinity;
  for (const x of of) {
    if (Math.abs(x - to) < Math.abs(best - to)) {
      best = x;
    }
  }
  return best;
}

function noteTable(instrument: score.Instrument): Readonly<Record<string, readonly number[]>> {
  return BAND_NOTES[instrument];
}

/** The nearest note of the file, shifted to the pitch. A drum has a name and plays as it is. */
export function cutOf(instrument: score.Instrument, sound: number | string): Cut | null {
  const table = noteTable(instrument);
  const from = typeof sound === 'string' ? sound : nearest(pitchesOf(instrument), sound);
  const [start, length] = table[from] ?? [];
  if (start === undefined || length === undefined) {
    return null;
  }
  return { start, length, rate: typeof sound === 'string' ? 1 : 2 ** ((sound - Number(from)) / 12) };
}

interface Voice {
  readonly player: score.Player;
  readonly at: number;
  readonly end: number;
  readonly src: AudioBufferSourceNode;
  readonly gain: GainNode;
}

/** The ways into the mix: one per player and place, made on first use. */
function openDesk(ctx: BaseAudioContext, to: AudioNode, sound: (file: string) => AudioBuffer | undefined) {
  const gainNode = (value: number): GainNode => {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  };
  const echoRoom = ctx.createConvolver();
  echoRoom.normalize = false;
  echoRoom.connect(to);
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = band.keysHz;
  tone.connect(to);
  const wet = (from: AudioNode, level: number): void => {
    from.connect(gainNode(level / ROOM_ENERGY)).connect(echoRoom);
  };
  wet(tone, band.keysRoom);
  const tune = gainNode(1);
  tune.connect(to);
  wet(tune, band.tuneRoom);
  const echo = ctx.createDelay(1);
  echo.delayTime.value = score.SWING * plan.BEAT_S;
  const side = ctx.createStereoPanner();
  side.pan.value = -0.25;
  tune.connect(gainNode(band.echo)).connect(echo);
  echo.connect(gainNode(band.echo)).connect(echo);
  echo.connect(side).connect(to);
  const into: Record<score.Player, AudioNode> = { keys: tone, tune, bass: to, drums: to };
  const ways = new Map<string, AudioNode>();
  return {
    tone,
    /** The room's file is in: from now on the piano and the tune sound in it. */
    openRoom: (): void => {
      echoRoom.buffer ??= sound(bandFile('room')) ?? null;
    },
    way: (n: plan.PlannedNote): AudioNode => {
      const key = `${n.player} ${n.pan}`;
      let way = ways.get(key);
      if (!way) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = n.pan;
        pan.connect(gainNode(band.gain[n.player] / BAND_SCALE)).connect(into[n.player]);
        way = pan;
        ways.set(key, way);
      }
      return way;
    },
  };
}

/** One note on its way: a source and its gain, started on the audio clock. */
function sing(
  ctx: BaseAudioContext,
  n: plan.PlannedNote,
  { buffer, cut, way }: { buffer: AudioBuffer; cut: Cut; way: AudioNode },
): Voice {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = cut.rate;
  const gain = ctx.createGain();
  gain.gain.value = n.gain;
  src.connect(gain).connect(way);
  const rings = cut.length / cut.rate;
  const held = n.length === null ? rings : Math.min(rings, n.length + RELEASE_S);
  src.start(n.at, cut.start, cut.length);
  if (held < rings) {
    gain.gain.setValueAtTime(n.gain, n.at + held - RELEASE_S);
    gain.gain.linearRampToValueAtTime(0, n.at + held);
    src.stop(n.at + held);
  }
  return { player: n.player, at: n.at, end: n.at + held, src, gain };
}

/** A sounding note dies away from `from` on. */
function damp(v: Voice, from: number, fadeS: number): void {
  v.gain.gain.cancelScheduledValues(from);
  v.gain.gain.setTargetAtTime(0, from, fadeS / 4);
  v.src.stop(from + fadeS * 1.5);
}

/** `sound` gives a decoded file, or undefined while it loads: its notes are skipped, never late. */
export function createPlayer(
  ctx: BaseAudioContext,
  to: AudioNode,
  sound: (file: string) => AudioBuffer | undefined,
): plan.BandOut {
  const desk = openDesk(ctx, to, sound);
  const voices = new Set<Voice>();

  function start(n: plan.PlannedNote): void {
    const buffer = sound(bandFile(n.instrument));
    const cut = cutOf(n.instrument, n.sound);
    if (!buffer || !cut || n.at < ctx.currentTime - LATE_S) {
      return;
    }
    const voice = sing(ctx, n, { buffer, cut, way: desk.way(n) });
    voices.add(voice);
    // oxlint-disable-next-line unicorn/prefer-add-event-listener -- a source has one end handler, and the test doubles model `onended`
    voice.src.onended = () => {
      voices.delete(voice);
      voice.gain.disconnect();
    };
  }

  return {
    play(notes) {
      desk.openRoom();
      for (const n of notes) {
        start(n);
      }
    },
    cut(from, { players, fadeS }) {
      for (const v of voices) {
        if (players?.has(v.player) === false) {
          continue;
        }
        if (v.at >= from - 1e-6) {
          v.src.stop();
          voices.delete(v);
        } else if (fadeS !== undefined && v.end > from) {
          damp(v, from, fadeS);
        }
      }
    },
    dark(on, at) {
      const p = desk.tone.frequency;
      p.cancelScheduledValues(at);
      p.setTargetAtTime(on ? band.darkHz : band.keysHz, at, MIX.pause.fadeMs / 3000);
    },
  };
}
