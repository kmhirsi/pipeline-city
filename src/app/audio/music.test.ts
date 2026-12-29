// What the director asks of the band: the mood and the key, sent once per change.
import { describe, expect, it } from 'vitest';
import type { Wish } from './band/plan';
import { keyPcForLevel } from './keys';
import { createMusic } from './music';

const KEY = keyPcForLevel(3);

function setup() {
  const wishes: Wish[] = [];
  const calls: string[] = [];
  const music = createMusic({
    setMusic(w) {
      wishes.push(w);
    },
    alarmMusic() {
      calls.push('alarm');
    },
    playStinger(id) {
      calls.push(id);
    },
  });
  return { music, wishes, calls, mood: () => wishes.at(-1)?.mood };
}

/** The game on screen at level 3, its PC in this phase. */
function inGame(phase?: string) {
  const s = setup();
  s.music.onUnlock();
  s.music.onKey(KEY);
  s.music.onPhase(phase);
  s.music.onScene('game');
  return s;
}

describe('music: the screens', () => {
  it('asks for nothing before the first gesture, nor behind the boot screen', () => {
    const { music, wishes } = setup();
    music.onScene('menu');
    expect(wishes).toStrictEqual([]);
    music.onScene('boot');
    music.onUnlock();
    expect(wishes).toStrictEqual([]);
    music.onScene('menu');
    expect(wishes).toStrictEqual([{ mood: 'menu', keyPc: keyPcForLevel(1) }]);
  });

  it('the menu keeps its key whatever the save behind it, and the game takes the key of its level', () => {
    const { music, wishes } = setup();
    music.onUnlock();
    music.onScene('menu');
    music.onKey(KEY);
    expect(wishes).toHaveLength(1);
    music.onScene('game');
    expect(wishes.at(-1)).toStrictEqual({ mood: 'off', keyPc: KEY });
  });

  it('sends a wish once: a snapshot with nothing new sends none', () => {
    const { music, wishes } = inGame('running');
    const sent = wishes.length;
    music.onKey(KEY);
    music.onPhase('running');
    music.onStress(0);
    music.onStopped(false);
    expect(wishes).toHaveLength(sent);
  });
});

describe('music: the state of the PC', () => {
  it.each([
    ['off', 'off'],
    ['posting', 'off'],
    ['idle-os', 'idle'],
    ['waiting-for-key', 'idle'],
    ['running', 'working'],
    ['writing', 'working'],
    ['error', 'trouble'],
  ])('%s sounds like: %s', (phase, mood) => {
    expect(inGame(phase).mood()).toBe(mood);
  });

  it('a stopped clock is a pause in every phase, and the state comes back after it', () => {
    const { music, mood } = inGame('running');
    music.onStopped(true);
    expect(mood()).toBe('paused');
    music.onStopped(false);
    expect(mood()).toBe('working');
  });

  it('an overload starts at a stress of 0.3 and ends under 0.1, while the PC works', () => {
    const { music, mood } = inGame('running');
    const at = (stress: number) => {
      music.onStress(stress);
      return mood();
    };
    expect([0.29, 0.3, 0.12, 0.09, 0.2].map((s) => at(s))).toStrictEqual([
      'working',
      'overload',
      'overload',
      'working',
      'working',
    ]);
    music.onStress(1);
    music.onPhase('idle-os');
    expect(mood()).toBe('idle');
  });

  it('a hard failure stops the band and plays the stinger of the key, in the game alone', () => {
    const { music, calls } = inGame('error');
    music.onFault();
    expect(calls).toStrictEqual(['alarm', 'music_fault_G']);
    music.onScene('menu');
    music.onFault();
    expect(calls).toHaveLength(2);
  });
});
