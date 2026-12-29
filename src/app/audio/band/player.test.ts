import { describe, expect, it } from 'vitest';
import { must } from '../../../core/sim/must';
import { BAND_NOTES } from '../tokens/band';
import * as score from './score';
import { cutOf } from './player';
import { PIECES } from './pieces';
import { shiftTo } from './plan';

const pitched = (n: score.BandNote): boolean => n.player !== 'drums';

/** Every pitch of every piece in all keys, with each instrument that plays it, once: 'bass 41'. */
function everyPitch(): Set<string> {
  const seen = new Set<string>();
  for (let piece = 0; piece < PIECES.length * 3; piece++) {
    for (let bar = 0; bar < score.barCount(piece); bar++) {
      const notes = score
        .barNotes({ piece, bar }, { keys: 'full', bass: 'full', tune: true })
        .filter((n) => pitched(n));
      for (const n of notes) {
        for (let pc = 0; pc < 12; pc++) {
          seen.add(`${n.instrument} ${Number(n.sound) + shiftTo(pc)}`);
        }
      }
    }
  }
  return seen;
}
const isPitched = (name: string): name is 'keysSoft' | 'keysHard' | 'pluck' | 'vibes' | 'bass' =>
  ['keysSoft', 'keysHard', 'pluck', 'vibes', 'bass'].includes(name);
/** How far the note of the file is shifted, in semitones. */
function shiftOf(pitch: string): number {
  const [name = '', midi] = pitch.split(' ');
  if (!isPitched(name)) {
    return Infinity;
  }
  const cut = cutOf(name, Number(midi));
  return Math.abs(12 * Math.log2(cut?.rate ?? 0));
}

describe('the note files', () => {
  it('have a note within two semitones of every note of every piece, in every key and with every lead', () => {
    const pitches = [...everyPitch()];
    expect(pitches.length).toBeGreaterThan(50);
    expect(pitches.filter((p) => shiftOf(p) > 2.01)).toStrictEqual([]);
  });

  it('a pitch between two notes plays from the nearer one, a drum as it is', () => {
    const low = Number(must(Object.keys(BAND_NOTES.bass)[0], 'lowest note'));
    expect(cutOf('bass', low + 1)?.rate).toBeCloseTo(2 ** (1 / 12), 9);
    expect(cutOf('drums', 'kick')?.rate).toBe(1);
    expect(cutOf('drums', 'cowbell')).toBeNull();
  });
});
