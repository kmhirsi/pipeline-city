// The conductor on a clock the test moves: what it plans, when it changes, and what it takes back.
import { describe, expect, it } from 'vitest';
import * as conducting from './conductor';
import * as plan from './plan';
import type { Player } from './score';

const F = 5;
const C = 0;
const NEAR = 0.02;

/** A sink that keeps the notes as the ear would get them: a note taken back is gone. */
function fakeBand() {
  let notes: plan.PlannedNote[] = [];
  const fades: number[] = [];
  const darks: boolean[] = [];
  const out: plan.BandOut = {
    play(more) {
      notes.push(...more);
    },
    cut(from, { players, fadeS }) {
      notes = notes.filter((n) => n.at < from || players?.has(n.player) === false);
      if (fadeS !== undefined) {
        fades.push(from);
      }
    },
    dark(on) {
      darks.push(on);
    },
  };
  return {
    out,
    fades,
    darks,
    /** The notes that start in [from, to). */
    between: (from: number, to: number) => notes.filter((n) => n.at >= from - NEAR && n.at < to - NEAR),
  };
}

interface Play {
  readonly band: ReturnType<typeof fakeBand>;
  readonly conductor: conducting.Conductor;
  /** Moves the clock to `to`, four looks a second, with this wish. */
  run: (to: number, mood: plan.Mood | null, keyPc?: number) => void;
  players: (from: number, to: number) => Player[];
}
/** The first bar line: the clock starts at 0. */
const T0 = 0.06;
const bar = (n: number): number => T0 + n * plan.BAR_S;

function setup(): Play {
  const band = fakeBand();
  const conductor = conducting.createConductor(band.out);
  let now = 0;
  return {
    band,
    conductor,
    run(to, mood, keyPc = F) {
      while (now < to) {
        conductor.wish({ mood, keyPc }, now);
        conductor.tick(now);
        now = Math.min(to, now + 0.25);
      }
    },
    players: (from, to) => [...new Set(band.between(from, to).map((n) => n.player))].toSorted(),
  };
}

describe('conductor: the bars', () => {
  it('starts within a tenth of a second, and plays one bar after the other with no gap', () => {
    const { band, run } = setup();
    run(bar(40), 'menu');
    expect(band.between(0, 0.1).length).toBeGreaterThan(0);
    for (let n = 0; n < 40; n++) {
      const [first] = band.between(bar(n), bar(n + 1)).toSorted((a, b) => a.at - b.at);
      expect(first?.at, `bar ${n}`).toBeCloseTo(bar(n), 6);
    }
  });

  it('plays nothing without a mood', () => {
    const { band, run } = setup();
    run(20, null);
    expect(band.between(0, 40)).toStrictEqual([]);
  });

  it('never rests in the first five minutes, then leaves 30 to 60 s of the room after each piece', () => {
    const { band, run } = setup();
    run(1200, 'working');
    const starts = band
      .between(0, 1200)
      .map((n) => n.at)
      .toSorted((a, b) => a - b);
    const gaps = starts
      .slice(1)
      .map((at, i) => ({ at, wait: at - Number(starts[i]) }))
      .filter(({ wait }) => wait > 10);
    expect(gaps.length).toBeGreaterThan(3);
    for (const { at, wait } of gaps) {
      expect(at).toBeGreaterThan(300);
      expect(wait).toBeGreaterThan(28);
      expect(wait).toBeLessThan(62);
    }
  });

  it('after a stall of the page it goes on in time, with no crowd of late notes', () => {
    const { band, conductor, run } = setup();
    run(10, 'working');
    conductor.tick(60);
    const later = band.between(60, 60 + 2 * plan.BAR_S);
    const first = Math.min(...later.map((n) => n.at));
    const line = (first - T0) / plan.BAR_S;
    expect(line - Math.round(line)).toBeCloseTo(0, 6);
    expect(later.length).toBeLessThan(80);
  });
});

