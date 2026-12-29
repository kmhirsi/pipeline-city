// The campaign that likely pays, and the one that likely loses (docs/UI.md "The next step"): both by the forecast that the laptop shows. Pure.
import { CLIENT_TYPES } from '@/features/business/sim/clientTypes';
import { CAMPAIGN } from '@/features/business/sim/config';
import type { ClientType } from '@/features/business/sim/types';
import { bestCampaign, worstCampaign } from '@/features/business/sim/verdict';
import * as fmt from '@/features/business/ui/format';
import type { Advice, Ask } from './advice';

/** The money for so many minutes of a campaign must be there before it is advised. */
const RESERVE = 20;

const typeName = (t: { id: ClientType }): string => CLIENT_TYPES[t.id].name;

/** No job waits and no campaign runs: one that likely pays is the way up, once the money for it is there. The forecast is the one that the laptop shows. */
export function moreClients({ s, machines }: Ask): Advice[] {
  const market = s.business?.market,
    calls = market?.campaigns.some((c) => !c.over) === true,
    waits = s.net.offers.length + s.tray.length > 0 || machines.some((m) => m.work.some((w) => w.at === 'line')),
    known = (s.jobLog ?? []).length > 0,
    best = market && known && !calls && !waits ? bestCampaign(market) : null,
    dollars = best && market ? (market.budgets[best.plan.budget] ?? Infinity) : Infinity;
  return best && s.money >= dollars * RESERVE
    ? [
        {
          id: 'clients',
          weight: 'more',
          cost: 0.1,
          machine: null,
          head: `A ${typeName(best.type)} campaign likely pays`,
          why: `About ${fmt.about(best.plan.gain ?? 0)} a minute more, after its cost. You can stop it at any time.`,
          fix: {
            label: 'Open Marketing',
            act: { go: { to: 'marketing', client: best.type.id, budget: best.plan.budget } },
          },
        },
      ]
    : [];
}

/** A campaign that likely costs more than it brings: the end of it is free. */
export function badCampaign({ s }: Pick<Ask, 's'>): Advice[] {
  const market = s.business?.market,
    worst = market ? worstCampaign(market) : null,
    old = market?.campaigns.find((c) => c.id === worst?.id);
  // (a new one has not come to its full effect: the shop still measures the old mix)
  if (!worst || !old || old.startedAgo < CAMPAIGN.judge) {
    return [];
  }
  const name = typeName(worst.type);
  return [
    {
      id: `campaign:${worst.type.id}`,
      weight: 'slow',
      cost: 0.1,
      machine: null,
      head: `The ${name} campaign likely loses money`,
      why: `It costs other work that pays more. Without it you earn about ${fmt.about(worst.loses)} a minute more.`,
      fix: {
        label: 'Stop the campaign',
        act: { send: [{ type: 'stopPromotion', id: worst.id }] },
        done: `The ${name} campaign ends`,
      },
    },
  ];
}
