// The guide for the first PC that the player adds: one card at the side, from the day it is bought until clients go to it. It never holds the clock (ADR 0004): it
// waits for the player's actions. Put it in the room: a PC that comes built needs no more. One that the player builds has two more cards: build it, connect it; another to send it clients where the player splits them by hand; while another machine is in view, one that leads there. Pure.

import { byHand } from '@/features/network/ui/trafficModel';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { PC_TASKS } from './secondPcTasks';
import type { PcStepId, StepDef, TutorialState } from './tutorialTypes';

/** The answer in `TutorialState.acks` that ends the guide: the new PC has clients, or the player pressed Skip. */
export const PC2_ACK = 'pc2';
const FIRST = 1;

export interface PcGuide {
  step: StepDef<PcStepId>;
  /** The small line over the title. */
  label: string;
  problem: string;
  /** What the card's button does, or null when the player acts on the machine itself. */
  act: 'place' | 'show' | 'ports' | null;
}

interface Card {
  title: string;
  text: string;
  n: number;
  act: PcGuide['act'];
}

const CARDS: Record<PcStepId, Card> = {
  pc2place: {
    title: 'Put it in the room',
    text: 'Your new PC waits in Parts, and does nothing there. Choose a place for it: the free ones light up.',
    n: 0,
    act: 'place',
  },
  pc2away: {
    title: 'Your new PC',
    text: 'It has no clients yet. Go to it to build it and connect it.',
    n: 0,
    act: 'show',
  },
  pc2build: {
    title: 'Build it',
    text: 'You know how this goes. Its parts wait on the shelf: open Parts and drag each part to its place.',
    n: 1,
    act: null,
  },
  pc2connect: {
    title: 'Connect it',
    text: 'It needs its own drive, OS and network cable. The router and the internet plan serve all PCs.',
    n: 2,
    act: null,
  },
  pc2clients: {
    title: 'Send it clients',
    text: 'You split the clients by hand, and the new PC gets none yet. In Traffic, choose Share everything, or press Use it for the suggested split.',
    n: 3,
    act: 'ports',
  },
};

const stepOf = (id: PcStepId, targets: string[], goal: string | null): StepDef<PcStepId> => ({
  id,
  chapter: null,
  title: CARDS[id].title,
  text: CARDS[id].text,
  flag: null,
  targets: () => targets,
  ...(goal === null ? {} : { goal: () => goal }),
});

/** The last step, the clients, is there only for a player who splits them by hand: else the router shares them as soon as the PC is on the network. */
const stepsOf = (s: Snapshot): number => (byHand(s) ? 3 : 2);

const guide = (s: Snapshot, pc: MachineSummary, step: StepDef<PcStepId>): PcGuide => {
  const { n, act } = CARDS[step.id];
  return { step, label: n === 0 ? pc.name : `${pc.name}, step ${n} of ${stepsOf(s)}`, problem: '', act };
};

/** What to do on the new PC while it is in view. */
function atThePc(s: Snapshot, pc: MachineSummary): PcGuide {
  if (pc.offline === null) {
    return guide(s, pc, stepOf('pc2clients', [], null));
  }
  const task = PC_TASKS.find((t) => !t.done(s));
  if (task === undefined) {
    return { ...guide(s, pc, stepOf('pc2connect', [], null)), problem: `Waiting for the link: ${pc.offline}` };
  }
  const off =
    task.off === true && s.powered ? `${pc.name} is on. Press Power to switch it off, then fit the parts.` : '';
  return { ...guide(s, pc, stepOf(task.card, task.targets(s), task.goal(s))), problem: off };
}

const added = (machines: readonly MachineSummary[]): MachineSummary[] =>
  machines.filter((m) => m.kind === 'pc' && m.id !== FIRST);

/** The PC that the guide is about: the one in view, else the first that was added. (A server is a machine too, and it can come first: its id says nothing.) */
export const newPcOf = (machines: readonly MachineSummary[], inView: number): MachineSummary | undefined => {
  const list = added(machines);
  return list.find((m) => m.id === inView) ?? list[0];
};

/** Clients go to a PC that was added and can reach it: the guide has done its work. */
export const pcServes = (machines: readonly MachineSummary[]): boolean =>
  added(machines).some((pc) => pc.offline === null && pc.clients.length > 0);

/** The card to show now, or null: one PC only, or the guide is over. */
export function pcGuide(
  s: Snapshot,
  { inView, machines }: { inView: number; machines: readonly MachineSummary[] },
  st: TutorialState,
): PcGuide | null {
  const pc = newPcOf(machines, inView);
  if (pc === undefined || s.sandbox || st.acks.includes(PC2_ACK) || pcServes(machines)) {
    return null;
  }
  if (pc.place === null) {
    return guide(s, pc, stepOf('pc2place', [], null));
  }
  // (it is on, and the router shares: the clients come by themselves)
  if (pc.powered && !byHand(s)) {
    return inView === pc.id && PC_TASKS.some((t) => !t.done(s)) ? atThePc(s, pc) : null;
  }
  return inView === pc.id ? atThePc(s, pc) : guide(s, pc, stepOf('pc2away', [], null));
}

/** For the test that keeps the pages short. */
export const GUIDE_TEXTS: readonly string[] = Object.values(CARDS).map((c) => c.text);