describe('conductor: a change of the game', () => {
  it('new players come in on a bar line, after the new state has held for a bar', () => {
    const { run, players } = setup();
    run(bar(4) + 0.2, 'idle');
    run(bar(9), 'working');
    expect(players(bar(4), bar(5))).toStrictEqual(['bass', 'keys']);
    expect(players(bar(7), bar(8))).toStrictEqual(['bass', 'drums', 'keys', 'tune']);
  });

  it('players leave on a beat, not in the middle of one', () => {
    const { band, run } = setup();
    run(bar(6) + 0.2, 'working');
    run(bar(10), 'idle');
    const last = Math.max(
      ...band
        .between(0, bar(10))
        .filter((n) => n.player === 'drums')
        .map((n) => n.at),
    );
    expect(last).toBeGreaterThan(bar(7));
    expect(last).toBeLessThan(bar(8.5));
  });

  it('a dip shorter than a bar changes nothing', () => {
    const { run, players } = setup();
    run(bar(4), 'working');
    run(bar(4) + 2, 'idle');
    run(bar(9), 'working');
    expect(players(bar(4), bar(5))).toStrictEqual(['bass', 'drums', 'keys', 'tune']);
    expect(players(bar(5), bar(6))).toStrictEqual(['bass', 'drums', 'keys', 'tune']);
  });

  it('a pause leaves the piano alone and darker from the next beat, and the band is back after it', () => {
    const { band, run, players } = setup();
    run(bar(4) + 0.3, 'working');
    run(bar(6), 'paused');
    expect(players(bar(4) + 2 * plan.BEAT_S, bar(6))).toStrictEqual(['keys']);
    expect(band.darks.at(-1)).toBe(true);
    run(bar(9), 'working');
    expect(band.darks.at(-1)).toBe(false);
    expect(players(bar(7), bar(8))).toStrictEqual(['bass', 'drums', 'keys', 'tune']);
  });

  it('a new key starts on the next beat with a chord, and no note of the old key is left', () => {
    const { band, run } = setup();
    run(bar(4) + 0.3, 'menu', F);
    run(bar(6), 'menu', C);
    const beat = bar(4) + plan.BEAT_S;
    expect(band.fades).toHaveLength(1);
    expect(band.fades[0]).toBeCloseTo(beat, 1);
    const chord = band.between(beat, beat + 0.1).filter((n) => n.player === 'keys');
    expect(chord).toHaveLength(4);
    // C Lydian has F sharp in place of F.
    const pitches = new Set(band.between(beat, bar(6)).map((n) => Number(n.sound) % 12));
    expect(pitches.has(5)).toBe(false);
  });

  it('moves the score the shorter way to each key', () => {
    const shifts = Array.from({ length: 12 }, (_, pc) => plan.shiftTo(pc));
    expect(Math.min(...shifts)).toBe(-5);
    expect(Math.max(...shifts)).toBe(6);
    expect(plan.shiftTo(F)).toBe(0);
  });
});

describe('conductor: the alarm and the test press', () => {
  it('an alarm stops the band at once, and it comes back on a bar line after four seconds of the room', () => {
    const { band, conductor, run } = setup();
    run(bar(4) + 1, 'working');
    conductor.alarm(bar(4) + 1);
    run(bar(9), 'trouble');
    expect(band.between(bar(4) + 1.1, bar(4) + 5)).toStrictEqual([]);
    const [next] = band.between(bar(4) + 1.1, bar(9)).toSorted((a, b) => a.at - b.at);
    expect((Number(next?.at) - T0) / plan.BAR_S).toBeCloseTo(6, 3);
  });

  it('the test press plays the whole band for two bars, from silence too, and then the state again', () => {
    const quiet = setup();
    quiet.conductor.sample(1);
    expect(quiet.players(1, 1 + 2 * plan.BAR_S)).toStrictEqual(['bass', 'drums', 'keys', 'tune']);
    expect(quiet.band.between(1.2 + 2 * plan.BAR_S, 60)).toStrictEqual([]);

    const { conductor, run, players } = setup();
    run(bar(4), 'off');
    conductor.sample(bar(4));
    run(bar(9), 'off');
    expect(players(bar(4) + plan.BEAT_S, bar(6))).toStrictEqual(['bass', 'drums', 'keys', 'tune']);
    expect(players(bar(7), bar(8))).toStrictEqual(['keys']);
  });

  it('says how long the next beat is away, and the next half beat of the swing', () => {
    const { conductor, run } = setup();
    expect(conductor.wait(3, 'beat')).toBe(0);
    run(10, 'idle');
    expect(conductor.wait(bar(2) + 0.1, 'beat')).toBeCloseTo(plan.BEAT_S - 0.1, 6);
    expect(conductor.wait(bar(2) + 0.1, 'swing')).toBeCloseTo(0.66 * plan.BEAT_S - 0.1, 6);
    expect(conductor.wait(bar(2), 'swing')).toBeCloseTo(0, 6);
  });
});
