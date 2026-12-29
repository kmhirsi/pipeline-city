// The score of the Night shift music: five pieces of 32 bars in the scale of F Lydian, 78 beats a minute, swung. Data only: `score.ts` reads it.
// A piece names its sections in the order they play (`form`, 8 bars each). A section has one chord per bar, the way the piano plays it, and its tune.
// The tune: bars apart by `|`, each note a beat (1 to 4, with `+` the swung half after it) and a pitch: `2+D5`. A bar with no note: `-`.
// Every note is in the scale, so the game's cues (G A B D E of it) sit on every bar, in every key.

/** How the piano plays a bar (`players.ts`). */
export type Comp = 'shift' | 'charleston' | 'push' | 'held';

export interface Section {
  readonly chords: string;
  readonly tune: string;
  /** The piano's way of the odd and of the even bars. */
  readonly comp: readonly [Comp, Comp];
}

export interface Piece {
  readonly name: string;
  /** What plays the tune the first time round. */
  readonly lead: 'pluck' | 'vibes' | 'keysHard';
  readonly form: readonly string[];
  readonly sections: Readonly<Record<string, Section>>;
}

const NIGHT_SHIFT: Piece = {
  name: 'Night shift',
  lead: 'pluck',
  form: ['a', 'answer', 'bridge', 'home'],
  sections: {
    a: {
      chords: 'FM9 Em7 Dm9 G13 FM9 Em7 Dm9 G13',
      tune: '- | - | 1E5 2+D5 3+B4 | 1+A4 | 2C5 2+E5 4G5 | 1+F5 2+D5 | 1C5 3+A4 | 1+B4 3G4',
      comp: ['shift', 'shift'],
    },
    answer: {
      chords: 'FM9 Em7 Dm9 G13 FM9 Em7 Dm9 G13',
      tune: '- | 2B4 2+D5 | 1E5 3+D5 | 1+C5 3A4 | 2C5 2+E5 4A5 | 1+G5 2+E5 4D5 | 1+C5 2+D5 3+A4 | 1B4',
      comp: ['shift', 'charleston'],
    },
    bridge: {
      chords: 'Am9 Dm9 G13 CM9 Am9 Dm9 FM7#11 G7sus',
      tune: '1E5 2+C5 3B4 | 1+A4 3+D5 | 1+B4 2+D5 4E5 | 1D5 | 1G5 2+E5 3D5 | 1+C5 3+F5 | 1E5 2+B4 3+A4 | 1+D5',
      comp: ['push', 'charleston'],
    },
    home: {
      chords: 'FM9 Em7 Dm9 G13 FM9 Em7 G7sus CM9',
      tune: '- | - | 1E5 2+D5 3+B4 | 1+A4 | 2C5 2+E5 4G5 | 1+E5 2+D5 | 1C5 2+A4 3+G4 | 1+E4',
      comp: ['shift', 'shift'],
    },
  },
};

const COLD_AISLE: Piece = {
  name: 'Cold aisle',
  lead: 'vibes',
  form: ['a', 'b', 'c', 'a'],
  sections: {
    a: {
      chords: 'Dm9 Dm9 Am9 Am9 FM9 FM9 Em11 Em11',
      tune: '1A5 | 3+G5 | 1E5 | - | 1+G5 3E5 | 1+C5 | 1D5 | 3+B4',
      comp: ['push', 'held'],
    },
    b: {
      chords: 'Dm9 Dm9 Am9 Am9 FM9 FM9 G13 G13',
      tune: '1A5 | 3+C6 | 1B5 3+G5 | 1+E5 | 1+A5 3G5 | 1+E5 | 1+D5 2+E5 4G5 | 1B4',
      comp: ['push', 'charleston'],
    },
    c: {
      chords: 'CM9 CM9 G13 G13 FM9 FM9 G7sus G13',
      tune: '1G5 2+E5 | 3D5 | 1+E5 3B4 | - | 1A5 2+G5 | 3+E5 | 1+D5 3C5 | 1D5',
      comp: ['held', 'charleston'],
    },
  },
};

