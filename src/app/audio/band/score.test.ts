import { describe, expect, it } from 'vitest';
import { CHORDS, PIECES } from './pieces';
import * as score from './score';

/** F Lydian: the notes of C major. */
const SCALE = new Set([0, 2, 4, 5, 7, 9, 11]);
const FULL: score.Arrangement = { keys: 'full', bass: 'full', drums: true, tune: true };

const allBars = PIECES.flatMap((_, piece) =>
  Array.from({ length: score.barCount(piece) }, (__, bar): score.BarAt => ({ piece, bar })),
);

/** What plays the tune the nth time round. */
const lead = (round: number): score.Instrument | undefined =>
  score
    .barNotes({ piece: round * PIECES.length, bar: 2 }, { keys: 'full', tune: true })
    .find((n) => n.player === 'tune')?.instrument;
const players = (how: score.Arrangement): score.Player[] => [
  ...new Set(score.barNotes({ piece: 0, bar: 2 }, how).map((n) => n.player)),
];
/** The pitches of a bar as pitch classes (the drums have none). */
const pitches = (at: score.BarAt): number[] =>
  score
    .barNotes(at, FULL)
    .map((n) => Number(n.sound) % 12)
    .filter((pc) => !Number.isNaN(pc));
const inBar = (n: score.BandNote): boolean => n.beat >= 0 && n.beat < score.BEATS;

describe('the score', () => {
  it('has five pieces of 32 bars, each with its own tune', () => {
    expect(PIECES).toHaveLength(5);
    expect(PIECES.map((_, i) => score.barCount(i))).toStrictEqual([32, 32, 32, 32, 32]);
    const tunes = PIECES.map((p) =>
      Object.values(p.sections)
        .map((s) => s.tune)
        .join(' '),
    );
    expect(new Set(tunes).size).toBe(5);
  });

  it('gives each section eight chords that exist and eight bars of tune', () => {
    for (const p of PIECES) {
      for (const [id, s] of Object.entries(p.sections)) {
        const chords = s.chords.split(' ');
        expect(chords, `${p.name} ${id}`).toHaveLength(score.SECTION_BARS);
        expect(chords.filter((c) => !(c in CHORDS))).toStrictEqual([]);
        expect(s.tune.split(' | '), `${p.name} ${id}`).toHaveLength(score.SECTION_BARS);
      }
    }
  });

  it('keeps every pitch in the scale, so the cues of the game fit on it', () => {
    expect(allBars.flatMap((at) => pitches(at)).filter((pc) => !SCALE.has(pc))).toStrictEqual([]);
  });

  it('keeps every note in its bar, the first beat exactly on the line, and plays a bar the same way each time', () => {
    for (const at of allBars) {
      const notes = score.barNotes(at, FULL);
      expect(notes.every((n) => inBar(n))).toBe(true);
      expect(notes.some((n) => n.beat === 0)).toBe(true);
      expect(score.barNotes(at, FULL)).toStrictEqual(notes);
    }
  });

  it('starts the tune over with another instrument each time round', () => {
    expect([0, 1, 2, 3].map((r) => lead(r))).toStrictEqual(['pluck', 'vibes', 'keysHard', 'pluck']);
  });

  it('leaves out the players an arrangement has not', () => {
    expect(players({ keys: 'sparse' })).toStrictEqual(['keys']);
    expect(players({ keys: 'full', bass: 'pedal' })).toStrictEqual(['keys', 'bass']);
    expect(players(FULL)).toStrictEqual(['keys', 'bass', 'drums', 'tune']);
  });
});
