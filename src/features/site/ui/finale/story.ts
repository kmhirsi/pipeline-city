// The player's own story, for the card at the end: the day it began, the time at the game, and what each machine has done. The page counts it from the accounts of the
// machines (`MachineSummary.made`), and it goes with the tutorial's state in each save (`saveHooks`): the sim's save stays as it is.

import { effect } from '@preact/signals';
import { machinesView } from '@/app/machinesView';
import { behindMenu, saveHooks, snapshot } from '@/app/store';
// oxlint-disable-next-line import/no-unassigned-import -- the tutorial's state sets its hooks first: the story adds to them
import '@/core/ui/state';
import type { Save } from '@/worker/game/save';

export interface Story {
  /** The story counts from this tick: 0, all of the game; else the game is older than its story, and the card says no totals. */
  from: number;
  /** The day it began, and the day the first PC was switched on (ms since 1970); null: before the story. */
  begun: number | null;
  firstPc: number | null;
  /** The time at the game (s), without the menu and long pauses. */
  seconds: number;
  /** The money that the jobs brought, and the jobs of each machine by its id. */
  earned: number;
  jobs: Record<string, number>;
  /** The ending was on the screen: it does not come again. */
  ended: boolean;
}

/** A pause of up to this long (s) is time at the game: the player builds, or thinks. */
const PAUSE_S = 60;

const newStory = (now: number): Story => ({
  from: 0,
  begun: now,
  firstPc: null,
  seconds: 0,
  earned: 0,
  jobs: {},
  ended: false,
});

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const amount = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
const day = (x: unknown): number | null => amount(x) || null;

/** The story in a save; a save without one is of a game that is older than its story. An ending that such a game had is over. */
export function readStory({ story, baseTick, site }: Pick<Save, 'story' | 'baseTick' | 'site'>): Story {
  if (!isObj(story)) {
    return { ...newStory(0), from: Math.max(1, baseTick), begun: null, ended: site?.power?.full !== undefined };
  }
  const jobs = isObj(story['jobs'])
    ? Object.entries(story['jobs']).map(([id, n]): [string, number] => [id, amount(n)])
    : [];
  return {
    from: amount(story['from']),
    begun: day(story['begun']),
    firstPc: day(story['firstPc']),
    seconds: amount(story['seconds']),
    earned: amount(story['earned']),
    jobs: Object.fromEntries(jobs),
    ended: story['ended'] === true,
  };
}

/** The story of the game that runs. It changes ten times a second, so it is no signal: the card reads it once. */
let now = newStory(0);
/** The story of the save that starts next, with its tick: a new game starts at 0 and leaves it. */
let next: { story: Story; tick: number } | null = null;
/** The machines' accounts at the last snapshot (they start at zero with each load), and when that was. Null: no game runs. */
let last: { made: Map<number, { jobs: number; money: number }>; at: number } | null = null;

export const storyNow = (): Readonly<Story> => now;

/** The ending is on the screen: it is part of the story from now on. */
export function markEnded(): void {
  now.ended = true;
}

/** What the machines did since the last snapshot goes into the story. */
function count(story: Story, was: NonNullable<typeof last>): void {
  for (const { id, made } of machinesView.peek().machines) {
    if (made) {
      const { jobs, money } = was.made.get(id) ?? { jobs: 0, money: 0 };
      if (made.jobs > jobs) {
        story.jobs[id] = (story.jobs[id] ?? 0) + made.jobs - jobs;
      }
      story.earned += Math.max(0, made.money - money);
      was.made.set(id, { ...made });
    }
  }
}

effect(() => {
  const s = snapshot.value,
    at = Date.now();
  if (!s) {
    last = null;
    return;
  }
  if (!last) {
    now = next && s.baseTick >= next.tick ? next.story : newStory(at);
    next = null;
    last = { made: new Map(), at };
  }
  count(now, last);
  if (!behindMenu.peek()) {
    now.seconds += Math.min(PAUSE_S, Math.max(0, at - last.at) / 1000);
  }
  last.at = at;
  if (now.from === 0 && now.firstPc === null && s.progress.poweredOn) {
    now.firstPc = at;
  }
});

const { attach, restore } = saveHooks;
saveHooks.attach = (save) => ({ ...attach(save), story: { ...now, jobs: { ...now.jobs } } });
saveHooks.restore = (save) => {
  restore(save);
  next = { story: readStory(save), tick: save.baseTick };
};
