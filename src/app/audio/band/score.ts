// Reads the score (`pieces.ts`) and gives the notes of one bar, as each player of the band plays it. Pure: no clock and no sound.
import { must } from '../../../core/sim/must';
import * as pieces from './pieces';

export const BEATS = 4;
export const SECTION_BARS = 8;
/** Where the swung half of a beat falls (0 to 1). */
export const SWING = 0.66;

export type Player = 'keys' | 'tune' | 'bass' | 'drums';
export type Instrument = 'keysSoft' | 'keysHard' | 'pluck' | 'vibes' | 'bass' | 'drums';

/** One note: its beat in the bar, its length in beats (null: it rings out), its strength (0 to 1) and its place from left (-1) to right (1). */
export interface BandNote {
  readonly player: Player;
  readonly instrument: Instrument;
  /** A MIDI number in F, or the name of a drum sound. */
  readonly sound: number | string;
  readonly beat: number;
  readonly beats: number | null;
  readonly gain: number;
  readonly pan: number;
}

/** What each player does. Absent: silent. */
export interface Arrangement {
  readonly keys: 'full' | 'sparse';
  readonly bass?: 'full' | 'two' | 'pedal';
  readonly drums?: boolean;
  readonly tune?: boolean;
}

interface TuneNote {
  readonly beat: number;
  readonly midi: number;
}
interface Bar {
  readonly chord: string;
  readonly next: string;
  readonly comp: pieces.Comp;
  readonly tune: readonly TuneNote[];
  /** The last bar of its section: the brushes turn it round. */
  readonly last: boolean;
}

const STEP_OF: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** `2+D5`: the swung half after beat 2, D5. */
function tuneNote(text: string): TuneNote {
  const m = must(/^(?<beat>[1-4])(?<swung>\+?)(?<step>[A-G])(?<octave>\d)$/u.exec(text), `note ${text}`);
  const [, beat = '1', swung = '', step = 'C', octave = '4'] = m;
  return {
    beat: Number(beat) - 1 + (swung === '' ? 0 : SWING),
    midi: 12 * (Number(octave) + 1) + must(STEP_OF[step], step),
  };
}

const tuneBar = (text: string): TuneNote[] => (text === '-' ? [] : text.split(' ').map((t) => tuneNote(t)));

const sectionChords = (s: pieces.Section): string[] => s.chords.split(' ');

/** The bars of a piece, in the order they play. */
function barsOf(piece: pieces.Piece): Bar[] {
  const sections = piece.form.map((id) => must(piece.sections[id], `section ${id}`));
  const chords = sections.flatMap((s) => sectionChords(s));
  const tunes = sections.flatMap((s) => s.tune.split(' | ').map((t) => tuneBar(t)));
  return chords.map((chord, i) => ({
    chord,
    next: must(chords[(i + 1) % chords.length], 'next chord'),
    comp: must(sections[Math.floor(i / SECTION_BARS)], 'section').comp[i % 2 === 0 ? 0 : 1],
    tune: must(tunes[i], `tune of bar ${i}`),
    last: i % SECTION_BARS === SECTION_BARS - 1,
  }));
}

const read = new Map<pieces.Piece, readonly Bar[]>();
const pieceAt = (piece: number): pieces.Piece => must(pieces.PIECES[piece % pieces.PIECES.length], `piece ${piece}`);
function bars(piece: number): readonly Bar[] {
  const p = pieceAt(piece);
  const known = read.get(p) ?? barsOf(p);
  read.set(p, known);
  return known;
}

/** The bars of the `piece`th piece since the music began (the pieces go round). */
export const barCount = (piece: number): number => bars(piece).length;

/** A bar of the music: the count of its piece since the music began, and its place in the piece. */
export interface BarAt {
  readonly piece: number;
  readonly bar: number;
}
const barOf = ({ piece, bar }: BarAt): Bar => must(bars(piece)[bar], `bar ${bar} of piece ${piece}`);

/** A whole number from others, spread evenly: the hand's small differences, the same each time a bar is planned. */
export function spread(...of: number[]): number {
  let h = 0x81_1c_9d_c5;
  for (const x of of) {
    h = Math.imul(h ^ Math.round(x * 100), 0x01_00_01_93);
    h ^= h >>> 13;
  }
  return Math.imul(h ^ (h >>> 16), 0x5b_d1_e9_95) >>> 0;
}
/** A small difference round 0, at most `most`. */
const about = (most: number, ...of: number[]): number => ((spread(...of) % 1000) / 500 - 1) * most;

type Strike = readonly [beat: number, beats: number, gain: number];
const COMPS: Readonly<Record<pieces.Comp, readonly Strike[]>> = {
  shift: [
    [0, 1.9, 1],
    [1 + SWING, 0.8, 0.55],
    [2 + SWING, 1.3, 0.75],
  ],
  charleston: [
    [0, 1.4, 0.95],
    [1 + SWING, 1.9, 0.65],
  ],
  push: [
    [0, 2.6, 0.9],
    [3, 0.8, 0.5],
  ],
  held: [[0, 3.8, 0.8]],
};
const SPARSE: readonly Strike[] = [[0, 3.8, 0.75]];
/** A touch at least this strong takes the hard notes of the piano. */
const HARD = 0.8;
/** The four notes of a chord, one after the other (beats), and their places. */
const STRUM = 0.016;
const CHORD_PANS = [-0.45, -0.15, 0.15, 0.45] as const;

