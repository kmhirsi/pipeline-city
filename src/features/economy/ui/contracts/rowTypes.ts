// A row of the Contracts page: a contract or an order that the player has taken. Types, and what both kinds use. Pure.

import type { ToSim } from '@/worker/protocol';
import type { Fact, Tone } from './facts';

/** What the button of a row does. */
export type RowAct =
  | { label: string; does: 'send'; send: readonly ToSim[] }
  | { label: string; does: 'visit'; machine: number }
  | { label: string; does: 'move' | 'cancel'; id: number }
  | { label: string; does: 'stop' };

export interface Row {
  key: string;
  /** The kind of job, for the picture. */
  kind: string;
  title: string;
  sub: string;
  state: { tone: Tone; text: string; cause: string };
  /** What it brought so far, and all of it; how far it is, 0 to 1; the time that is left. */
  got: string;
  all: string;
  progress: number;
  left: string;
  facts: readonly Fact[];
  act: RowAct;
  /** The button is the cure of a problem. */
  cures: boolean;
}

/** The part of a row that changes from second to second. */
export type State = Pick<Row, 'state' | 'act' | 'cures'>;

export const part = (n: number): number => Math.min(1, Math.max(0, n));
