// Which part the adviser names (docs/UI.md "The next step"): one that is open at the player's level, works in the machine in view, and that the player can pay now, or
// has already. Nothing else is ever named. Pure: no DOM, no signals.

import { getSpec } from '@/features/board/sim/specs';
import type { Snapshot } from '@/worker/protocol';
import { carrierOf } from '../../shop/choice/fit';
import { upHere } from '../../shop/choice/nextPart';
import { ladderFor } from '../../shop/pickerLadder';
import { shortName } from '../../shop/pickerText';
import type { LadderStep, PickerKind } from '../../shop/pickerTypes';
import { stepsTo } from './carrier';
import { goesIn, HAVE, tierOf } from './goesIn';
import { ramOf } from './ramFor';

const queued = (s: Snapshot, specId: string): boolean =>
  s.pendingSwaps.some((p) => s.inventory.find((i) => i.id === p.invId)?.spec === specId);

const isUp = (s: Snapshot, kind: PickerKind, part: LadderStep): boolean => {
  const tiers = s.devices.filter((d) => d.kind === kind && !d.burnt).map((d) => getSpec(d.spec)?.tier ?? 0);
  return tiers.length === 0 || part.tier >= Math.max(...tiers);
};

/** The better part of a kind that the player can have now, or null. */
export function partNow(s: Snapshot, kind: PickerKind): LadderStep | null {
  const part = upHere(
    s,
    ladderFor(s, kind).filter((r) => HAVE.has(r.state) && goesIn(s, r)),
  );
  return part && part.state !== 'installed' && !queued(s, part.specId) && isUp(s, kind, part) ? part : null;
}

/** A part to name, in the words of the line. */
export interface Named {
  kind: PickerKind;
  part: LadderStep;
  /** What it does, after its name: "The Tiny-S" + "makes each job shorter". */
  does: string;
}

const DOES: Partial<Record<PickerKind, string>> = {
  cpu: 'makes each job shorter',
  ram: 'answers the processor faster',
  storage: 'answers the OS faster',
  gpu: 'does the graphics jobs faster',
  npu: 'does the AI jobs faster',
  helper: 'makes the processor wait less for the memory',
  os: 'keeps more jobs in line',
  isp: 'brings the files in faster',
  router: 'lets more clients in at a time',
  nic: 'moves the files faster',
  psu: 'gives the parts enough power',
  tpm: 'lets the PC do secure jobs',
};

export const named = (kind: PickerKind, part: LadderStep | null, does = DOES[kind] ?? 'helps'): Named | null =>
  part && { kind, part, does };

/** What the machine needs before the next part of a kind works in it: a case for the board, a board or a supply. Only when the money is there for all of it. */
function firstFor(s: Snapshot, kind: PickerKind): Named | null {
  if (kind === 'os' && s.storage.length === 0) {
    return named('storage', partNow(s, 'storage'), 'is the drive that an OS needs');
  }
  const next = ladderFor(s, kind).filter((r) => r.state === 'ready' && getSpec(r.specId)?.used === undefined),
    now = s.devices.filter((d) => d.kind === kind && !d.burnt).map((d) => tierOf(d.spec)),
    [want] = next.filter((r) => now.length === 0 || r.tier > Math.max(...now)).toSorted((a, b) => a.tier - b.tier),
    carrier = want && carrierOf(s, want.specId),
    steps = want && carrier ? stepsTo(s, carrier, want.specId) : [],
    price = steps.reduce((sum, x) => sum + (x.part.state === 'crate' ? 0 : (x.part.price ?? 0)), want?.price ?? 0),
    [first] = steps;
  return want && first && price <= s.money
    ? named(first.kind, first.part, `lets the ${shortName(want.name)} work in this PC`)
    : null;
}

const RAM_NEED = /^(?<kib>\d+)K of RAM/u;

/** The part that helps with a limit of this kind, or what must come before it. `need`: what a job lacks, in the words of the job. Null: the player can do nothing with parts of this kind now. */
export function helpFor(s: Snapshot, kind: PickerKind, need?: string): Named | null {
  if (need === undefined) {
    return named(kind, partNow(s, kind)) ?? firstFor(s, kind);
  }
  const ram = RAM_NEED.exec(need)?.groups?.['kib'];
  return ram === undefined
    ? (named(kind, partNow(s, kind), 'is what it needs') ?? firstFor(s, kind))
    : named(kind, ramOf(s, Number(ram)), 'gives enough memory');
}
