// A PC with no OS, step by step: a drive, memory for it, then the OS (docs/UI.md "The next step"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { ramShort } from '@/features/tutorial/ui/tutorialQueries';
import type { Snapshot } from '@/worker/protocol';
import { shortName } from '../../shop/pickerText';
import type { LadderStep } from '../../shop/pickerTypes';
import { nameOf, shareOf } from './advice';
import type * as advice from './advice';
import { fitFix } from './fitFix';
import { partNow } from './partNext';

type Ask = advice.Ask;
type Advice = advice.Advice;

const isMemory = ({ specId }: LadderStep): boolean => getSpec(specId)?.kind === 'ram';

/** More memory, when the first OS does not start with what is there; null: it is enough, or the player cannot have more. */
function osMemory(s: Snapshot): LadderStep | null {
  return ramShort(s) ? partNow(s, 'ram') : null;
}

/** A PC with no OS runs one key at a time, and no jobs from the network: a drive, memory for it, then the OS. */
export function noOs(a: Ask): Advice[] {
  const { s } = a,
    online = s.net.router !== null || a.machines.length > 1;
  if (s.os !== null || !(online || s.tray.length > 1)) {
    return [];
  }
  const drive = s.storage.length === 0 ? partNow(s, 'storage') : null,
    os = s.storage.length === 0 ? null : (partNow(s, 'os') ?? osMemory(s)),
    part = drive ?? os,
    does = drive ? 'is the drive that an OS needs' : 'takes the jobs one after the other';
  return part
    ? [
        {
          id: 'no-os',
          weight: online ? 'unready' : 'slow',
          cost: shareOf(a),
          machine: a.view,
          head: `${nameOf(a)} has no OS`,
          why: `It takes one key at a time. The ${shortName(part.name)} ${part === os && isMemory(part) ? 'is the memory that an OS needs' : does}.`,
          fix: fitFix(s, part, a.view),
        },
      ]
    : [];
}
