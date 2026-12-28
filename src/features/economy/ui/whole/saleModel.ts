// What the player reads before he sells a whole PC, a server or a rack (SellWindow.tsx): what he gets for it with its parts and without them, and what happens. Pure.
import { rackTitleOf } from '@/app/placeChoices';
import type * as choices from '@/app/placeChoices';
import type { MachineSummary } from '@/worker/game/typesFleet';

export interface SaleCard {
  name: string;
  /** The picture. */
  art: string;
  /** With all that is in it, and without the parts, dollars. */
  all: number;
  shell: number;
  /** The parts that would go to Parts. */
  count: number;
  /** What is sold when the parts stay. */
  shellWords: string;
  /** What the player should know before: one sentence each. */
  notes: string[];
  /** Why it cannot be sold now, or null. */
  why: string | null;
}

const listed = (names: readonly string[]): string => names.join(', ').replace(/, (?<last>[^,]*)$/u, ' and $<last>');

/** Those that run stop, and their clients go elsewhere. */
function notesFor(own: readonly MachineSummary[]): string[] {
  const on = own.filter((m) => m.powered),
    busy = own.some((m) => m.clients.length > 0);
  return [
    ...(on.length > 0 ? [`${listed(on.map((m) => m.name))} ${on.length > 1 ? 'go' : 'goes'} off first.`] : []),
    ...(busy ? ['Its clients go to your other machines.'] : []),
  ];
}

const sum = (all: readonly number[]): number => all.reduce((n, x) => n + x, 0);

/** The card of a thing, or null: it is not there any more. */
export function saleOf(thing: choices.Thing, { machines, site }: choices.RoomNow): SaleCard | null {
  const rack = 'rack' in thing ? site?.racks.find((r) => r.id === thing.rack) : undefined,
    own = machines.filter((m) => ('rack' in thing ? m.rack?.id === thing.rack : m.id === thing.machine)),
    [one] = own;
  if (rack === undefined && ('rack' in thing || one === undefined)) {
    return null;
  }
  const shell = (rack?.worth ?? 0) + sum(own.map((m) => m.worth?.shell ?? 0)),
    base = {
      all: shell + sum(own.map((m) => m.worth?.parts ?? 0)),
      shell,
      count: sum(own.map((m) => m.worth?.count ?? 0)),
      notes: notesFor(own),
      why: own.map((m) => m.worth?.stays).find((x) => x !== undefined) ?? null,
    };
  if (rack) {
    const n = own.length,
      half = n === 0 ? 'rack1b' : 'rack1';
    return {
      ...base,
      name: rackTitleOf(rack),
      art: rack.kind === 'full' ? 'rack2' : half,
      shellWords:
        n === 0
          ? 'The rack and its gear'
          : `The rack, its gear and ${n === 1 ? 'the server' : `the ${n} servers`} without parts`,
    };
  }
  const pc = one?.kind === 'pc';
  return {
    ...base,
    name: one?.name ?? '',
    art: pc ? `case${one.caseTier ?? 0}` : 'server1',
    shellWords: pc ? 'The case and its board' : 'The server without parts',
  };
}
