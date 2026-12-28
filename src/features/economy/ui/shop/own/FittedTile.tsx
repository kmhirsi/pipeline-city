import type { JSX } from 'preact';
import { selected } from '@/app/hover';
import { nameInView } from '@/app/machinesView';
import { uninstall } from '@/app/store';
import type { Stack } from '@/core/ui/logicInventory';
import { flyGently } from '@/features/tutorial/ui/stepMoves';
import type { Snapshot } from '@/worker/game/game';
import { PartArt } from '../PartArt';
import { partActions, partCtx } from '../partCtx';
import type { Fitted } from './own';

/** Why this part cannot come out by one press, or null. A drive with data on it asks first, on its own card. */
function stays(s: Snapshot, d: Fitted): string | null {
  const act = partActions(partCtx(d.slot, s, d.kind)).find((x) => x.id === 'uninstall');
  if (act === undefined) {
    return 'It stays in the machine';
  }
  return act.why ?? act.ask ?? null;
}

export function FittedTile({ s, st }: { s: Snapshot; st: Stack<Fitted> }): JSX.Element {
  const { rep: d, items } = st,
    why = stays(s, d),
    name = d.name.split(' (')[0] ?? d.name;
  return (
    <div class="tile still">
      <div class="tart">
        <PartArt id={d.spec} size={88} />
      </div>
      <span class="tname">{name}</span>
      <span class="tmeta">in {nameInView.value}</span>
      {items.length > 1 && <b class="tcount">x{items.length}</b>}
      <span class="tacts">
        <button
          type="button"
          class="tfit"
          data-cue="ui_click"
          aria-label={`Show ${name} in the machine`}
          onClick={() => {
            selected.value = d.slot;
            flyGently(d.slot);
          }}
        >
          Show
        </button>
        <button
          type="button"
          class="tout"
          data-cue="ui_click"
          disabled={why !== null}
          title={why ?? 'It goes to Parts'}
          aria-label={`Take ${name} out`}
          onClick={() => {
            uninstall(d.id);
          }}
        >
          Take out
        </button>
      </span>
    </div>
  );
}
