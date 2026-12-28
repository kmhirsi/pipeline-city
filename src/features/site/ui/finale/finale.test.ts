/* oxlint-disable import/max-dependencies -- the ending joins the game's signals, the save's hooks, the menu and the level */
// When the ending comes, what it does once, and what the story says.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { finale } from '@/app/finale';
import { machinesView } from '@/app/machinesView';
import { behindMenu, saveHooks, snapshot } from '@/app/store';
import { levelUp } from '@/core/ui/state';
import { snap } from '@/core/ui/testdata';
import { machineAccount, roomAccount } from '@/core/ui/testdata.fleet';
import { Game } from '@/worker/game/game';
import { parseSave } from '@/worker/game/save';
import type * as saves from '@/worker/game/save';
import type { SnapSite } from '@/worker/game/typesSite';
import { endFinale, showCard } from './finaleState';
import { readStory, storyNow } from './story';
import { builtWords, factsOf, spent, workOf } from './storyWords';

const siteFull = (at: number | null): SnapSite => {
  const room = roomAccount();
  return { ...room, power: { ...room.power, full: { part: 0.26, needs: 'more', minutes: 5, goalMinutes: 5, at } } };
};
const show = (at: number | null, baseTick = 5000): void => {
  snapshot.value = { ...snap({ baseTick }), site: siteFull(at) };
};
const base = new Game({ seed: 1 }).toSave();
const saveOf = (over: Partial<saves.Save>): saves.Save => ({ ...base, ...over });
/** Stops the game that runs, so that the next snapshot starts one from this save. */
function load(over: Partial<saves.Save>): void {
  snapshot.value = null;
  saveHooks.restore(saveOf(over));
}
/** The accounts of machine 1 since the load. */
const made = (jobs: number, money: number): void => {
  machinesView.value = { ...machinesView.peek(), machines: [machineAccount({ made: { jobs, money } })] };
  show(null);
};

afterEach(() => {
  finale.value = null;
  behindMenu.value = false;
  snapshot.value = null;
  levelUp.value = null;
});

describe('the ending', () => {
  it('comes when the room fills, once, and not again after a save and a load', () => {
    snapshot.value = null;
    show(null);
    expect(finale.value).toBeNull();
    show(5000);
    expect(finale.value).toBe('show');
    const text = JSON.stringify(saveHooks.attach(saveOf({ baseTick: 5000 })));
    showCard();
    expect(finale.value).toBe('card');
    endFinale();
    show(5000, 5001);
    expect(finale.value).toBeNull();
    load(parseSave(JSON.parse(text)));
    show(5000, 5001);
    expect(finale.value).toBeNull();
  });

  it('comes after the load when the page closed before it could', () => {
    load({ baseTick: 5000, story: { from: 0, seconds: 50, ended: false } });
    show(4990);
    expect(finale.value).toBe('show');
  });

  it('is over in a game that was full before there was a story', () => {
    load({ baseTick: 9000, site: { power: { full: 1000 } } });
    show(1000, 9000);
    expect(finale.value).toBeNull();
  });

  it('waits for the menu and for a level that the player has just reached', () => {
    behindMenu.value = true;
    load({ baseTick: 5000, story: { from: 0 } });
    show(5000);
    expect(finale.value).toBeNull();
    behindMenu.value = false;
    levelUp.value = { level: 18, name: '', unlocked: [], at: 0 };
    show(5000, 5001);
    expect(finale.value).toBeNull();
    levelUp.value = null;
    show(5000, 5002);
    expect(finale.value).toBe('show');
  });

  it('shows the card even when no camera brings it', () => {
    vi.useFakeTimers();
    load({ baseTick: 5000, story: { from: 0 } });
    show(5000);
    vi.advanceTimersByTime(20_000);
    expect(finale.value).toBe('card');
    vi.useRealTimers();
  });
});

describe('the story', () => {
  it('counts the money and the jobs of each machine, over a save', () => {
    load({ baseTick: 100, story: { from: 0, earned: 500, jobs: { 1: 7 } } });
    made(0, 0);
    made(3, 90);
    made(4, 120);
    expect(storyNow()).toMatchObject({ earned: 620, jobs: { 1: 11 } });
  });

  it('reads whatever a save holds', () => {
    expect(readStory(saveOf({ story: { seconds: 'x', earned: -5, jobs: [1], begun: null } }))).toStrictEqual({
      from: 0,
      begun: null,
      firstPc: null,
      seconds: 0,
      earned: 0,
      jobs: {},
      ended: false,
    });
    expect(readStory(saveOf({ baseTick: 700 }))).toMatchObject({ from: 700, begun: null, ended: false });
  });

  const machines = [
    machineAccount({ id: 1, name: 'PC 1', incomePerMinute: 1200 }),
    machineAccount({ id: 2, kind: 'server', name: 'Server 1', incomePerMinute: 5800 }),
  ];
  const whole = readStory(saveOf({ story: { from: 0 } }));
  const tells = (story: Partial<typeof whole>): Record<string, unknown> => {
    const facts = factsOf(snap({ completed: 4210 }), machines, { ...whole, ...story });
    return Object.fromEntries(facts.map((f) => [f.id, f]));
  };

  it('tells what the game knows, and leaves out what an old game does not', () => {
    const told = tells({ seconds: 13_000, earned: 912_000, jobs: { 1: 30, 2: 400 } });
    expect(told).toMatchObject({
      time: { value: '3 h 37 min' },
      busiest: { value: 'Server 1', more: '400 jobs' },
      money: { name: 'Earned' },
      clients: { more: '4,210 jobs done' },
    });
    const old = tells({ from: 700 });
    expect(old).not.toHaveProperty('time');
    expect(old).not.toHaveProperty('busiest');
    expect(old).toMatchObject({ money: { name: 'Income', value: '$7,000' } });
  });

  it('counts what the player has built, and the time', () => {
    expect(builtWords(machines, 0.529)).toBe('1 PC and 1 server stand in your room. You got 52 % out of this flat.');
    // (a game from before the count has no number yet)
    expect(builtWords(machines, 0)).toBe('1 PC and 1 server stand in your room.');
    expect(spent(20)).toBe('1 min');
    expect(workOf([])).toStrictEqual([]);
  });
});
