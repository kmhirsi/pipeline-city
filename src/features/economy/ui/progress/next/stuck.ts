// Jobs that go nowhere: downloads that fail again and again, and jobs that no machine can do for want of a part (docs/UI.md "The next step"). Pure.
import { partFor } from '@/features/jobs/ui/window/cause';
import { getIspSpec, getRouterSpec } from '@/features/network/sim';
import type { PickerKind } from '../../shop/pickerTypes';
import type { Advice, Ask } from './advice';
import { byPart } from './byPart';
import { helpFor } from './partNext';

/** A file that failed so often comes again and again. */
const FAILS = 2;

/** Downloads that fail: the line loses files, or the processor is too busy to answer. */
export function downloads(a: Ask): Advice[] {
  const { net } = a.s,
    n = net.offers.filter((k) => k.attempts >= FAILS).length,
    lossy: PickerKind[] = [
      ...((getRouterSpec(net.router?.id ?? '')?.loss ?? 0) > 0 ? (['router'] as const) : []),
      ...((getIspSpec(net.isp?.id ?? '')?.loss ?? 0) > 0 ? (['isp'] as const) : []),
    ];
  if (n === 0) {
    return [];
  }
  const [help] = [...lossy, 'cpu' as const].flatMap((k) => helpFor(a.s, k) ?? []),
    why =
      help?.kind === 'cpu' || help === undefined
        ? 'The machine is too busy to answer in time.'
        : 'The line loses parts of the files.';
  return help
    ? [
        byPart(a, help, {
          id: 'downloads',
          weight: 'slow',
          cost: 0.6,
          head: n === 1 ? 'A download fails again and again' : `${n} downloads fail again and again`,
          why,
        }),
      ]
    : [];
}

/** Jobs that no machine can do for want of a part. */
export function missing(a: Ask): Advice[] {
  const stuck = [...a.s.net.offers, ...a.s.tray].filter(
    (k) => !k.runnable && k.retired !== true && k.missing.length > 0,
  );
  for (const need of new Set(stuck.flatMap((k) => k.missing))) {
    const kind = partFor(need),
      help = kind && helpFor(a.s, kind, need),
      n = stuck.filter((k) => k.missing.includes(need)).length;
    if (help) {
      return [
        byPart(a, help, {
          id: `missing:${help.kind}`,
          weight: 'slow',
          cost: 0.4,
          head: n === 1 ? `A job needs ${need}` : `${n} jobs need ${need}`,
        }),
      ];
    }
  }
  return [];
}
