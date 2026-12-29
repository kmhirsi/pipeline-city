// What holds the jobs up while the machines run: work that waits beside a machine with time, a part that waits, files that fail, a missing part, a limit, too much work
// (docs/UI.md "The next step"). Free things first; a part is named only when the player can have it now (`partNext.ts`). Pure.
import { pendingUpgrade } from '@/features/tutorial/ui/tutorialQueries';
import { fits } from '../../shop/choice/fit';
import { shortName } from '../../shop/pickerText';
import { nameOf, shareOf } from './advice';
import type * as advice from './advice';
import { drained } from './drained';
import { fitFix } from './fitFix';
import { noOs } from './noOs';
import { overload } from './overload';
import { share } from './share';
import { downloads, missing } from './stuck';

type Ask = advice.Ask;
type Advice = advice.Advice;

/** A part waits for the jobs at work: it goes in by itself, or now. */
function swap(a: Ask): Advice[] {
  const { swapWait, pendingSwaps, inventory } = a.s,
    [first] = pendingSwaps,
    item = inventory.find((i) => i.id === first?.invId);
  return swapWait && !swapWait.writes && item
    ? [
        {
          id: 'swap',
          weight: 'slow',
          cost: 0.05,
          machine: a.view,
          head: `The ${shortName(item.name)} waits for the job at work`,
          why: 'It goes in when the job is done. Fit it now, and the job starts over.',
          fix: {
            label: 'Fit it now',
            act: { send: [{ type: 'hurrySwap', machine: a.view }] },
            done: `${shortName(item.name)} goes in`,
          },
        },
      ]
    : [];
}

/** A better part that lies in Parts and works here. */
function shelf(a: Ask): Advice[] {
  const { s, view } = a,
    item = s.inventory.find(
      (i) =>
        i.installable &&
        i.used === undefined &&
        pendingUpgrade(s, i) &&
        fits(s, i.spec) &&
        !s.pendingSwaps.some((p) => p.invId === i.id),
    );
  if (!item) {
    return [];
  }
  const { spec: specId, id: invId, name } = item;
  return [
    {
      id: `shelf:${specId}`,
      weight: 'slow',
      cost: 0.3 * shareOf(a),
      machine: view,
      head: `The ${shortName(name)} waits in Parts`,
      why: `It is better than the one in ${nameOf(a)}, and it is paid for.`,
      fix: fitFix(s, { specId, invId, name, state: 'crate' }, view),
    },
  ];
}

/** Keys lie on the desk, and the port is free. */
function desk({ s, view: machine, machines }: Ask): Advice[] {
  const key = s.tray.find((k) => k.runnable && k.retired !== true),
    m = machines.find((x) => x.id === machine),
    busy = s.plugged !== null || !s.powered || (s.os !== null && m?.freePlaces === 0);
  return key && !busy
    ? [
        {
          id: 'desk',
          weight: 'slow',
          cost: 0.7,
          machine,
          head: s.tray.length === 1 ? 'A key waits on the desk' : `${s.tray.length} keys wait on the desk`,
          why:
            s.os === null
              ? 'Without an OS the PC reads a key only when it starts.'
              : 'A client waits for each of them.',
          fix: {
            label: s.os === null ? 'Plug a key in and restart' : 'Plug a key in',
            act: {
              send: [
                { type: 'plugKey', keyId: key.id, machine },
                ...(s.os === null ? ([{ type: 'powerCycle', machine }] as const) : []),
              ],
            },
            undo: [{ type: 'ejectKey', machine }],
            done: 'The key is in the PC',
          },
        },
      ]
    : [];
}

/** Everything that holds the jobs up for another reason than the speed of a part. */
export function holdsOf(a: Ask): Advice[] {
  const os = noOs(a),
    // (a PC with no OS that can have one: key after key, and a higher price, are no cure)
    rest = os.length > 0 ? [downloads, missing, shelf, swap] : [downloads, missing, desk, shelf, overload, swap];
  return [...share(a), ...drained(a), ...os, ...rest.flatMap((rule) => rule(a))];
}
