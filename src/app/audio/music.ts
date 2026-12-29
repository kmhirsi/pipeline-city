// What the game asks of the music: one wish (the mood and the key), sent when it changes. The band follows it in time (`band/conductor.ts`).
// Pure TS (no Web Audio): the director owns one and the engine is its sink (`engineBand.ts`), so tests drive it with a fake.
import { keyName, keyPcForLevel } from './keys';
import type { Scene } from './director';
import type { Mood, Wish } from './band/plan';

/** The sink the director drives (`engineBand.ts` is the real one). */
export interface MusicSink {
  /** What the band should play from now on. */
  setMusic: (wish: Wish) => void;
  /** A hard failure: the band stops, and only the room is heard for some seconds. */
  alarmMusic: () => void;
  /** A one-shot in the key (the fault stinger, the level-up chord), on the next beat. Optional: a sink without it plays none. */
  playStinger?: (id: string, gainDb?: number) => void;
}

export interface Music {
  onScene: (scene: Scene) => void;
  /** The save's level key, as a pitch class (0 = C). */
  onKey: (pc: number) => void;
  /** The game's phase (`Phase`), or undefined when there is no game. */
  onPhase: (phase: string | undefined) => void;
  /** The stress amount, 0 to 1 (`stress.ts`), each snapshot. */
  onStress: (amount: number) => void;
  /** The clock is stopped (Pause or Hold). */
  onStopped: (stopped: boolean) => void;
  /** A hard failure (burnt VRM, PSU trip, power cut). */
  onFault: () => void;
  /** The first gesture: music may play from now on. */
  onUnlock: () => void;
}

/** The menu and the studios play in the key of level 1. */
const HOME_KEY = keyPcForLevel(1);

/** The mood of each phase. A phase not listed sounds like a PC that is off. */
const PHASE_MOOD: Readonly<Record<string, Mood>> = {
  'idle-os': 'idle',
  halted: 'idle',
  'waiting-for-key': 'idle',
  'done-remove-key': 'idle',
  running: 'working',
  'running-os': 'working',
  ingesting: 'working',
  flashing: 'working',
  writing: 'working',
  error: 'trouble',
};
/** The overload starts at this stress and ends below the second one: a value that moves round one of them changes nothing. */
const OVERLOAD = { from: 0.3, until: 0.1 } as const;

interface MusicState {
  unlocked: boolean;
  scene: Scene;
  keyPc: number | null;
  phase: string | undefined;
  overload: boolean;
  stopped: boolean;
  sent: Wish | null;
}

function moodOf(st: MusicState): Mood {
  if (st.stopped) {
    return 'paused';
  }
  const mood = PHASE_MOOD[st.phase ?? ''] ?? 'off';
  return mood === 'working' && st.overload ? 'overload' : mood;
}

/** Nothing before the first gesture or behind the boot screen; the game's own mood once its key is known; else the menu's. */
function wishOf(st: MusicState): Wish {
  if (!st.unlocked || st.scene === 'boot') {
    return { mood: null, keyPc: HOME_KEY };
  }
  return st.scene === 'game' && st.keyPc !== null
    ? { mood: moodOf(st), keyPc: st.keyPc }
    : { mood: 'menu', keyPc: HOME_KEY };
}

export function createMusic(sink: MusicSink): Music {
  const st: MusicState = {
    unlocked: false,
    scene: 'boot',
    keyPc: null,
    phase: undefined,
    overload: false,
    stopped: false,
    sent: null,
  };
  const set = (change: Partial<MusicState>): void => {
    Object.assign(st, change);
    const wish = wishOf(st);
    if (wish.mood !== (st.sent?.mood ?? null) || (wish.mood !== null && wish.keyPc !== st.sent?.keyPc)) {
      st.sent = wish;
      sink.setMusic(wish);
    }
  };
  return {
    onScene(scene) {
      set({ scene });
    },
    onKey(keyPc) {
      set({ keyPc });
    },
    onPhase(phase) {
      set({ phase });
    },
    onStress(amount) {
      set({ overload: amount >= (st.overload ? OVERLOAD.until : OVERLOAD.from) });
    },
    onStopped(stopped) {
      set({ stopped });
    },
    onFault() {
      if (st.unlocked && st.scene === 'game' && st.keyPc !== null) {
        sink.alarmMusic();
        sink.playStinger?.(`music_fault_${keyName(st.keyPc)}`);
      }
    },
    onUnlock() {
      set({ unlocked: true });
    },
  };
}
