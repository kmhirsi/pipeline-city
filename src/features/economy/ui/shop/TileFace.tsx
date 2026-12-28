import type { JSX } from 'preact';
import type { InventorySnap } from '@/worker/game/game';
import type * as uiLogic from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import { minutesOf } from '@/features/board/sim/usedParts';
import { PartArt } from './PartArt';
import { tierOfSpec } from './shopdata';
import type { FitPlan } from './own/own';
import { shortName } from './pickerText';
import { TileActs } from './TileActions';

/** The picture and the labels of a tile: name, tier, stack count, the lock or the drag hint, and the presses that fit or sell it. */
export function TileFace({
  st,
  why,
  plan,
  loose,
}: {
  st: uiLogic.Stack<InventorySnap>;
  why: string;
  plan: FitPlan | null;
  /** Those of the stack that do not wait for a swap. */
  loose: readonly InventorySnap[];
}): JSX.Element {
  const it = st.rep;
  const n = st.items.length;
  const tier = tierOfSpec(it.spec);
  return (
    <>
      <div class="tart">
        <PartArt id={it.spec} size={88} />
      </div>
      <span class="tname">{shortName(it.name)}</span>
      <span class="tmeta">
        {tier !== null && <span class="ttier">Tier {tier}</span>}
        {it.used !== undefined && <span class="ttier">{minutesOf(it.used.ticks)} min left</span>}
      </span>
      {n > 1 && (
        <b class="tcount" aria-label={`${n} of them`}>
          x{n}
        </b>
      )}
      {why === '' ? (
        <span class="tgrab" aria-hidden="true">
          drag
        </span>
      ) : (
        <span class="tlock" aria-label={why}>
          <Icon name="lock" size={12} />
        </span>
      )}
      <TileActs plan={plan} loose={loose} name={shortName(it.name)} />
    </>
  );
}
