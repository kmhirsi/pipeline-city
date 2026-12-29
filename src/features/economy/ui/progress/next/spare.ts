// A part in the place of one that is missing or dead (docs/UI.md "The next step"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { ladderFor } from '../../shop/pickerLadder';
import { shortName } from '../../shop/pickerText';
import type { LadderStep, PickerKind } from '../../shop/pickerTypes';
import type { Ask } from './advice';
import { fitFix } from './fitFix';
import { goesIn } from './goesIn';
import type { Help } from './heatFix';
import { offerNow } from './stops';

export const withPart = (a: Ask, part: LadderStep, why: string): Help => ({ why, fix: fitFix(a.s, part, a.view) });

/** A part that is missing or dead: one of Parts, else the same one again, else the cheapest that works here. */
export function another(a: Ask, kind: PickerKind, same: string | null): Help | null {
  const { s } = a,
    own = s.inventory.find((i) => i.kind === kind && i.installable);
  if (own) {
    const { spec: specId, id: invId, name } = own;
    return {
      why: `The ${shortName(name)} lies in Parts.`,
      fix: fitFix(s, { specId, invId, name, state: 'crate' }, a.view),
    };
  }
  const again = same === null ? undefined : offerNow(s, same);
  if (again) {
    const { id: specId, name, price } = again;
    return {
      why: 'A new one takes its place.',
      fix: fitFix(s, { specId, name, price, state: 'ready' }, a.view),
    };
  }
  const [cheap] = ladderFor(s, kind)
    .filter((r) => r.state === 'ready' && getSpec(r.specId)?.used === undefined && goesIn(s, r))
    .toSorted((x, y) => (x.price ?? 0) - (y.price ?? 0));
  return cheap ? withPart(a, cheap, `The ${shortName(cheap.name)} works in it.`) : null;
}
