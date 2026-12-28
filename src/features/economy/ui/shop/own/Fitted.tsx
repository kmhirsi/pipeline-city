// The fitted side of the shelf: the parts of the machine in view, each with the presses that show it or take it out, and the way to the other machines.
import type { JSX } from 'preact';
import * as uiLogic from '@/core/ui/logic';
import type { Snapshot } from '@/worker/game/game';
import { FittedTile } from './FittedTile';
import { OtherMachines } from './OtherMachines';
import { fittedParts } from './own';
import { ShelfGroup } from './ShelfGroup';

export function FittedGroups({ s, kind }: { s: Snapshot; kind: string | null }): JSX.Element {
  const parts = fittedParts(s).filter((d) => kind === null || d.kind === kind);
  return (
    <div class="inv-groups">
      {uiLogic.inventoryGroups(parts).map((g) => (
        <ShelfGroup key={g.k} kind={g.k}>
          {uiLogic.stackItems(g.items).map((st) => (
            <FittedTile key={st.spec} s={s} st={st} />
          ))}
        </ShelfGroup>
      ))}
      <OtherMachines />
    </div>
  );
}
