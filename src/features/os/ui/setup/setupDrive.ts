// A new drive on the "Set up" sheet: what it is for (../../OS.md "The Set up sheet"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { placeName } from '@/features/board/sim/serverWear';
import { shortName } from '@/features/economy/ui/shop/pickerText';
import type { SetUpOrder } from '@/features/os/sim/setupOrder';
import type { Snapshot } from '@/worker/game/types';
import * as facts from './setupFacts';
import type { Change, Choice, Setup } from './setupTypes';

/** The drive, and the place that it has or gets. */
export interface NewDrive {
  slot: string;
  spec: string;
  name: string;
  /** Null: it is in the machine already. */
  invId: string | null;
}

type About = Pick<Choice, 'id' | 'name' | 'text' | 'order'> & Partial<Choice>;

interface Ctx {
  s: Snapshot;
  d: NewDrive;
  bytes: number;
  tier: number;
}

const change = (c: Ctx, room: number, line: number): Change[] => {
  const { now } = facts.lineOf(c.s),
    was = facts.contractRoom(c.s);
  return [
    { name: 'Contract room', from: was, to: was + room, unit: 'K' },
    { name: 'Waiting jobs', from: now, to: now + line, unit: '' },
  ];
};

function choice(c: Ctx, about: About): Choice {
  const os = facts.osNow(c.s);
  return {
    why: null,
    after: [],
    keeps: [],
    steps: os && os.fsTier >= 2 ? [`Format it for ${os.name}`] : [],
    returnsJobs: false,
    ...about,
  };
}

/** Words for the contract offers that find no room now. */
function offersWait({ contracts }: Snapshot): string {
  const n = contracts?.offers.filter((o) => !o.canAccept).length ?? 0;
  return n === 0 ? '' : ` ${n} storage contract${n === 1 ? ' waits' : 's wait'} for room.`;
}

function forData(c: Ctx): Choice {
  const { slot } = c.d;
  return choice(c, {
    id: 'data',
    name: 'Contract data',
    text: `Only files of clients go on it.${offersWait(c.s)}`,
    order: { drives: [{ slotId: slot, use: 'data' }] },
    after: change(c, c.bytes, 0),
  });
}

function forBoth(c: Ctx): Choice {
  const { now, most } = facts.lineOf(c.s),
    line = Math.min(Math.max(0, most - now), Math.floor(c.bytes / facts.JOB_BYTES));
  return choice(c, {
    id: 'shared',
    name: 'Shared',
    text: 'Files of clients and waiting jobs go on it, as they come.',
    order: { drives: [{ slotId: c.d.slot, use: 'shared' }] },
    after: change(c, c.bytes - line * facts.JOB_BYTES, line),
  });
}

const isMirror = (specId: string): boolean => {
  const spec = getSpec(specId);
  return spec?.kind === 'storage' && spec.mirror === true;
};

/** The OS moves to the new drive; the old one keeps its files. */
function forOs(c: Ctx): Choice[] {
  const os = facts.osNow(c.s),
    old = c.s.storage.find((d) => d.hasOs);
  if (!os || !old || old.slot === c.d.slot) {
    return [];
  }
  const why = facts.homeWhy(os, {
      slot: c.d.slot,
      name: c.d.name,
      tier: c.tier,
      bytes: c.bytes,
      files: 0,
      bad: isMirror(c.d.spec) ? 'It holds files only.' : null,
    }),
    isFast = c.tier > (getSpec(old.spec)?.tier ?? 0),
    n = facts.clientFiles(old),
    rest = os.fsTier >= 2 ? `The ${shortName(old.name)} is free for files then.` : '';
  return [
    choice(c, {
      id: 'os',
      name: 'Move the OS here',
      text: `${isFast ? 'The machine starts and loads jobs faster.' : 'No faster than now.'} ${rest}`.trim(),
      why,
      order: { os: { invId: null, slotId: c.d.slot } },
      steps: [`Move ${os.name}`],
      keeps: n === 0 ? [] : [`${n} client file${n === 1 ? ' stays' : 's stay'} on the ${shortName(old.name)}`],
      returnsJobs: true,
    }),
  ];
}

