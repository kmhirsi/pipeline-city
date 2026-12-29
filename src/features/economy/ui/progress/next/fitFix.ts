// The button for a part: one press buys it and puts it in, or puts the one of Parts in, with Undo (docs/UI.md "The next step"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import type { Snapshot, ToSim } from '@/worker/protocol';
import { placesFor } from '../../shop/choice/fit';
import { fitPlan } from '../../shop/own/own';
import { boardId, caseId } from '../../shop/pickerKinds';
import { shortName } from '../../shop/pickerText';
import type { LadderStep } from '../../shop/pickerTypes';
import type { Fix } from './advice';
import { tierOf } from './goesIn';

/** The slot of the weakest stick or card when the new one should take its place; undefined: a free place, or the only one. */
export function slotFor(s: Snapshot, specId: string): string | undefined {
  const spec = getSpec(specId);
  if (!spec) {
    return undefined;
  }
  const places = placesFor(s, spec),
    held = places
      .flatMap((x) => s.devices.find((d) => d.slot === x.id) ?? [])
      .toSorted((a, b) => Number(b.burnt) - Number(a.burnt) || tierOf(a.spec) - tierOf(b.spec)),
    [weak] = held,
    free = places.find((x) => x.deviceId === null);
  // (all sticks run at the speed of the slowest one: the first stick of the game goes out)
  const instead =
    weak !== undefined && (weak.burnt || free === undefined || (spec.kind === 'ram' && tierOf(weak.spec) === 0));
  return instead ? weak.slot : free?.id;
}

/** The part that is in the place now, by its spec. */
function specAt(s: Snapshot, id: string, slotId: string | undefined): string | undefined {
  if (id.startsWith('board')) {
    return boardId(s.boardTier);
  }
  return id.startsWith('case') ? caseId(s.caseTier) : s.devices.find((d) => d.slot === slotId && !d.burnt)?.spec;
}

/** A part, and the place it goes into. */
interface Place {
  id: string;
  slotId: string | undefined;
}

/** Puts a part of Parts back out: the one that was there goes in again, or its place is empty as before. */
function backTo(s: Snapshot, { id, slotId }: Place, machine: number): ToSim[] | undefined {
  const old = specAt(s, id, slotId);
  if (old !== undefined) {
    return [{ type: 'buyFit', id: old, ...(slotId === undefined ? {} : { slotId }), machine }];
  }
  return slotId === undefined ? undefined : [{ type: 'takeOut', slotId, machine }];
}

/** A drive or an OS for a machine that has an OS: there is something to choose, so the button leads to the "Set up" sheet. */
function setupFix({ specId, price = 0 }: Pick<LadderStep, 'specId' | 'price'>, machine: number, invId?: string): Fix {
  const go = { to: 'setup', id: specId, thing: invId === undefined ? null : { invId }, machine } as const;
  return invId === undefined ? { label: 'Buy and set up', price, act: { go } } : { label: 'Set up', act: { go } };
}

/** The button for a part: it buys the part and fits it, or fits the one of Parts. */
export function fitFix(
  s: Snapshot,
  part: Pick<LadderStep, 'specId' | 'state' | 'price' | 'name' | 'invId'>,
  machine: number,
): Fix {
  const { specId, state, price = 0, name } = part,
    isPlan = s.purchases.find((p) => p.id === specId)?.kind === 'isp',
    own = state === 'crate' ? s.inventory.filter((i) => i.id === part.invId) : [],
    slotId = own.length > 0 ? fitPlan(s, own)?.parts[0]?.slotId : slotFor(s, specId),
    send: ToSim[] = [{ type: 'buyFit', id: specId, ...(slotId === undefined ? {} : { slotId }), machine }],
    done = `${shortName(name)} ${isPlan ? 'is your plan now' : 'goes in'}`;
  if (s.os !== null && (getSpec(specId)?.kind === 'storage' || getOsSpec(specId))) {
    return setupFix(part, machine, own[0]?.id);
  }
  if (own.length > 0) {
    const undo = backTo(s, { id: specId, slotId }, machine);
    return { label: 'Fit it', act: { send }, done, ...(undo ? { undo } : {}) };
  }
  return { label: isPlan ? 'Buy' : 'Buy and fit', price, act: { send }, done };
}
