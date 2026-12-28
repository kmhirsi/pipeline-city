// Which part NEXT names (docs/UI.md "The next step"): the one that the limit asks for, what the machine needs before it, or, while the player cannot have it, a part
// on sale that earns clearly more now. Pure: no DOM, no signals.

import { getSpec } from '@/features/board/sim/specs';
import type { Snapshot } from '@/worker/protocol';
import { carrierOf } from '../../shop/choice/fit';
import { ladderFor, nextUpgrade } from '../../shop/pickerLadder';
import type { LadderStep, PickerKind } from '../../shop/pickerTypes';

/** The next part of a kind for the machine in view: the one the level lets in, else the first locked one. */
export function partOf(s: Snapshot, kind: PickerKind): LadderStep | undefined {
  const ladder = ladderFor(s, kind);
  return nextUpgrade(ladder.filter((r) => r.state !== 'level' && r.state !== 'locked')) ?? nextUpgrade(ladder);
}

/** A part to name, in the words of the line. */
export interface Named {
  kind: PickerKind;
  part: LadderStep;
  /** "Get a faster drive". */
  label: string;
  why: string;
}

const OPEN: ReadonlySet<LadderStep['state']> = new Set(['ready', 'poor']);
const isOpen = (part: LadderStep | undefined): part is LadderStep => part !== undefined && OPEN.has(part.state);

const CARRIERS = {
  board: { label: 'Get a better board', why: 'the next part does not run on this one' },
  psu: { label: 'Get a bigger power supply', why: 'the next part needs more power' },
} as const;

/** What the machine needs before the part works in it, or null: it works as it is. */
export function firstFor(s: Snapshot, part: LadderStep): Named | null {
  const kind = isOpen(part) ? carrierOf(s, part.specId) : null,
    need = kind && partOf(s, kind);
  if (!kind || !need) {
    return null;
  }
  // (a bigger supply can need a bigger board)
  return firstFor(s, need) ?? { kind, part: need, ...CARRIERS[kind] };
}

/** The lowest tier of a kind in the machine; undefined: it has none. */
function lowest(s: Snapshot, kind: PickerKind): number | undefined {
  const tiers = s.devices.filter((d) => d.kind === kind && !d.burnt).map((d) => getSpec(d.spec)?.tier ?? 0);
  return tiers.length === 0 ? undefined : Math.min(...tiers);
}

type Side = Omit<Named, 'part'> & {
  /** The machine as it is gains clearly from the part. */
  helps: (s: Snapshot) => boolean;
};

const NVME = 2;
const isDual = (specId: string): boolean => {
  const spec = getSpec(specId);
  return spec?.kind === 'cpu' && (spec.cores ?? 1) > 1;
};
/** OS 1 uses the first core alone, so the shop names no dual core before OS 2. */
const wastesCores = (s: Snapshot): boolean =>
  s.os?.tier === 1 && ladderFor(s, 'cpu').some((r) => isOpen(r) && isDual(r.specId));

/** The parts that earn clearly more beside a processor that must wait, the best for its price first (measured: GAME.md "While the next CPU waits"). */
const SIDES: readonly Side[] = [
  {
    kind: 'ram',
    label: 'Add faster memory',
    why: 'the CPU waits for the slow one',
    helps: (s) => lowest(s, 'ram') === 0,
  },
  {
    kind: 'storage',
    label: 'Get a faster drive',
    why: 'the OS waits for the drive you have',
    helps: (s) => s.os !== null && (lowest(s, 'storage') ?? NVME) < NVME,
  },
  {
    kind: 'helper',
    label: 'Add a cache module',
    why: 'the CPU waits less for the memory',
    helps: (s) => lowest(s, 'helper') === undefined,
  },
  { kind: 'os', label: 'Get a better OS', why: 'with a dual core CPU it runs two jobs at once', helps: wastesCores },
];

/** A part on sale that earns clearly more now, or null: nothing in the shop helps. `below`: it must cost less than this. */
export function besideNow(s: Snapshot, below: number): Named | null {
  for (const { kind, label, why, helps } of SIDES) {
    const part = helps(s) ? partOf(s, kind) : undefined,
      // (a used part is no step: it wears out before it has paid)
      good = isOpen(part) && getSpec(part.specId)?.used === undefined && carrierOf(s, part.specId) !== 'board';
    if (good && (part.price ?? 0) < below) {
      return { kind, part, label, why };
    }
  }
  return null;
}
