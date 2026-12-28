// Which machine of the fleet wants the player next: the one with the worst trouble, and with no trouble the slowest one (docs/UI.md "Several machines").
import { computed } from '@preact/signals';
import { focusMachine, machinesView } from '../../app/machinesView';
import type { MachineSummary, MachineWarning } from '../../worker/game/typesFleet';
import { loudWarnings } from './logicMachine';

/** The worst first: a machine that does nothing, then one that nobody reaches, then one that will stop. */
const WORST: readonly MachineWarning['kind'][] = ['fault', 'post', 'power', 'burnt', 'link', 'raid', 'drive', 'wear'];

export interface FleetTarget {
  id: number;
  name: string;
  /** `trouble`: something is wrong there. `slow`: all is well, and this machine does the least. */
  kind: 'trouble' | 'slow';
  /** What is wrong, or how slow it is. */
  why: string;
  /** How many machines have a trouble. */
  count: number;
}

interface Trouble {
  m: MachineSummary;
  rank: number;
  why: string;
}

function troubleOf(m: MachineSummary, othersRun: boolean): Trouble | null {
  const [first] = loudWarnings(m).toSorted((a, b) => WORST.indexOf(a.kind) - WORST.indexOf(b.kind));
  if (first) {
    return { m, rank: WORST.indexOf(first.kind), why: first.text };
  }
  // (with the whole fleet off, the player has turned it off; a PC in Parts is not in the room)
  return !m.powered && m.starts !== true && m.place !== null && othersRun && m.clients.length > 0
    ? { m, rank: WORST.length, why: 'off' }
    : null;
}

function inTrouble(machines: readonly MachineSummary[]): Trouble[] {
  const run = machines.some((m) => m.powered);
  return machines.flatMap((m) => troubleOf(m, run) ?? []).toSorted((a, b) => a.rank - b.rank);
}

/** Of the machines that get clients, the one that does the least. One alone is not slow: there is nothing to hold it against. */
function slowest(machines: readonly MachineSummary[]): MachineSummary | null {
  const [least, ...more] = machines
    .filter((m) => m.powered && m.clients.length > 0)
    .toSorted((a, b) => a.programsPerMinute - b.programsPerMinute);
  return more.length > 0 ? (least ?? null) : null;
}

/** Where "go to it" leads now: from one machine in trouble to the next one, and round again. */
export function targetOf(machines: readonly MachineSummary[], inView: number): FleetTarget | null {
  const bad = inTrouble(machines),
    next = bad[(bad.findIndex(({ m }) => m.id === inView) + 1) % bad.length];
  if (next) {
    return { id: next.m.id, name: next.m.name, kind: 'trouble', why: next.why, count: bad.length };
  }
  const slow = slowest(machines);
  return (
    slow && { id: slow.id, name: slow.name, kind: 'slow', why: `${slow.programsPerMinute} programs/min`, count: 0 }
  );
}

export const fleetTarget = computed(() => targetOf(machinesView.value.machines, machinesView.value.inView));

export function goToTarget(): void {
  const t = fleetTarget.peek();
  if (t && t.id !== machinesView.peek().inView) {
    focusMachine(t.id);
  }
}
