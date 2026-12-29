// Ticket #66: the two studios (Build my PC, Gallery) seen through the director (director.ts) with a fake backend.
// Covers: the menu's music goes on in a studio, never the game's; the room loop stays silent in a studio and
// returns on leaving it; going back to the game restores the game music; the studio key is F whatever the save's level.
// Values come from MIX and keys.ts, never typed in here. Acceptance criteria only: no coder API is assumed beyond the director.
import { describe, expect, it } from 'vitest';
import * as audioDirector from './director';
import { keyName, keyPcForLevel } from './keys';
import type { Wish } from './band/plan';

type LoopId = 'amb_room_city_loop' | 'amb_machine_hum_loop' | 'amb_rack_hum_loop' | 'amb_aircon_loop';

type Call =
  { kind: 'music'; wish: Wish } | { kind: 'key'; pc: number } | { kind: 'loop'; id: LoopId; op: 'start' | 'stop' };

const ROOM = 'amb_room_city_loop' as const;
const KEY_F = keyPcForLevel(1);

function fakeBackend() {
  const calls: Call[] = [];
  const sink = {
    playCue(_id: string) {
      /* no-op */
    },
    setKeyPc(pc: number) {
      calls.push({ kind: 'key', pc });
    },
    setMusic(wish: Wish) {
      calls.push({ kind: 'music', wish });
    },
    alarmMusic() {
      /* no-op */
    },
    startLoop(id: LoopId) {
      calls.push({ kind: 'loop', id, op: 'start' });
    },
    stopLoop(id: LoopId) {
      calls.push({ kind: 'loop', id, op: 'stop' });
    },
    setLoop() {
      /* no-op */
    },
    dipLoop() {
      /* no-op */
    },
  };
  return {
    sink,
    calls,
    /** What the band was last asked to play. */
    music: () => calls.findLast((c) => c.kind === 'music')?.wish,
    keyPcs: () => calls.filter((c): c is Extract<Call, { kind: 'key' }> => c.kind === 'key').map((c) => c.pc),
    roomStarts: () => calls.filter((c) => c.kind === 'loop' && c.id === ROOM && c.op === 'start'),
    roomStops: () => calls.filter((c) => c.kind === 'loop' && c.id === ROOM && c.op === 'stop'),
  };
}

const snap = (level: number, phase: audioDirector.DirectorSnap['phase'] = 'running'): audioDirector.DirectorSnap => ({
  log: [],
  level: { level },
  phase,
});

function setup() {
  const b = fakeBackend();
  const d = audioDirector.createDirector(b.sink);
  return { b, d };
}

/** Enter a scene, after the unlock: the screen, then a snapshot shows the game is running. */
function play(d: ReturnType<typeof audioDirector.createDirector>, scene: audioDirector.Scene, level = 1) {
  d.onScene(scene);
  d.onSnapshot(snap(level, 'running'));
}

describe('studio: the music', () => {
  it.each(['build', 'gallery'] as const)('from the main menu, the menu music goes on in %s', (studio) => {
    const { b, d } = setup();
    d.onUnlock();
    d.onScene('menu');
    d.onSnapshot(snap(3, 'idle-os'));
    const asked = b.calls.filter((c) => c.kind === 'music').length;
    d.onScene(studio);
    expect(b.music()).toStrictEqual({ mood: 'menu', keyPc: KEY_F });
    expect(b.calls.filter((c) => c.kind === 'music')).toHaveLength(asked);
  });

  it.each(['build', 'gallery'] as const)(
    'from the game, %s plays the menu music, and the game gets its own back',
    (studio) => {
      const { b, d } = setup();
      d.onUnlock();
      play(d, 'game', 3);
      const game = { mood: 'working', keyPc: keyPcForLevel(3) };
      expect(b.music()).toStrictEqual(game);
      d.onScene(studio);
      d.onSnapshot(snap(3, 'running'));
      expect(b.music()).toStrictEqual({ mood: 'menu', keyPc: KEY_F });
      d.onScene('game');
      expect(b.music()).toStrictEqual(game);
    },
  );
});

describe('studio: the room ambience follows the screen', () => {
  it('a studio plays no room loop; leaving it to the main menu starts the room loop again', () => {
    const { b, d } = setup();
    d.onUnlock();
    d.onScene('menu');
    expect(b.roomStarts()).toHaveLength(1);
    d.onScene('build');
    expect(b.roomStops()).toHaveLength(1);
    d.onScene('menu');
    expect(b.roomStarts()).toHaveLength(2);
  });

  it('leaving a studio to the game starts the room loop again (one start per return)', () => {
    const { b, d } = setup();
    d.onUnlock();
    d.onScene('game');
    d.onScene('gallery');
    d.onScene('game');
    expect(b.roomStarts()).toHaveLength(2);
    expect(b.roomStops()).toHaveLength(1);
  });
});

describe('studio: the level key is F', () => {
  it('a level 3 save does not move the build studio off F', () => {
    const { b, d } = setup();
    d.onUnlock();
    d.onScene('build');
    d.onSnapshot(snap(3, 'running'));
    expect(b.keyPcs().every((pc) => pc === KEY_F)).toBe(true);
    expect(keyName(KEY_F)).toBe('F');
  });

  it('after a level 3 game, entering the gallery sets the key back to F', () => {
    const { b, d } = setup();
    d.onUnlock();
    play(d, 'game', 3);
    d.onScene('gallery');
    d.onSnapshot(snap(3, 'running'));
    const pcs = b.keyPcs();
    expect(pcs.at(-1)).toBe(KEY_F);
  });
});
