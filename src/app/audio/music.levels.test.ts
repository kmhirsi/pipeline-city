// How loud the music is in each state, from the calls that the music sends (music.ts) to a fake sink. Every stem file is at -20 LUFS
// (music-spec.json `mix.stem_file_lufs`), so the power sum of the layer gains, on the music bus, gives the level at the output.
// The low-pass of the paused pluck takes 1.7 LU more (measured on the F stem): these numbers leave it out, so a pause is quieter still.
import { describe, expect, it } from 'vitest';
import { MIX } from './mixTokens';
import { createMusic, MENU_ID } from './music';

const STEM_LUFS = -20;

const nothing = (): void => {
  /* no-op */
};

/** A sink that keeps the gain of each stem that plays. */
function meter() {
  const gains = new Map<string, number>();
  const music = createMusic({
    startMusic: (id) => void gains.set(id, -Infinity),
    stopMusic: (id) => void gains.delete(id),
    setMusicGain: (id, gainDb) => void gains.set(id, gainDb),
    preloadMusic: nothing,
    decodeKey: nothing,
    releaseKey: nothing,
  });
  music.onUnlock();
  return {
    music,
    gains,
    lufs: (): number => {
      const power = [...gains.values()].reduce((sum, db) => sum + 10 ** (db / 10), 0);
      return STEM_LUFS + MIX.buses.music.defaultDb + 10 * Math.log10(power);
    },
  };
}

/** The level of a phase in the game at a clock speed (4 is 1x), and with the clock stopped. */
function levels(phase: string, speed = 4): { play: number; pause: number } {
  const { music, lufs } = meter();
  music.onScene('game');
  music.onKey(5);
  music.onPhase(phase);
  music.onSpeed(speed);
  const play = lufs();
  music.onSpeed(0);
  music.onStopped(true);
  return { play, pause: lufs() };
}

describe('menu music level', () => {
  it('the menu loop gets its level: -23 LUFS', () => {
    const { music, gains, lufs } = meter();
    music.onScene('menu');
    expect(gains.get(MENU_ID)).toBe(MIX.music.layerGainDb.menu);
    expect(lufs()).toBeCloseTo(-23, 0);
  });

  it('the level comes back on the way back from the game', () => {
    const { music, gains } = meter();
    music.onScene('game');
    music.onKey(5);
    music.onPhase('running');
    music.onScene('menu');
    expect([...gains]).toStrictEqual([[MENU_ID, MIX.music.layerGainDb.menu]]);
  });

  it('the level comes back when the tab comes back and the engine had dropped the calls', () => {
    const { music, gains } = meter();
    music.onScene('menu');
    gains.clear();
    music.onHidden(true, true);
    music.onHidden(false);
    expect([...gains]).toStrictEqual([[MENU_ID, MIX.music.layerGainDb.menu]]);
  });
});

describe('game music level', () => {
  it.each([
    ['off', -26],
    ['idle-os', -25],
    ['running-os', -23],
  ])('%s plays at %i LUFS', (phase, target) => {
    expect(Math.abs(levels(phase).play - target)).toBeLessThanOrEqual(0.5);
  });

  it.each(['off', 'posting', 'idle-os', 'running-os'])('%s, paused, plays at -28 LUFS', (phase) => {
    expect(Math.abs(levels(phase).pause - -28)).toBeLessThanOrEqual(0.6);
  });

  it.each(
    ['off', 'posting', 'idle-os', 'running-os', 'error'].flatMap((phase) =>
      [1, 2, 4, 8, 12, 64].map((speed): [string, number] => [phase, speed]),
    ),
  )('%s at speed %i: a pause is not louder than play', (phase, speed) => {
    const { play, pause } = levels(phase, speed);
    expect(pause).toBeLessThanOrEqual(play);
  });
});
