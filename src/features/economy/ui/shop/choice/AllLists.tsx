// Every category of the shop one under the other, each with its short list.
import type { ComponentChildren, JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { Rung } from '../PickerRung';
import type { ShopKind } from '../shopdata';
import { HiddenLine } from './ChoiceFilters';
import type { ShownList } from './shopLists';
import type { Hidden } from './shortList';
import * as state from './state';

const sum = (lists: readonly ShownList[], why: keyof Hidden): number =>
  lists.reduce((n, x) => n + x.view.hidden[why], 0);

function Section({ list, shown, setPicked, pickKind }: Omit<AllProps, 'lists' | 'sides'> & { list: ShownList }) {
  const { section, view } = list;
  return (
    <section class="shop-sec" aria-label={section.label}>
      <h3>
        <Icon name={section.icon} size={13} /> {section.label}
        {view.count > 0 && !state.showAll.value && (
          <button
            type="button"
            class="ch-more"
            title="Open the category to see them"
            onClick={() => {
              pickKind(section.kind);
            }}
          >
            {view.count} more
          </button>
        )}
      </h3>
      <div class="rungs">
        {view.groups
          .flatMap((g) => g.tiles)
          .map((r) => (
            <Rung key={r.specId} step={r} picked={r.specId === shown} onPick={setPicked} />
          ))}
      </div>
    </section>
  );
}

interface AllProps {
  lists: readonly ShownList[];
  shown: string | null;
  setPicked: (id: string) => void;
  pickKind: (kind: ShopKind) => void;
  /** The choice of the kind of machine, over the list. */
  sides: ComponentChildren;
}

export function AllLists({ lists, shown, setPicked, pickKind, sides }: AllProps): JSX.Element {
  return (
    <div class="shop-list">
      {sides}
      <HiddenLine
        hidden={{
          misfit: sum(lists, 'misfit'),
          yours: sum(lists, 'yours'),
          beaten: sum(lists, 'beaten'),
          step: sum(lists, 'step'),
          later: sum(lists, 'later'),
        }}
        count={lists.reduce((n, x) => n + x.view.count, 0)}
      />
      {lists.map((x) => (
        <Section key={x.section.kind} list={x} shown={shown} setPicked={setPicked} pickKind={pickKind} />
      ))}
    </div>
  );
}
