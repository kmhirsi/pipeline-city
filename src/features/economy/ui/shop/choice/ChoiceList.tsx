/* oxlint-disable import/max-dependencies -- the list joins its filters, its makers, its tiles and its tray */
// One category of the shop: the short list under its makers, the filters over it and the row of the two parts to compare.
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the lists and the comparison
import './choice.css';
import type { ComponentChildren, JSX } from 'preact';
import * as brands from '@/core/render/brands';
import type { Snapshot } from '@/worker/game/game';
import { statsOf } from '../pickerStats';
import type { LadderStep } from '../pickerTypes';
import { ChoiceFilters, HiddenLine } from './ChoiceFilters';
import { ChoiceTile } from './ChoiceTile';
import type * as choiceTileTypes from './ChoiceTile';
import { CompareTray } from './CompareTray';
import { workOf } from './facts';
import { fitLines, fits } from './fit';
import type { ListView, MakerGroup } from './listView';
import { MakerMark } from './MakerMark';
import { makerLine } from './makers';
import { bestFor } from './shortList';

export interface ChoiceProps {
  s: Snapshot;
  /** Every part of the category, the hidden ones too. */
  items: readonly LadderStep[];
  view: ListView;
  /** Are these parts for the kind of machine in view? */
  here: boolean;
  /** The choice of the kind of machine, over the list. */
  sides: ComponentChildren;
  shown: string | null;
  setPicked: (id: string) => void;
}

/** A maker's parts after a place of the same size with its mark and the line that says what it stands for; without a maker, the parts alone. The mark never ends a row: its first part is always beside it. */
function Group({ group, children }: { group: MakerGroup; children: JSX.Element[] }): JSX.Element {
  const { id } = group,
    [first, ...rest] = children;
  return (
    <section class="ch-group" aria-label={id === null ? 'Parts' : brands.BRANDS[id].word}>
      {id === null ? (
        first
      ) : (
        <div class="ch-lead">
          <header>
            <MakerMark id={id} h={18} word />
            <p>{makerLine(id)}</p>
          </header>
          {first}
        </div>
      )}
      {rest}
    </section>
  );
}

/** What stands out among the parts of the list that the player can have now and that work in the machine. */
function bestIn({ s, view, here }: Pick<ChoiceProps, 's' | 'view' | 'here'>): choiceTileTypes.Best | null {
  const open = view.groups.flatMap((g) => g.tiles).filter((x) => x.lock === undefined && (!here || fits(s, x.specId)));
  const best = bestFor(workOf(s, here), open);
  return open.length > 1 && best.one !== '' ? best : null;
}

export function ChoiceList({ s, items, view, here, shown, setPicked, sides }: ChoiceProps): JSX.Element {
  const best = bestIn({ s, view, here }),
    compare = view.tools && items.length > 1 && items.some((x) => statsOf(x.specId).length > 0);
  return (
    <div class="shop-list ch-list">
      {sides}
      <ChoiceFilters view={view} here={here} />
      <div class="ch-scroll">
        <div class="ch-grid">
          {view.groups.map((g) => (
            <Group key={g.id ?? ''} group={g}>
              {g.tiles.map((x) => (
                <ChoiceTile
                  key={x.specId}
                  step={x}
                  picked={x.specId === shown}
                  setPicked={setPicked}
                  best={best}
                  bad={here && x.state !== 'installed' ? fitLines(s, x.specId).find((l) => !l.ok) : undefined}
                  compare={compare}
                />
              ))}
            </Group>
          ))}
        </div>
      </div>
      <HiddenLine hidden={view.hidden} count={view.count} />
      <CompareTray items={items} />
    </div>
  );
}
