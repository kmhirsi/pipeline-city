// One category of the shop as it is on the screen: its parts under their makers, after the short list and the player's filters. Pure.
import type { BrandId } from '@/core/render/brands';
import type { LadderStep } from '../pickerTypes';
import { fits } from './fit';
import { makerOf } from './makers';
import { shortList } from './shortList';
import type * as shortListTypes from './shortList';

/** A maker with this many parts or fewer shares a row with the next short one, over the long lists. */
const SHORT = 2;
/** One maker with this many parts or fewer shows them all when the player asks for it alone. */
const FEW = 5;
/** Up to this level the campaign's list is only a list: the guide leads the player through the first parts. */
const PLAIN_TO = 4;

export interface MakerGroup {
  /** Null: the parts of a kind with no maker. */
  id: BrandId | null;
  tiles: LadderStep[];
  short: boolean;
}

export interface ListView {
  groups: MakerGroup[];
  /** Every maker with a part on sale in the category, and how many parts it has: one button each, when there are two or more. */
  makers: { id: BrandId; n: number }[];
  /** The parts that do not work in the machine, among those the list would show. */
  misfits: number;
  hidden: shortListTypes.Hidden;
  count: number;
  /** Does the list offer to compare parts, and to leave out those that do not work? */
  tools: boolean;
}

export interface ListAsk extends shortListTypes.ShortAsk {
  maker: BrandId | null;
  onlyFits: boolean;
  showAll: boolean;
}

const of = (id: BrandId | null, from: readonly LadderStep[]): LadderStep[] =>
  from.filter((x) => makerOf(x.specId) === id);

export function listView(ask: ListAsk): ListView {
  const { s, items, here } = ask,
    short = shortList(ask),
    tools = s.sandbox || s.level.level > PLAIN_TO,
    mine = items.filter((x) => makerOf(x.specId) === ask.maker),
    // (the few parts of one maker are all of interest; the long line of the standard one stays short)
    whole = ask.showAll || (ask.maker !== null && mine.length <= FEW),
    list = whole ? [...items] : short.shown,
    asked = list.filter((x) => ask.maker === null || makerOf(x.specId) === ask.maker),
    works = (x: LadderStep): boolean => !here || x.state === 'installed' || fits(s, x.specId),
    seen = list.filter((x) => !ask.onlyFits || works(x)),
    ids = [...new Set(items.map((x) => makerOf(x.specId)))],
    // (a maker has no button before its first part is on sale; until a second one sells something here, the list says nothing of makers)
    selling = ids.filter((id) => items.some((x) => makerOf(x.specId) === id && x.lock === undefined)),
    split = selling.length > 1,
    groups = (split ? ids : [])
      .filter((id) => ask.maker === null || ask.maker === id)
      .map((id) => ({ id, tiles: of(id, seen) }))
      .filter((g) => g.tiles.length > 0)
      .map(({ id, tiles }, _, all) => ({ id, tiles, short: all.length > 1 && tiles.length <= SHORT }));
  return {
    groups: split
      ? groups.toSorted((a, b) => Number(b.short) - Number(a.short))
      : [{ id: null, tiles: seen, short: false }],
    makers: (split ? selling : []).flatMap((id) => (id === null ? [] : [{ id, n: of(id, items).length }])),
    misfits: tools ? asked.filter((x) => x.lock === undefined && !works(x)).length : 0,
    hidden: short.hidden,
    count: short.count,
    tools,
  };
}
