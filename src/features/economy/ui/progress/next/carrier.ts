// What must go in before a part works: a stronger supply, a board with its socket, the case for that board (docs/UI.md "The next step"). Pure.
import { boardSlots } from '@/features/board/sim/board';
import { caseFor } from '@/features/board/sim/specs';
import type { Snapshot } from '@/worker/protocol';
import { carrierOf } from '../../shop/choice/fit';
import { ladderFor } from '../../shop/pickerLadder';
import type { LadderStep } from '../../shop/pickerTypes';
import { goesIn, tierOf } from './goesIn';

interface CarrierStep {
  kind: 'board' | 'case' | 'psu';
  part: LadderStep;
}

function tierNow(s: Snapshot, kind: 'board' | 'case' | 'psu'): number {
  if (kind === 'board') {
    return s.boardTier;
  }
  return kind === 'case'
    ? s.caseTier
    : Math.max(-1, ...s.devices.filter((d) => d.kind === 'psu').map((d) => tierOf(d.spec)));
}

const upFrom = (s: Snapshot, kind: CarrierStep['kind']): LadderStep[] =>
  ladderFor(s, kind)
    .filter((r) => (r.state === 'ready' || r.state === 'crate') && r.tier > tierNow(s, kind))
    .toSorted((a, b) => a.tier - b.tier);

function carries(s: Snapshot, { kind, part: r }: CarrierStep, wanted: string): boolean {
  if (kind === 'psu') {
    const devices = s.devices.map((d) => (d.kind === 'psu' ? { ...d, spec: r.specId } : d));
    return carrierOf({ ...s, devices }, wanted) === null;
  }
  const slots = boardSlots({ tier: r.tier, caseTier: s.caseTier, nextId: 1, devices: [] }).map(({ size, ...x }) =>
    Object.assign(x, size === undefined ? {} : { size }, {
      deviceId: s.devices.find((d) => d.slot === x.id)?.id ?? null,
    }),
  );
  return carrierOf({ ...s, boardTier: r.tier, slots }, wanted) !== 'board';
}

/** The lowest board or supply up that carries the part, and before it the case that a bigger board needs; empty: there is none that the player can have. */
export function stepsTo(s: Snapshot, kind: 'board' | 'psu', wanted: string): CarrierStep[] {
  const part = upFrom(s, kind).find((r) => carries(s, { kind, part: r }, wanted));
  if (!part) {
    return [];
  }
  if (goesIn(s, part)) {
    return [{ kind, part }];
  }
  const box =
    kind === 'board' ? upFrom(s, 'case').find((r) => r.tier >= caseFor(part.tier) && goesIn(s, r)) : undefined;
  return box
    ? [
        { kind: 'case', part: box },
        { kind, part },
      ]
    : [];
}
