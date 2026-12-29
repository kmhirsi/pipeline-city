// The part that holds the work up (docs/UI.md "The next step"): the cause of the Jobs window, and a part for it that the player can have now. Pure.
import { causeOf } from '@/features/jobs/ui/window/cause';
import type * as causes from '@/features/jobs/ui/window/cause';
import { wayOf } from '@/features/jobs/ui/window/way';
import type { PickerKind } from '../../shop/pickerTypes';
import { nameOf, shareOf } from './advice';
import type * as advice from './advice';
import * as beside from './beside';
import { byPart } from './byPart';
import { helpFor } from './partNext';
import { clientsWait } from './share';

type Ask = advice.Ask;
type Advice = advice.Advice;

/** The part that holds the work up, by its kind. */
const LIMIT: Partial<Record<PickerKind, string>> = {
  cpu: 'The processor is the limit',
  ram: 'The memory is the limit',
  gpu: 'The graphics card is the limit',
  os: 'The line of the OS is the limit',
  isp: 'The internet plan is the limit',
  router: 'The router is the limit',
  nic: 'The network port is the limit',
  storage: 'The drive is the limit',
};

/** The cause of the Jobs window for all machines, or, when another one has the longest line, for the one in view: the shop is known for that one alone. */
function limitOf(a: Ask): causes.Cause | null {
  const s = {
    ...a.s,
    tray: a.s.tray.filter((k) => k.runnable),
    net: { ...a.s.net, offers: a.s.net.offers.filter((k) => k.runnable) },
  };
  const ask = (only: number | null): causes.Cause | null => {
    const scope = { s, machines: a.machines, only },
      w = wayOf(scope),
      next = (kind: PickerKind): boolean => helpFor(a.s, kind) !== null;
    return w.door.length + w.line.length > 0 || clientsWait(s) ? causeOf({ ...scope, w, next }) : null;
  };
  const all = ask(null);
  return all && all.machine !== null && all.machine !== a.view ? ask(a.view) : all;
}

/** This many keys on the desk are more than the hands of the player: the processor is too slow for them. */
const PILE = 5;

/** Jobs wait for a part that is too slow. While the player cannot have a better one, a part that helps beside it takes its place. With work that another machine has
 * time for, no part is the limit. */
export function limit(a: Ask): Advice | null {
  const { s } = a;
  if (s.sharing?.idle || s.pendingSwaps.length > 0) {
    return null;
  }
  const cause = limitOf(a),
    goal = cause?.goal,
    isPile = s.net.offers.length === 0 && s.tray.length >= PILE;
  if (!isPile && goal?.to !== 'shop' && goal?.to !== 'past') {
    return null;
  }
  const kind = goal?.to === 'shop' ? goal.kind : 'cpu',
    help = beside.sideFirst(s, kind) ?? helpFor(s, kind) ?? beside.besideNow(s),
    where = a.machines.length > 1 && kind !== 'isp' && kind !== 'router' ? ` in ${nameOf(a)}` : '';
  return help
    ? byPart(a, help, {
        id: `part:${kind}`,
        weight: 'slow',
        cost: 0.4 * shareOf(a),
        head: `Jobs wait. ${LIMIT[kind] ?? 'A part is the limit'}${where}`,
      })
    : null;
}
