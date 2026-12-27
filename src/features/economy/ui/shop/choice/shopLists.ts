// The lists that the shop has on the screen, with the parts that the game asks for kept in them.
import { highlight } from '@/app/interaction';
import type { Snapshot } from '@/worker/game/game';
import { goalParts } from '../../progress/leveluiGoal';
import type { ShopSection } from '../shopdata';
import { workOf } from './facts';
import { listView } from './listView';
import type * as listViewTypes from './listView';
import * as state from './state';

export interface ShownList {
  section: ShopSection;
  view: listViewTypes.ListView;
}

const BUY = 'buy:';

/** The parts that stay in the list whatever they are worth: those of the guide's step and of the level's goal, and the one that the player looks at. */
const askedFor = (s: Snapshot, picked: string | null): ReadonlySet<string> =>
  new Set([
    ...highlight.value.filter((x) => x.startsWith(BUY)).map((x) => x.slice(BUY.length)),
    ...goalParts(s.level),
    ...(picked === null ? [] : [picked]),
  ]);

/** The categories on the screen. The player's filters are for one category at a time (`single`). */
export function shownLists(ask: {
  s: Snapshot;
  sections: readonly ShopSection[];
  picked: string | null;
  here: boolean;
  single: boolean;
}): ShownList[] {
  const { s, single } = ask,
    asked = askedFor(s, ask.picked),
    work = workOf(s, ask.here);
  return ask.sections.map((section) => ({
    section,
    view: listView({
      s,
      work,
      items: section.items,
      asked,
      here: ask.here,
      maker: single ? state.makerFilter.value : null,
      onlyFits: single && state.onlyFits.value,
      showAll: state.showAll.value,
    }),
  }));
}

/** The ids on the screen, in reading order: the arrow keys go through them. */
export const idsOf = (lists: readonly ShownList[]): string[] =>
  lists.flatMap((x) => x.view.groups.flatMap((g) => g.tiles.map((t) => t.specId)));
