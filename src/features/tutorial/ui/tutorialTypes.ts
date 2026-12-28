// The tutorial's types and its starting state (see tutorial.ts).

import type { Dragging } from '@/app/interaction';
import type { Snapshot } from '@/worker/game/game';
import type { Progress } from '@/worker/game/save';

interface ReplayBase {
  completed: number;
  owned: number;
}
export interface TutorialState {
  welcomed: boolean;
  skipped: boolean;
  finished: boolean;
  /** Set when replaying: flags are sticky, so steps are judged from live state and deltas against this baseline. */
  replay: ReplayBase | null;
  /** The OS lesson is part of this viewer's tutorial (set when a new-style tutorial finishes, replays, or the offer is taken). */
  osLesson: boolean;
  /** The "Next lesson: the OS" offer was answered (taken or dismissed). */
  offered: boolean;
  /** Explain-only steps the player has read and answered with Got it. */
  acks: string[];
}

export const INITIAL_TUTORIAL: TutorialState = {
  welcomed: false,
  skipped: false,
  finished: false,
  replay: null,
  osLesson: false,
  offered: false,
  acks: [],
};

export type StepId =
  | 'welcome'
  | 'cpu'
  | 'cooler'
  | 'fan'
  | 'ram'
  | 'psu'
  | 'cables'
  | 'caseFans'
  | 'plugKey'
  | 'watch'
  | 'money'
  | 'reputation'
  | 'level'
  | 'cycle'
  | 'spend'
  | 'fit'
  | 'reachLevel3'
  | 'buyDrive'
  | 'drive'
  | 'buyRam'
  | 'fitRam'
  | 'buyOs'
  | 'os'
  | 'bootOs'
  | 'osIngest'
  | 'osPaid'
  | 'reachLevel4'
  | 'buyIsp'
  | 'buyRouter'
  | 'placeRouter'
  | 'buyCase'
  | 'fitCase'
  | 'buyBoard'
  | 'fitBoard'
  | 'plugLan'
  | 'linkUp'
  | 'firstNetJob'
  | 'done';

/** The cards of the guide of the first PC that is added (secondPc.ts). */
export type PcStepId = 'pc2place' | 'pc2away' | 'pc2build' | 'pc2connect' | 'pc2clients';

/** The cards of the server rack's guide (rackGuide.ts). */
export type RackStepId =
  | 'rackBuy'
  | 'rackPlace'
  | 'rackGo'
  | 'rackOpen'
  | 'rackFans'
  | 'rackRear'
  | 'rackDrive'
  | 'rackLan'
  | 'rackOn'
  | 'rackWait'
  | 'rackClients'
  | 'rackTrip'
  | 'rackWarm'
  | 'rackSwap'
  | 'rackSwitch'
  | 'rackShare'
  | 'rackCircuits'
  | 'rackAir'
  | 'rackFill';

export type Chapter = 'Build' | 'First jobs' | 'The OS' | 'The network';

export interface StepDef<Id extends string = StepId> {
  id: Id;
  chapter: Chapter | null;
  title: string;
  /** What the step is about, in plain words. Typed out by the dialogue box in pages; a step with no `todo` says in it what to do. */
  text: string;
  /** What to do now, in one short line. It stays in view under the text, whatever page the player reads. */
  todo?: string;
  /** An explain-only step: it ends when the player presses Got it (`TutorialState.acks`), or when the player is already past it. */
  ack?: boolean;
  /** Progress flag that completes the step, if it has one. */
  flag: keyof Progress | null;
  /** Live completion test for steps without a flag (see `isDone`). */
  done?: (s: Snapshot, p: Progress) => boolean;
  /** World ids to pulse (renderer highlight). `drag` is what the player is dragging right now (a key: light the port instead). */
  targets: (s: Snapshot, drag?: Dragging | null) => string[];
  /** A waiting step shows a meter (the level bar's progress) instead of leaving the player wondering how long it takes. */
  meter?: (s: Snapshot) => { pct: number; label: string };
  /** A live line under the text: what to aim for next (the last card). */
  goal?: (s: Snapshot) => string;
}

/** A step of the lessons or a card of a guide (one more PC, the server rack): what the card at the side can show. */
export type CardStep = StepDef<StepId | PcStepId | RackStepId>;
