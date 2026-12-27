// What of a server can be open or out, and the order in which a person does it (docs/render/rack.md "The poses", "The order"). Pure data: the model takes a pose
// from here, and the simulator can take the same order to refuse a step and to say why.
import type { Chassis } from './plan';

/** Each part from 0 (shut, or in its place) to 1 (open, or out). A part that is carried away is not there at 1. */
export interface ServerPose {
  /** On its rails, out of the rack. */
  slide: number;
  /** The cable arm behind the server, swung aside. */
  arm: number;
  lid: number;
  guide: number;
  /** The riser, up out of the board with its cards. */
  riser: number;
  /** By the slot of the riser (`risers.ts`). */
  card: number[];
  /** By socket. */
  heatsink: number[];
  plate: number[];
  cpu: number[];
  /** Four for the first processor, then four for the second, west to east. */
  dimm: number[];
  /** West to east. */
  fan: number[];
  caddy: number[];
  /** The lower one, the upper one. */
  psu: number[];
}
/** A step a person takes: a part of the server that opens or comes out. */
export type Step = keyof ServerPose;

export const COUNTS = { card: 3, heatsink: 2, plate: 2, cpu: 2, dimm: 8, fan: 5, caddy: 16, psu: 2 } as const;

const none = (n: number): number[] => Array.from({ length: n }, () => 0);
/** A server shut in its rack. */
export const shutPose = (): ServerPose => ({
  slide: 0,
  arm: 0,
  lid: 0,
  guide: 0,
  riser: 0,
  card: none(COUNTS.card),
  heatsink: none(COUNTS.heatsink),
  plate: none(COUNTS.plate),
  cpu: none(COUNTS.cpu),
  dimm: none(COUNTS.dimm),
  fan: none(COUNTS.fan),
  caddy: none(COUNTS.caddy),
  psu: none(COUNTS.psu),
});

/** What a step asks for: what must be out of its way first, and whether it may be done while the server runs (a hot-swap part, or no part at all). */
interface Rule {
  after: readonly Step[];
  live: boolean;
}
/**
 * The order: the rails, the lid, the air guide, the heatsink with its screws, the load plate, the processor. A step's own needs name only the step before it; the
 * steps before that follow from the table. The short server differs in two (`needsOf`): its card lies over the air guide, so the riser goes first; its cable arm folds
 * beside the supplies, so a supply comes out past it.
 */
export const STEPS: Readonly<Record<Step, Rule>> = {
  slide: { after: [], live: true },
  arm: { after: [], live: true },
  lid: { after: ['slide'], live: true },
  fan: { after: ['lid'], live: true },
  riser: { after: ['lid'], live: false },
  card: { after: ['riser'], live: false },
  guide: { after: ['lid'], live: false },
  dimm: { after: ['guide'], live: false },
  heatsink: { after: ['guide'], live: false },
  plate: { after: ['heatsink'], live: false },
  cpu: { after: ['plate'], live: false },
  caddy: { after: [], live: true },
  psu: { after: ['arm'], live: true },
};
/** The heatsink's screws come out in this order (the numbers printed by them, from the last one back), across the corners, so that the plate stays level. They go in from 1 to 4. */
export const SINK_UNDO = [4, 3, 2, 1] as const;

/** The steps right before `step` in this chassis. */
function needsOf(step: Step, { d }: Pick<Chassis, 'd'>): readonly Step[] {
  const short = d < 500;
  if (short && step === 'psu') {
    return [];
  }
  return short && step === 'guide' ? [...STEPS.guide.after, 'riser'] : STEPS[step].after;
}

/** All the steps that come before `step`, in the order a person takes them. */
export function stepsBefore(step: Step, chassis: Pick<Chassis, 'd'>): Step[] {
  const out: Step[] = [];
  for (const need of needsOf(step, chassis)) {
    for (const s of [...stepsBefore(need, chassis), need]) {
      if (!out.includes(s)) {
        out.push(s);
      }
    }
  }
  return out;
}

/** Does nothing of it stand off its place: each part in it, or not there at all? An empty place counts as at rest. */
export const isStill = ({ slide, arm, lid, guide, riser, caddy, plate, ...parts }: ServerPose): boolean =>
  [slide, arm, lid, guide, riser, ...caddy, ...plate].every((u) => u === 0) &&
  Object.values(parts)
    .flat()
    .every((u) => u === 0 || u === 1);

/** How far a part is open: `k` picks one of several (a heatsink's own plate, a plate's own processor). */
function openOf(pose: ServerPose, step: Step, k = 0): number {
  const at = pose[step];
  return typeof at === 'number' ? at : (at[k] ?? 0);
}

/** What is still in the way of the step (`k`: which one of its parts) in this pose. Empty: it can be done. */
export const inTheWay = (pose: ServerPose, step: Step, at: { k?: number; chassis: Pick<Chassis, 'd'> }): Step[] =>
  stepsBefore(step, at.chassis).filter((s) => openOf(pose, s, at.k) < 1);

const steps = [
  'slide',
  'arm',
  'lid',
  'guide',
  'riser',
  'card',
  'heatsink',
  'plate',
  'cpu',
  'dimm',
  'fan',
  'caddy',
  'psu',
] as const satisfies readonly Step[];
/** What must go back before the step can be undone (the lid does not shut over a guide that is out). Each names a part that needs `step` and is not in its place. */
export const heldOpen = (pose: ServerPose, step: Step, chassis: Pick<Chassis, 'd'>): Step[] =>
  steps.filter((s) => {
    const at = pose[s];
    return stepsBefore(s, chassis).includes(step) && (typeof at === 'number' ? at > 0 : at.some((v) => v > 0));
  });
