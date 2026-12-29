// The state of the Contracts page: its rows, what the player chooses a drive for, and the orders that he put away. The way to the page for every other screen.
import { computed, signal } from '@preact/signals';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { logOpen, logTab } from '@/core/ui/panels/logState';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { dataRow } from './dataRow';
import { countOf } from './facts';
import { orderRow } from './orderRow';
import type { Row } from './rowTypes';

/** A drive is chosen for this offer, or for the data of this contract; null: the page shows its lists. */
export const choosing = signal<{ offer: number } | { move: number } | null>(null);
/** The client orders that the player has put away: they stay on offer in the game until their time is over. */
export const ignored = signal<readonly string[]>([]);

/** Red, then amber; the rest stay in their order, so that no row jumps when a read begins. */
const RANK: Record<Row['state']['tone'], number> = { bad: 0, warn: 1, ok: 2, plain: 2 };

/** The player must do something about it, or soon. */
const needsYou = (r: Row): boolean => r.state.tone === 'bad' || r.state.tone === 'warn';

/** All that the player has taken: what needs him first. */
export function contractRows(s: Snapshot, machines: readonly MachineSummary[]): Row[] {
  const order = s.orders?.active;
  return [
    ...(s.contracts?.active ?? []).map((c) => dataRow(c, machines)),
    ...(order ? [orderRow(order, machines)] : []),
  ].toSorted((a, b) => RANK[a.state.tone] - RANK[b.state.tone]);
}

/** The line under the title of the window, and in the page of the jobs now. */
export function summaryOf(rows: readonly Row[]): string {
  const need = rows.filter((r) => needsYou(r)).length,
    good = rows.length - need,
    all = countOf(rows.length, 'contract');
  if (rows.length === 0) {
    return 'No contracts now';
  }
  return need === 0
    ? `${all}, all fine`
    : `${all}: ${good > 0 ? `${good} fine, ` : ''}${need} ${need === 1 ? 'needs' : 'need'} you`;
}

const NONE: readonly Row[] = [];
export const rowsNow = computed(() =>
  snapshot.value === null ? NONE : contractRows(snapshot.value, machinesView.value.machines),
);
/** Something about them needs the player: the tab and the dock show a mark. */
export const contractsNeedYou = computed(() => rowsNow.value.some((r) => needsYou(r)));

/** The Contracts tab of the Jobs window. */
export function contractsTab(): { id: 'deals'; label: string; icon: 'warn' | 'folder' } {
  const n = rowsNow.value.length;
  return {
    id: 'deals',
    label: n > 0 ? `Contracts ${n}` : 'Contracts',
    icon: contractsNeedYou.value ? 'warn' : 'folder',
  };
}

export function openContracts(): void {
  choosing.value = null;
  logTab.value = 'deals';
  logOpen.value = true;
}
