// What stands in the middle of the shop for one category: its list, or two of its parts side by side.
import type { JSX } from 'preact';
import { ChoiceList } from './ChoiceList';
import type * as choiceListTypes from './ChoiceList';
import { SideBySide } from './SideBySide';
import * as state from './state';

export function ChoiceZone({
  s,
  items,
  view,
  here,
  shown,
  setPicked,
  sides,
}: choiceListTypes.ChoiceProps): JSX.Element {
  return state.comparing.value && state.marked.value.length === 2 ? (
    <SideBySide s={s} items={items} here={here} />
  ) : (
    <ChoiceList s={s} items={items} view={view} here={here} shown={shown} setPicked={setPicked} sides={sides} />
  );
}
