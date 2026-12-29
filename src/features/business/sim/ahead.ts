// The market as it will be with another price or other campaigns: the real rules (`moveMarket`, the rivals' answers) played for an hour on a copy.

import { noMinutes } from './result';
import { eachType, TYPE_IDS } from './clientTypes';
import { MINUTE, UNLOCK } from './config';
import * as market from './market';
import { landNews, rivalsAnswer } from './news';
import type { Shop } from './trade';
import type { BusinessState, Campaign, ClientType, PerType, PriceLevel } from './types';

/** How far the screens look ahead, in steps of some minutes. */
const AHEAD = { steps: 20, minutes: 3 } as const;

/** What is looked at: the campaigns that would run, and a price for a type. */
export interface Change {
  campaigns: readonly Pick<Campaign, 'type' | 'power'>[];
  price?: { type: ClientType; level: PriceLevel };
}

const plan = ({ type, power }: Change['campaigns'][number], id: number): Campaign => ({
  id,
  type,
  power,
  budget: 0,
  start: 0,
  end: null,
  over: false,
  spent: 0,
  before: null,
  since: noMinutes(1),
});

/** What the market moves, as a copy: the player's campaigns are the ones of the change, and only the moves of the rivals are still to come. */
function copyOf(s: BusinessState, { campaigns, price }: Change): BusinessState {
  const priced = (t: ClientType): PriceLevel => (price?.type === t ? price.level : s.types[t].price);
  return {
    ...s,
    types: eachType((t) => ({ ...s.types[t], price: priced(t) })),
    rivals: eachType((t) => {
      const { tin, quick, barnaby, moth } = s.rivals[t];
      return { tin: { ...tin }, quick: { ...quick }, barnaby: { ...barnaby }, moth: { ...moth } };
    }),
    answered: { ...s.answered },
    news: s.news.filter((n) => n.move !== undefined && n.done !== true).map((n) => structuredClone(n)),
    campaigns: campaigns.map((c, i) => plan(c, i)),
  };
}

/** The market in an hour, with the reputation with each type, the job mix and the known demand as they are now. */
export function lookAhead(
  s: BusinessState,
  shop: Pick<Shop, 'mix' | 'tick' | 'open'>,
  change: Change,
): { weights: PerType; standing: (type: ClientType) => market.Standing } {
  const { mix } = shop;
  const then = copyOf(s, change);
  const here = TYPE_IDS.filter((t) => mix[t] > 0);
  for (let i = 1; i <= AHEAD.steps; i++) {
    const tick = shop.tick + i * AHEAD.minutes * MINUTE;
    landNews(then, tick);
    market.moveMarket(then, { tick, reputation: s.rep, mix }, AHEAD.minutes);
    for (const t of TYPE_IDS) {
      then.types[t].rep = s.types[t].rep;
    }
    if (shop.open >= UNLOCK.rivals) {
      rivalsAnswer(then, { tick, pull: market.pulls(then, mix), types: here });
    }
  }
  return {
    weights: market.factorsOf(then, mix).weights,
    standing: (type) => market.standingOf(then, mix, { type, focus: then.types[type].focus }),
  };
}
