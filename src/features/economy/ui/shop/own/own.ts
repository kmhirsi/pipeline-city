// What the player has of one part, and what one press does with it. Pure. The shop, Parts and a part's card ask here, so all of them count and fit the same way.
import { getSpec } from '@/features/board/sim/specs';
import type { DeviceSnap, InventorySnap, Snapshot } from '@/worker/game/game';
import type { FitPart } from '@/worker/protocol';
import { boardId, caseId } from '../pickerKinds';
import { shortName } from '../pickerText';
import { placesFor } from '../choice/fit';
import { rankOf } from './rank';

/** What one press on Fit does. */
export interface FitPlan {
  parts: FitPart[];
  /** The part that comes out, or null when all of them go to free places. */
  out: string | null;
  /** The part that comes out costs as much as the new one, or more. */
  isDown: boolean;
}

/** The things of a machine that have no socket: the sim finds their place. */
const WHOLE: ReadonlySet<string> = new Set(['case', 'board', 'os', 'router']);

const takenSlots = (s: Snapshot): Set<string> => new Set(s.pendingSwaps.map((p) => p.target));

/** The spec of the case, the board or the router that this one takes the place of. */
function wholeNow(s: Snapshot, kind: string): string | null {
  if (kind === 'case') {
    return caseId(s.caseTier);
  }
  if (kind === 'board') {
    return boardId(s.boardTier);
  }
  return kind === 'router' ? (s.net.router?.id ?? null) : null;
}

const nameOf = (s: Snapshot, spec: string): string =>
  shortName(getSpec(spec)?.name ?? s.purchases.find((p) => p.id === spec)?.name ?? spec);

const swapPlan = (s: Snapshot, parts: FitPart[], at: { spec: string; out: string }): FitPlan => ({
  parts,
  out: nameOf(s, at.out),
  isDown: rankOf(at.out) >= rankOf(at.spec),
});

/** How far a part is gone: -1 a good one, 0 to 1 one that wears out, 2 a dead one. */
const wearOf = ({ burnt, worn = -1 }: DeviceSnap): number => (burnt ? 2 : worn);

/** An OS takes the place of the one that is there: the press opens the "Set up" sheet (`features/os/ui/setup`). */
function systemPlan(s: Snapshot, items: readonly InventorySnap[]): FitPlan | null {
  const item = items.find((i) => i.kind === 'os' && i.id !== s.setUp?.os?.invId && i.spec !== s.os?.spec);
  return item && s.os && s.storage.length > 0
    ? swapPlan(s, [{ invId: item.id }], { spec: item.spec, out: s.os.spec })
    : null;
}

/** Where these equal parts go: all the free places first; when there is none, one of them takes the place of a dead or worn part, else of the lowest other one.
 * Null: nothing to do. */
export function fitPlan(s: Snapshot, items: readonly InventorySnap[]): FitPlan | null {
  const queued = new Set(s.pendingSwaps.map((p) => p.invId)),
    ready = items.filter((x) => x.installable && !queued.has(x.id)),
    [first] = ready;
  if (first === undefined) {
    return systemPlan(s, items);
  }
  if (WHOLE.has(first.kind)) {
    const out = wholeNow(s, first.kind),
      parts = [{ invId: first.id }];
    return out === null ? { parts, out, isDown: false } : swapPlan(s, parts, { spec: first.spec, out });
  }
  const taken = takenSlots(s),
    free = first.freeSlots.filter((x) => !taken.has(x));
  if (free.length > 0) {
    return {
      parts: ready.slice(0, free.length).map(({ id }, i) => ({ invId: id, slotId: free[i] })),
      out: null,
      isDown: false,
    };
  }
  const [lowest] = first.swapSlots
    .filter((x) => !taken.has(x))
    .flatMap((x) => s.devices.find((d) => d.slot === x) ?? [])
    .filter((d) => d.spec !== first.spec || wearOf(d) >= 0)
    .toSorted((a, b) => wearOf(b) - wearOf(a) || rankOf(a.spec) - rankOf(b.spec));
  if (lowest === undefined) {
    return null;
  }
  const parts = [{ invId: first.id, slotId: lowest.slot }];
  return wearOf(lowest) >= 0
    ? { parts, out: lowest.burnt ? 'the dead one' : 'the worn one', isDown: false }
    : swapPlan(s, parts, { spec: first.spec, out: lowest.spec });
}

/** The part has its place, but the server in view runs: it goes in once that is off. (A PC is switched off by the press on Fit.) */
export const waitsForOff = ({ installable, freeSlots, swapSlots }: InventorySnap): boolean =>
  !installable && freeSlots.length + swapSlots.length > 0;

/** The words of the button that does it: "Fit", "Fit 3" or "Swap for DDR3 64K". */
export function fitWord({ parts, out }: FitPlan): string {
  if (out !== null) {
    return `Swap for ${out}`;
  }
  return parts.length === 1 ? 'Fit it' : `Fit ${parts.length}`;
}

/** The same on a tile, which has no room for the name of the part that comes out: the part's own box says it. */
export const fitWordShort = (plan: FitPlan): string => (plan.out === null ? fitWord(plan) : 'Swap it in');

export interface Own {
  fitted: number;
  spare: InventorySnap[];
  /** Free places of the machine in view that no spare of this kind is there for yet. */
  open: number;
}

/** How many the machine in view has, how many lie in Parts, and how many more it could take. */
export function ownOf(s: Snapshot, specId: string): Own {
  const spare = s.inventory.filter((x) => x.spec === specId),
    spec = getSpec(specId),
    taken = takenSlots(s),
    free = spec === undefined ? 0 : placesFor(s, spec).filter((x) => x.deviceId === null && !taken.has(x.id)).length,
    whole = [caseId(s.caseTier), boardId(s.boardTier), s.os?.spec, s.net.router?.id, s.net.isp?.id],
    fitted = s.devices.filter((d) => d.spec === specId).length + whole.filter((x) => x === specId).length;
  return { fitted, spare, open: Math.max(0, free - spare.length) };
}

/** "1 fitted · 4 in Parts"; empty when the player has none. */
export const ownWords = (fitted: number, spare: number): string =>
  [fitted > 0 ? `${fitted} fitted` : '', spare > 0 ? `${spare} in Parts` : ''].filter((x) => x !== '').join(' · ');

/** A part in the machine in view. (Equal ones make a stack, as those of Parts do: none of them is "installable".) */
export type Fitted = Omit<DeviceSnap, 'kind'> & { kind: Exclude<DeviceSnap['kind'], 'display'>; installable: false };

/** The parts of the machine in view, without the monitor on the desk. */
export const fittedParts = (s: Snapshot): Fitted[] =>
  s.devices.flatMap((d) => (d.kind === 'display' ? [] : { ...d, kind: d.kind, installable: false as const }));
