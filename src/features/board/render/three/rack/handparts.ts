// What the hands on a server move (docs/render/rack.md "The hands"): what a person opens, the parts by their rows, and how fast each goes. Pure.
import { motionFor, motionSeconds } from '../buildmotion';
import { ARM, CADDY, FAN, GUIDE, HEATSINK, LID, PLATE, PROCESSOR, RISER, SLIDE, SUPPLY_MOVE } from './moves';
import { COUNTS } from './poses';
import type * as posesTypes from './poses';

type Step = posesTypes.Step;
/** What a person opens and shuts, in the order they open. */
export const OPENERS = ['slide', 'lid', 'riser', 'guide', 'arm'] as const satisfies readonly Step[];
export type Opener = (typeof OPENERS)[number];
/** What the game puts in and takes out, in the order they go in. */
export const ROWS = ['cpu', 'heatsink', 'dimm', 'card', 'fan', 'caddy', 'psu'] as const satisfies readonly Step[];
export type Row = (typeof ROWS)[number];
/** What is in each place, by any name that tells two apart; null: nothing. */
export type Fit = Readonly<Record<Row, readonly (string | null)[]>>;

const none = (n: number): (string | null)[] => Array.from({ length: n }, () => null);
export const emptyFit = (): Record<Row, (string | null)[]> => ({
  cpu: none(COUNTS.cpu),
  heatsink: none(COUNTS.heatsink),
  dimm: none(COUNTS.dimm),
  card: none(COUNTS.card),
  fan: none(COUNTS.fan),
  caddy: none(COUNTS.caddy),
  psu: none(COUNTS.psu),
});

/** How long each thing takes one way. */
export const SECONDS: Readonly<Record<Step, number>> = {
  slide: SLIDE.sec,
  arm: ARM.sec,
  lid: LID.sec,
  guide: GUIDE.sec,
  riser: RISER.sec,
  heatsink: HEATSINK.sec,
  plate: PLATE.sec,
  cpu: PROCESSOR.sec,
  fan: FAN.sec,
  caddy: CADDY.sec,
  psu: SUPPLY_MOVE.sec,
  dimm: motionSeconds(motionFor('ram')),
  card: motionSeconds(motionFor('nic')),
};

/** One thing that moves: a step and which one of its parts. */
export interface Piece {
  step: Step;
  k: number;
}
/** What the rack lets the hands do, and who puts another part on what is out of sight. */
export interface Place {
  /** The way out to the front is free: the rack stands at home. */
  front: boolean;
  /** A person can reach its rear. */
  rear: boolean;
  /** The part of this place is `what` now (it is out, nobody sees it). False: its model is not ready yet. */
  wear: (row: Row, k: number, what: string | null) => boolean;
}
/** What is plugged at its rear: the power cords, the lower supply's first, then the network cable. */
export const LEADS = [0, 1, 2] as const;
export type Leads = readonly [number, number, number];
export const isRow = (s: Step): s is Row => ROWS.some((r) => r === s),
  isOpener = (s: Step): s is Opener => OPENERS.some((o) => o === s);
/** An empty place of these keeps its carrier: the rails of a socket, the caddy of a bay. */
export const KEEPS: ReadonlySet<Step> = new Set<Step>(['cpu', 'caddy']);
/** Where a place rests with `what` in it. */
export const restOf = (row: Row, what: string | null): 0 | 1 => (what === null && !KEEPS.has(row) ? 1 : 0);

export const PARTS: readonly Piece[] = [
  ...ROWS.flatMap((step) => Array.from({ length: COUNTS[step] }, (_, k) => ({ step, k }))),
  ...Array.from({ length: COUNTS.plate }, (_, k) => ({ step: 'plate' as const, k })),
];
export const DOORS: readonly Piece[] = OPENERS.map((step) => ({ step, k: 0 }));
