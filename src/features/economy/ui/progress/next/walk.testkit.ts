// A player who does what the adviser says, on a real simulation: every button goes through the message handler of the worker (not a test file).
import { machineAlerts } from '@/features/board/sim/alerts/alerts';
import type { Game } from '@/worker/game/game';
import * as host from '@/worker/host';
import type { ToSim } from '@/worker/protocol';
import type { Advice, Ask } from './advice';
import { adviceFor } from './adviser';

export { askFor, setupOf } from '@/features/os/ui/setup/setupModel';

export const hostOf = (g: Game): host.HostState => {
  const h = host.newHost();
  h.game = g;
  return h;
};

const gameOf = (h: host.HostState): Game => {
  if (!h.game) {
    throw new Error('no game');
  }
  return h.game;
};

export function askOf(h: host.HostState): Ask {
  const { snapshot: s, machine: view, machines } = host.viewMessage(gameOf(h).biz);
  return { s, machines, view, alerts: machineAlerts(s) };
}

export const adviceOf = (h: host.HostState): Advice[] => adviceFor(askOf(h));

/** The refusals of these messages. */
export const post = (h: host.HostState, list: readonly ToSim[]): string[] =>
  list.flatMap((m) => host.handleMessage(h, m)).flatMap((r) => (r.type === 'error' ? [r.message] : []));

export function run(h: host.HostState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    gameOf(h).advanceBaseTick();
  }
}

/** The part that a fix buys or fits, or undefined. */
export const partOf = ({ fix }: Advice): Extract<ToSim, { type: 'buyFit' | 'purchase' }> | undefined =>
  fix && 'send' in fix.act
    ? fix.act.send.find(
        (m): m is Extract<ToSim, { type: 'buyFit' | 'purchase' }> => m.type === 'buyFit' || m.type === 'purchase',
      )
    : undefined;

/** Whether the player can buy this now. */
const isOpen = (offer: Ask['s']['purchases'][number] | undefined): boolean =>
  offer?.affordable === true && !offer.locked && offer.later !== true && (offer.blocked ?? '') === '';

/** The thing that a fix names must be for sale to the player, or his, and its price must be on the button. */
function thingFaults({ s }: Ask, x: Advice): string[] {
  const { fix } = x,
    go = fix && 'go' in fix.act ? fix.act.go : undefined,
    id = partOf(x)?.id ?? (go?.to === 'whole' || go?.to === 'setup' ? go.id : undefined),
    offer = s.purchases.find((p) => p.id === id);
  if (id === undefined || s.inventory.some((i) => i.spec === id)) {
    return [];
  }
  return [
    ...(isOpen(offer) ? [] : [`${id} is not for sale to him`]),
    ...(fix?.price === offer?.price ? [] : [`the price of ${id} is not on the button`]),
  ];
}

function wayFaults({ s, view, machines }: Ask, { fix }: Advice): string[] {
  const go = fix && 'go' in fix.act ? fix.act.go : undefined;
  if (go?.to === 'machine' && (go.id === view || machines.every((m) => m.id !== go.id))) {
    return ['it leads nowhere'];
  }
  return go?.to === 'parts' && s.inventory.length === 0 ? ['Parts is empty'] : [];
}

/** What is wrong with a piece of advice as the player would find it: a thing that is locked, not paid or not there. Empty: it holds. */
export const faults = (a: Ask, x: Advice): string[] => [
  ...(/\blevel \d/iu.test(`${x.head} ${x.why} ${x.fix?.label ?? ''}`) ? ['it speaks of a level'] : []),
  ...((x.fix?.price ?? 0) > a.s.money ? ['it costs more than the player has'] : []),
  ...thingFaults(a, x),
  ...wayFaults(a, x),
];
