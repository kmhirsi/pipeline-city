// The Traffic window in words (ShareRows.tsx, TrafficWays.tsx and TrafficFoot.tsx draw it): the machines that take a type of client while the router shares them all, why the others do not,
// and the suggested split. Pure.

import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import type { ClientType } from '../sim/ports';
import type { Split } from '../sim/split';
import { comesUp } from './balancerModel';
import type * as table from './portTableModel';

/** Whether the player splits the types by hand; else the router shares them, or will as soon as a second machine is on the network. */
export const byHand = (s: Snapshot): boolean => s.sharing?.mode === 'hand';

/** Who hands the clients out: the router in turn, the load balancer, or the player by type. */
export type Way = 'router' | 'balancer' | 'hand';

export function wayOf(s: Snapshot): Way {
  const b = s.rackNet?.balancer ?? null;
  if (byHand(s)) {
    return 'hand';
  }
  return b === null || b.machine === null || b.off ? 'router' : 'balancer';
}

/** How the clients find their machine, in the way that is set. */
export function footLine(s: Snapshot): string {
  const way = wayOf(s);
  if (s.sharing?.mode === 'wait') {
    return 'The router starts to share as soon as a second machine is on the network.';
  }
  if (way === 'balancer') {
    return 'While the machine of the load balancer is off, the router shares the clients in turn.';
  }
  if (way === 'router') {
    return 'The router sends each client to the next machine that can do the job and has a free place.';
  }
  return (s.rackNet?.balancer?.machine ?? null) === null
    ? 'One machine for each type. It gets these clients also when it is busy or off.'
    : 'Mark two machines or more and they share the type. The load balancer leaves out a machine that does not answer.';
}

/** "Web", "Web and Data", "Web, Data and Secure". */
const listWords = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1) ?? ''}`;

const restOf = (names: readonly string[], rows: readonly table.PortRow[]): string =>
  names.length > rows.length / 2 ? 'the rest' : listWords(names);

/** One machine, or several that are alike, in the row of a type. `part`: it can do some of the jobs. `off`: it is not on the network. */
export interface Chip {
  tone: 'on' | 'part' | 'no' | 'off';
  name: string;
  /** Why it gets no clients, or not all kinds of them. */
  why: string;
}

/** More machines than this do not fit in a row one by one. */
const ONE_BY_ONE = 6;

function chipOf(cell: table.PortCell, m: MachineSummary | undefined): Chip {
  const { name, on, lacks } = cell;
  if (m !== undefined && m.offline !== null) {
    return { tone: 'off', name, why: comesUp(m) ? 'starts' : 'not connected' };
  }
  if (m?.drain !== undefined) {
    return { tone: 'off', name, why: 'takes no clients' };
  }
  const [why = ''] = lacks;
  if (!on) {
    return { tone: 'no', name, why: why === '' ? 'cannot do it' : why };
  }
  return why === '' ? { tone: 'on', name, why: '' } : { tone: 'part', name, why: `some jobs, ${why}` };
}

/** The machines of a row. Many machines go together: the ones that take the type in one chip, the others by their reason. */
export function chipsOf(row: table.PortRow, machines: readonly MachineSummary[]): Chip[] {
  const chips = row.cells.map((c) =>
    chipOf(
      c,
      machines.find((m) => m.id === c.machine),
    ),
  );
  if (chips.length <= ONE_BY_ONE) {
    return chips;
  }
  const groups = Map.groupBy(chips, ({ tone, why }) => `${tone} ${why}`);
  return [...groups.values()].flatMap((all) => {
    const [first] = all;
    return first === undefined || all.length === 1 ? all : [{ ...first, name: `${all.length} machines` }];
  });
}

const PART: Partial<Record<string, PickerKind>> = {
  tpm: 'tpm',
  gpu: 'gpu',
  ecc: 'ram',
  ram: 'ram',
  storage: 'storage',
  cores: 'cpu',
  os: 'os',
};

/** The first machine on the network that gets no clients of some type, in a sentence, and the part of the shop that it lacks; null when all of them do all the work. */
export function lackLine(
  rows: readonly table.PortRow[],
  machines: readonly MachineSummary[],
): { text: string; name: string; machine: number; kind: PickerKind } | null {
  for (const m of machines.filter((x) => x.offline === null)) {
    const none = rows.filter((r) => r.cells.some((c) => c.machine === m.id && !c.on && c.lacks.length > 0)),
      need = none.flatMap((r) => m.lacks[r.client] ?? []).find((n) => PART[n.kind] !== undefined),
      kind = PART[need?.kind ?? ''];
    if (kind !== undefined) {
      const types = none.map((r) => `no ${r.name}`);
      return {
        text: `${m.name} gets ${listWords(types)} clients: it lacks the parts.`,
        name: m.name,
        machine: m.id,
        kind,
      };
    }
  }
  return null;
}

const same = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((id) => b.includes(id));

export interface Advice {
  text: string;
  /** The table is split like this now: there is nothing to press. */
  done: boolean;
}

/** What the suggested split does, in a sentence or two. */
export function splitAdvice(split: Split, rows: readonly table.PortRow[], machines: readonly MachineSummary[]): Advice {
  const done = rows.every((r) =>
    same(
      split[r.client],
      r.cells.filter((c) => c.on).map((c) => c.machine),
    ),
  );
  if (rows.some((r) => split[r.client].length > 1)) {
    return { text: 'All machines that can do a type share it.', done };
  }
  if (machines.length > ONE_BY_ONE) {
    const n = new Set(Object.values(split).flat()).size;
    return {
      text: `Each type goes to a machine that can do it. ${n} of ${machines.length} machines get clients: Share everything uses them all.`,
      done,
    };
  }
  const has = (m: MachineSummary): string[] => rows.filter((r) => split[r.client].includes(m.id)).map((r) => r.name),
    [first, ...others] = machines,
    takes = others.filter((m) => has(m).length > 0).map((m) => `${m.name} takes ${listWords(has(m))}.`),
    rest = first === undefined || has(first).length === 0 ? [] : [`${first.name} keeps ${restOf(has(first), rows)}.`];
  return { text: [...takes, ...rest].join(' '), done };
}

/** The machine is in the suggested split for this type. */
export const isSuggested = (split: Split | undefined, client: ClientType, machine: number): boolean =>
  split?.[client].includes(machine) === true;