const chordNotes = (chord: string, [beat, beats, gain]: Strike): BandNote[] =>
  must(pieces.CHORDS[chord], `chord ${chord}`)[1].map((sound, j) => ({
    player: 'keys',
    instrument: gain >= HARD ? 'keysHard' : 'keysSoft',
    sound,
    beat: beat + STRUM * j,
    beats,
    gain,
    pan: must(CHORD_PANS[j], 'place'),
  }));

/** The chord of a bar struck on `beat` (a new key starts in the middle of a bar). */
export const strikeAt = (at: BarAt, beat: number): BandNote[] =>
  chordNotes(barOf(at).chord, [beat, Math.max(0.8, BEATS - beat), 0.75]);

const bassNote = (sound: number, [beat, beats, gain]: Strike): BandNote => ({
  player: 'bass',
  instrument: 'bass',
  sound,
  beat,
  beats,
  gain,
  pan: 0,
});

/** The keynote of the scale, low: what the bass holds under an overload. */
const PEDAL = 41;

function bassBar(way: NonNullable<Arrangement['bass']>, bar: Bar): BandNote[] {
  const [root] = must(pieces.CHORDS[bar.chord], `chord ${bar.chord}`);
  const [next] = must(pieces.CHORDS[bar.next], `chord ${bar.next}`);
  if (way === 'pedal') {
    return [bassNote(PEDAL, [0, 3.7, 0.7])];
  }
  if (way === 'two') {
    return [bassNote(root, [0, 1.8, 0.65]), bassNote(root + 7, [2, 1.7, 0.5])];
  }
  // The last short note leads to the next chord: its fifth from below when it moves, the octave when it stays.
  const lead = next === root ? root + 12 : next + 7;
  return [
    bassNote(root, [0, 1.4, 1]),
    bassNote(root, [1 + SWING, 0.5, 0.75]),
    bassNote(root + 7, [2 + SWING, 0.8, 0.9]),
    bassNote(lead, [3 + SWING, 0.3, 0.6]),
  ];
}

const drum = (name: string, beat: number, [gain, pan]: readonly [number, number]): BandNote => ({
  player: 'drums',
  instrument: 'drums',
  sound: name,
  beat,
  beats: null,
  gain,
  pan,
});

/** The brushes: a soft drum with the bass, a tap on 2 and 4, and a hat on each half beat. */
function drumBar(bar: Bar, seed: number): BandNote[] {
  const take = (name: string, i: number, of: number): string => `${name}${1 + (spread(seed, i) % of)}`;
  const hats = [0, 1, 2, 3].flatMap((b) => [
    drum(take('hat', b, 3), b, [0.055 + about(0.01, seed, b), 0.3]),
    drum(take('hat', b + 4, 3), b + SWING, [0.032 + about(0.008, seed, b + 4), 0.3]),
  ]);
  const notes = [
    drum('kick', 0, [0.63, 0]),
    drum('kick', 1 + SWING, [0.33, 0]),
    drum('kick', 2 + SWING, [0.5, 0]),
    drum(take('tap', 8, 3), 1, [0.17, -0.1]),
    drum(take('tap', 9, 3), 3, [0.17, -0.1]),
    drum(take('draw', 10, 2), 0, [0.07, 0.15]),
    drum(take('draw', 11, 2), 2, [0.07, 0.15]),
    ...hats,
  ];
  return bar.last ? [...notes, drum(take('tap', 12, 3), 3 + SWING, [0.12, -0.1])] : notes;
}

const LEADS = ['pluck', 'vibes', 'keysHard'] as const;
/** How strong each instrument plays the tune: they do not all carry as far. */
const LEAD_GAIN: Readonly<Record<(typeof LEADS)[number], number>> = { pluck: 1, vibes: 0.8, keysHard: 0.62 };

/** Each round of the pieces gives the tune to the next instrument. */
function leadOf(piece: number): (typeof LEADS)[number] {
  const { lead } = pieceAt(piece);
  return must(LEADS[(LEADS.indexOf(lead) + Math.floor(piece / pieces.PIECES.length)) % LEADS.length], 'lead');
}

/** A hand is never exact: a few thousandths of a beat late or early, a little stronger or softer. The first beat of the bar is on time. */
const human = (n: BandNote, seed: number, i: number): BandNote => ({
  ...n,
  beat: n.beat === 0 ? 0 : n.beat + about(0.012, seed, i, 1),
  gain: n.gain * (1 + about(0.09, seed, i, 2)),
});

/** The notes of one bar, as the band plays it in this arrangement, in F. */
export function barNotes(at: BarAt, how: Arrangement): BandNote[] {
  const bar = barOf(at);
  const seed = at.piece * 64 + at.bar;
  const strikes = how.keys === 'sparse' ? SPARSE : COMPS[bar.comp];
  const notes = strikes.flatMap((s) => chordNotes(bar.chord, s));
  if (how.bass !== undefined) {
    notes.push(...bassBar(how.bass, bar));
  }
  if (how.drums === true) {
    notes.push(...drumBar(bar, seed));
  }
  if (how.tune === true) {
    const instrument = leadOf(at.piece);
    notes.push(
      ...bar.tune.map(({ beat, midi }): BandNote => ({
        player: 'tune',
        instrument,
        sound: midi,
        beat,
        beats: null,
        gain: LEAD_GAIN[instrument] * (beat % 1 === 0 ? 1 : 0.9),
        pan: 0.25,
      })),
    );
  }
  return notes.map((n, i) => human(n, seed, i));
}
