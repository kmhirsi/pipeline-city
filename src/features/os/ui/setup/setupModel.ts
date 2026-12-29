// The model of the "Set up" sheet: one question about a new drive or OS with a good answer filled in, and what the restart does (../../OS.md "The Set up sheet"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { getOsSpec } from '@/features/os/sim/specs';
import type { SetUpAsk } from '@/features/os/sim/setupOrder';
import type { Snapshot } from '@/worker/game/types';
import { driveSetup } from './setupDrive';
import type * as drives from './setupDrive';
import { workOf } from './setupFacts';
import { osSetup } from './setupOs';
import type * as types from './setupTypes';

/** How long a machine is off for its change (`partsSwap.ts`). */
const OFF_TICKS = 3;

/** The kinds of part that the sheet is for. */
export const needsSetup = (kind: string): boolean => kind === 'storage' || kind === 'os';

type Item = Snapshot['inventory'][number];

/** The place of a drive of Parts: the one it waits for, the first free one, or one that it can take over. */
function placeOf(s: Snapshot, item: Item, wish: string | undefined): string | undefined {
  const waits = s.pendingSwaps.find((p) => p.invId === item.id),
    taken = new Set(s.pendingSwaps.map((p) => p.target));
  return waits?.target ?? [wish, ...item.freeSlots, ...item.swapSlots].find((x) => x !== undefined && !taken.has(x));
}

function driveOf(s: Snapshot, thing: types.SetupThing): drives.NewDrive | null {
  if (!('invId' in thing)) {
    const d = s.storage.find((x) => x.slot === thing.slotId);
    return d ? { slot: d.slot, spec: d.spec, name: d.name, invId: null } : null;
  }
  const item = s.inventory.find((i) => i.id === thing.invId),
    slot = item?.kind === 'storage' ? placeOf(s, item, thing.slotId) : undefined;
  return item && slot !== undefined
    ? { slot, spec: item.spec, name: getSpec(item.spec)?.name ?? item.name, invId: item.id }
    : null;
}

/** What there is to choose about this thing, on the machine in view. Null: it cannot go in here, or there is nothing to choose. */
export function setupOf(s: Snapshot, thing: types.SetupThing): types.Setup | null {
  const item = 'invId' in thing ? s.inventory.find((i) => i.id === thing.invId) : undefined,
    os = item && getOsSpec(item.spec);
  if (item && os) {
    return os.later === true ? null : osSetup(s, { id: item.id, wish: thing.slotId }, os);
  }
  const drive = driveOf(s, thing);
  return drive && driveSetup(s, drive);
}

/** The thing that waits to be set up on the machine in view, for "Change"; null: nothing does. */
export function waitingThing({
  setUp,
  pendingSwaps,
}: Pick<Snapshot, 'setUp' | 'pendingSwaps'>): types.SetupThing | null {
  const invId = setUp?.os?.invId ?? null,
    slotId = setUp?.os?.slotId ?? setUp?.drives?.[0]?.slotId ?? setUp?.set?.bays.at(-1);
  if (invId !== null) {
    return { invId };
  }
  const part = pendingSwaps.find((p) => p.target === slotId);
  if (part) {
    return { invId: part.invId };
  }
  return slotId === undefined ? null : { slotId };
}

/** A real question: more than one answer, a part to add, an OS to replace, or a thing that stands in the way. */
export const isQuestion = (x: types.Setup): boolean =>
  x.choices.length !== 1 ||
  x.suggested === null ||
  x.parts.length + x.buy.length > 1 ||
  x.needs.some((n) => !n.ok) ||
  (x.needs.length > 0 && x.parts.length + x.buy.length > 0) ||
  x.choices.some((c) => c.keeps.length > 0);

/** Can the player press the button? */
export const canDo = (s: Pick<Snapshot, 'money' | 'sandbox'>, x: types.Setup, c: types.Choice | undefined): boolean =>
  c?.why === null && x.needs.every((n) => n.ok) && (s.sandbox || x.price <= s.money);

/** The message for the sim, but for its type and its machine. */
export const askFor = (x: types.Setup, c: types.Choice, now: boolean): SetUpAsk => ({
  order: c.order,
  ...(x.parts.length > 0 && { parts: x.parts }),
  ...(x.buy.length > 0 && { buy: x.buy }),
  ...(now && { now: true }),
});

export interface Plan {
  head: string;
  /** Ticks, or null: the machine does not go off, or stays off. */
  ticks: number | null;
  steps: string[];
  /** The jobs at work and in line. */
  work: { head: string; text: string } | null;
  /** The words of the main button, and of the one beside it (null: there is only one). */
  press: string;
  hurry: string | null;
  /** What the second button costs. */
  cost: string | null;
}

const counted = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

function workLine(work: types.Work, returns: boolean): Plan['work'] {
  const { running, waiting } = work,
    [first] = running,
    line = waiting === 0 ? '' : ` ${counted(waiting, 'waiting job')} ${stayWord(waiting, returns)}.`;
  if (first === undefined) {
    return waiting === 0 ? null : { head: 'No job runs now.', text: line.trim() };
  }
  return running.length === 1
    ? { head: `Running: ${first}.`, text: `It ends first.${line}` }
    : { head: `${running.length} jobs run now.`, text: `They end first.${line}` };
}

function stayWord(n: number, returns: boolean): string {
  if (returns) {
    return n === 1 ? 'goes back to the line' : 'go back to the line';
  }
  return n === 1 ? 'stays on the drive' : 'stay on the drive';
}

/** What the button does, step by step. `s` says how the machine is now. */
export function planOf(s: Snapshot, x: types.Setup, c: types.Choice): Plan {
  if (x.live || !s.powered) {
    return {
      head: x.live ? 'No restart: the server runs on' : 'The machine is off, and stays off',
      ticks: null,
      steps: c.steps,
      work: null,
      press: 'Set it up',
      hurry: null,
      cost: null,
    };
  }
  const work = workOf(s),
    n = work.running.length,
    others = s.pendingSwaps.filter((p) => !x.parts.some((q) => q.invId === p.invId)).length;
  return {
    head:
      others === 0
        ? 'One restart does all of it'
        : `One restart, with ${counted(others, 'other part')} that wait${others === 1 ? 's' : ''}`,
    ticks: OFF_TICKS + s.postTicks,
    steps: ['Switch off', ...c.steps, 'Start'],
    work: workLine(work, c.returnsJobs),
    press: n === 0 ? 'Restart and set up' : `Do it when the job${n === 1 ? ' ends' : 's end'}`,
    hurry: n === 0 ? null : 'Restart now',
    cost: n === 0 ? null : `Restart now does ${n === 1 ? (work.running[0] ?? 'the job') : `${n} jobs`} again.`,
  };
}
