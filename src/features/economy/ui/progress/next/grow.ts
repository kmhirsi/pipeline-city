// How the business grows while nothing is wrong: the part that is the limit, the project that the player has saved for, what the full room needs, more clients
// (docs/UI.md "The next step"). Pure.
import { proposed } from '@/features/network/ui/balancerModel';
import { SECOND_PC } from '../../../sim/machineOffers';
import type { LevelGoal } from '../leveluiGoal';
import { projectOf } from '../leveluiProjects';
import type { Advice, Ask } from './advice';
import { fitFix } from './fitFix';
import { goesIn } from './goesIn';
import { ladderFor } from '../../shop/pickerLadder';
import { isRoomFull, roomStep } from './roomStep';
import { offerNow } from './stops';

/** A part that costs this share of the project or less does not hold it up. */
const SMALL = 1 / 4;
/** With less work than this the machines have time for more clients. */
const QUIET = 0.6;
/** The projects that come whole: the player gives them a place. */
const WHOLE: ReadonlySet<string> = new Set([SECOND_PC.id, 'rack1', 'rack2']);

/** What a project that is paid from the money there does; null: it is for another machine, or not for sale now. */
function projectFix({ s, machines, view }: Ask, { at, price = 0 }: LevelGoal): Pick<Advice, 'fix' | 'why'> | null {
  if (at === 'balancer') {
    const b = s.rackNet?.balancer,
      id = b ? proposed(b, machines) : null;
    return id === null || b?.blocks[id] !== undefined
      ? null
      : {
          why: 'A load balancer sends each client to the machine that ends the job first.',
          fix: { label: 'Open Apps', price, act: { go: { to: 'apps', id } } },
        };
  }
  const offer = at === undefined ? undefined : offerNow(s, at);
  if (!offer) {
    return null;
  }
  if (WHOLE.has(offer.id)) {
    // (a PC opens its sheet: the price is that of the plainest one)
    const isPc = offer.id === SECOND_PC.id;
    return {
      why: `One more machine does more jobs at once. You choose ${isPc ? 'its parts and ' : ''}where it stands.`,
      fix: {
        label: isPc ? 'Choose its parts, from' : 'Buy it',
        price: offer.price,
        act: { go: { to: 'whole', id: offer.id } },
      },
    };
  }
  const part = (['cpu', 'os'] as const)
    .flatMap((kind) => ladderFor(s, kind))
    .find((r) => r.specId === offer.id && r.state === 'ready' && goesIn(s, r));
  return part ? { why: 'One job then runs on many threads at once.', fix: fitFix(s, part, view) } : null;
}

function project(a: Ask, goal: LevelGoal | null): Advice[] {
  const step = goal?.ready === true ? projectFix(a, goal) : null;
  return goal && step
    ? [{ id: `goal:${goal.at}`, weight: 'more', cost: 0.5, machine: null, head: goal.need, ...step }]
    : [];
}

/** The machines have time and no job waits: more clients are the way up, once the laptop can call them and the money for it is there. */
function moreClients({ s, machines }: Ask): Advice[] {
  const { business } = s,
    calls = business?.market?.campaigns.some((c) => !c.over) === true,
    waits = s.net.offers.length + s.tray.length > 0 || machines.some((m) => m.work.some((w) => w.at === 'line')),
    known = (s.jobLog ?? []).length > 0;
  return business?.market &&
    known &&
    !calls &&
    !waits &&
    business.accounts.busy < QUIET &&
    s.money >= (business.market.budgets[0] ?? Infinity) * 20
    ? [
        {
          id: 'clients',
          weight: 'more',
          cost: 0.1,
          machine: null,
          head: machines.length > 1 ? 'Your machines have time for more jobs' : 'Your PC has time for more jobs',
          why: 'A campaign brings more clients. You choose who and for how much.',
          fix: { label: 'Open Marketing', act: { go: { to: 'marketing' } } },
        },
      ]
    : [];
}

/** `part`: the one that is the limit. It comes when it is small beside the project that the player saves for: it makes the money for it. */
export function grow(a: Ask, part: Advice | null): Advice[] {
  const goal = projectOf(a.s, a.machines),
    isSmall = (part?.fix?.price ?? 0) <= (goal?.price ?? Infinity) * SMALL,
    // (a project that is paid for stays paid for)
    isSpare = goal?.ready !== true || a.s.money - (part?.fix?.price ?? 0) >= (goal.price ?? 0),
    isDone = part?.id === 'part:cpu' && isRoomFull(a.s),
    first = part && isSmall && isSpare && !isDone ? [part] : [],
    room = roomStep(a);
  return [...first, ...(room ? [room] : []), ...project(a, goal), ...(first.length > 0 ? [] : moreClients(a))];
}