const EMPTY: SetUpOrder = {};

/** The first OS has no use for a second drive. */
function idle(c: Ctx, os: string): Choice {
  return choice(c, {
    id: 'later',
    name: 'Leave it empty for now',
    text: `${os} uses one drive only. Paged OS 2.0 or better uses this one too.`,
    order: EMPTY,
  });
}

/** A second drive of the same model makes a mirror with one that is on its own: the one with the OS first. */
function forMirror(c: Ctx): Choice[] {
  const { s, d } = c,
    [twin] = s.storage
      .filter((x) => x.spec === d.spec && x.slot !== d.slot && x.bay?.role === 'loose' && x.bay.state === 'ok')
      .toSorted((a, b) => Number(b.hasOs) - Number(a.hasOs) || facts.clientFiles(b) - facts.clientFiles(a));
  if (!twin || isMirror(d.spec)) {
    return [];
  }
  return [
    choice(c, {
      id: 'mirror',
      name: `Mirror of ${placeName(twin.slot)}`,
      text: `It holds the same as that drive${twin.hasOs ? ', the OS too' : ''}: one of them can die and nothing is lost.`,
      order: { set: { kind: 'mirror', bays: [twin.slot, d.slot] } },
      after: change(c, 0, 0),
      steps: ['Copy the data'],
    }),
  ];
}

function forSpare(c: Ctx): Choice[] {
  return (c.s.driveSets ?? []).length === 0
    ? []
    : [
        choice(c, {
          id: 'spare',
          name: 'Hot spare',
          text: 'It waits, and takes the place of a drive that dies in a set.',
          order: { drives: [{ slotId: c.d.slot, use: 'spare' }] },
          after: change(c, 0, 0),
          steps: [],
        }),
      ];
}

function choicesOf(c: Ctx): Choice[] {
  const os = facts.osNow(c.s);
  if (!os) {
    return [];
  }
  if (os.fsTier < 2) {
    return [...forOs(c), idle(c, os.name)];
  }
  return facts.isServer(c.s)
    ? [...forMirror(c), forData(c), ...forSpare(c), ...forOs(c)]
    : [forData(c), forBoth(c), ...forOs(c)];
}

/** The good choice: the mirror of the drive with the OS, more room for waiting jobs while the line is short, else the files of contracts. */
function best(c: Ctx, list: readonly Choice[]): string | null {
  const open = list.filter((x) => x.why === null),
    has = (id: string): boolean => open.some((x) => x.id === id),
    { now, most } = facts.lineOf(c.s),
    osDrive = c.s.storage.find((x) => x.hasOs),
    isFast = c.tier > (getSpec(osDrive?.spec ?? '')?.tier ?? 0),
    wants = [
      ...(has('mirror') ? ['mirror'] : []),
      ...((facts.osNow(c.s)?.fsTier ?? 0) < 2 && isFast ? ['os'] : []),
      ...(now < most || (c.s.contracts?.offers.length ?? 0) + (c.s.contracts?.active.length ?? 0) === 0
        ? ['shared']
        : []),
      'data',
      'later',
    ];
  return wants.find((id) => has(id)) ?? open[0]?.id ?? null;
}

export function driveSetup(s: Snapshot, d: NewDrive): Setup | null {
  const spec = getSpec(d.spec);
  if (spec?.kind !== 'storage') {
    return null;
  }
  const c = { s, d, bytes: spec.capacityBytes, tier: spec.tier },
    choices = choicesOf(c);
  return choices.length === 0
    ? null
    : {
        title: d.name,
        gain: null,
        question: 'What is it for?',
        choices: choices.map((x) => ({
          ...x,
          steps: [...(d.invId === null ? [] : [`Fit it in ${placeName(d.slot)}`]), ...x.steps],
        })),
        suggested: best(c, choices),
        needs: [],
        parts: d.invId === null ? [] : [{ invId: d.invId, slotId: d.slot }],
        buy: [],
        price: 0,
        live: s.powered && facts.isServer(s),
      };
}