const LOAD_BALANCE: Piece = {
  name: 'Load balance',
  lead: 'pluck',
  form: ['a', 'b', 'c', 'b'],
  sections: {
    a: {
      chords: 'Dm9 G13 CM9 FM7#11 Dm9 G13 Em7 Am9',
      tune: '1+D5 2D5 2+F5 3+E5 | 1+D5 3B4 | 1+E5 2+G5 3+E5 | 1B4 | 1+F5 2F5 2+A5 3+G5 | 1+E5 3D5 | 1+G5 2+E5 3+D5 | 1C5',
      comp: ['charleston', 'shift'],
    },
    b: {
      chords: 'Dm9 G13 CM9 FM7#11 Dm9 G13 CM9 CM9',
      tune: '1+A4 2C5 2+D5 3+F5 | 1+E5 3D5 | 1+B4 2+D5 3+E5 | 1+B4 3A4 | 1+D5 2F5 2+A5 4G5 | 1+E5 2+D5 3+B4 | 1C5 | 2+G4 3+B4',
      comp: ['charleston', 'push'],
    },
    c: {
      chords: 'FM9 Em7 Dm9 CM9 FM9 Em7 G7sus G13',
      tune: '1+A4 2C5 2+E5 4G5 | 1+D5 3B4 | 1+F5 2+E5 4C5 | 1D5 | 1+C5 2+E5 4A5 | 1G5 3+E5 | 1+D5 2+C5 3+D5 | 1B4',
      comp: ['shift', 'charleston'],
    },
  },
};

const LAST_TRAIN: Piece = {
  name: 'Last train',
  lead: 'keysHard',
  form: ['a', 'b', 'c', 'b'],
  sections: {
    a: {
      chords: 'CM9 Am9 FM9 G7sus Em7 Am9 Dm9 G13',
      tune: '1E5 3D5 | 1+C5 2+B4 | 1A4 3+C5 | 1D5 | 1G5 3+E5 | 1+E5 2+D5 3+C5 | 1+A4 3F5 | 1E5 3D5',
      comp: ['held', 'push'],
    },
    b: {
      chords: 'CM9 Am9 FM9 G7sus Em7 Am9 G7sus CM9',
      tune: '1E5 3G5 | 1+E5 2+C5 | 1A4 3+E5 | 1D5 | 1B4 2+D5 4G5 | 1+E5 3C5 | 1+D5 2+C5 3+A4 | 1G4',
      comp: ['push', 'charleston'],
    },
    c: {
      chords: 'FM9 FM7#11 Em7 Em11 Dm9 Dm9 G7sus G13',
      tune: '1A5 2+G5 | 3E5 | 1+G5 2+D5 | 3+B4 | 1F5 2+E5 | 3+C5 | 1+D5 3G5 | 1E5 3+D5',
      comp: ['shift', 'held'],
    },
  },
};

const QUIET_RACK: Piece = {
  name: 'Quiet rack',
  lead: 'vibes',
  form: ['a', 'b', 'a', 'c'],
  sections: {
    a: {
      chords: 'Em11 FM9 Em11 FM9 Em11 FM9 Dm9 G13',
      tune: '1+B4 3D5 | 1E5 | - | 2+C5 3+E5 | 1+G5 3D5 | 1E5 | 1+A4 3C5 | 1B4',
      comp: ['charleston', 'held'],
    },
    b: {
      chords: 'Am9 Am9 FM9 FM9 Dm9 Dm9 Em7 G7sus',
      tune: '1G5 | 1+E5 3B4 | 1+A4 2+C5 4E5 | - | 1F5 2+E5 | 3+C5 | 1+D5 3B4 | 1+A4',
      comp: ['shift', 'held'],
    },
    c: {
      chords: 'Em11 FM9 Em11 FM9 Dm9 G13 FM9 FM9',
      tune: '1+B4 3D5 | 1E5 | 3+G5 | 1+E5 | 1+C5 3A4 | 1B4 3+D5 | 1E5 | -',
      comp: ['charleston', 'push'],
    },
  },
};

/** The pieces in the order the game plays them. The menu and a new game start on the first. */
export const PIECES: readonly Piece[] = [NIGHT_SHIFT, COLD_AISLE, LOAD_BALANCE, LAST_TRAIN, QUIET_RACK];

/** The chords: the bass note, and the piano's four notes above it (MIDI, in F). */
export const CHORDS: Readonly<Record<string, readonly [bass: number, voicing: readonly number[]]>> = {
  FM9: [41, [57, 60, 64, 67]],
  'FM7#11': [41, [57, 59, 64, 67]],
  Em7: [40, [55, 59, 62, 67]],
  Em11: [40, [57, 59, 62, 67]],
  Dm9: [38, [57, 60, 64, 65]],
  G13: [43, [57, 59, 62, 64]],
  G7sus: [43, [57, 60, 62, 65]],
  Am9: [45, [55, 59, 60, 64]],
  CM9: [36, [55, 59, 62, 64]],
};
