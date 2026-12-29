// What the "Set up" sheet shows (../../OS.md "The Set up sheet"). Types.
import type { SetUpAsk, SetUpOrder } from '@/features/os/sim/setupOrder';

/** The thing to set up on the machine in view: a drive or an OS of Parts (`slotId`: the player put it there), or a drive that is in this place already. */
export type SetupThing = { invId: string; slotId?: string | undefined } | { slotId: string };

/** What the player needs beside the thing itself. */
export interface Need {
  ok: boolean;
  /** "Memory". */
  name: string;
  text: string;
}

/** A line of figures, before and after. */
export interface Change {
  name: string;
  from: number;
  to: number;
  /** In K, or a plain number. */
  unit: 'K' | '';
}

export interface Choice {
  id: string;
  name: string;
  text: string;
  /** Why this one cannot be had, or null. */
  why: string | null;
  order: SetUpOrder;
  after: Change[];
  /** What happens to the things of the player. */
  keeps: string[];
  /** What the restart does between "Switch off" and "Start". */
  steps: string[];
  /** The jobs that wait go back to the line (the OS that keeps them goes), and are not on the drive any more. */
  returnsJobs: boolean;
}

export interface Setup {
  title: string;
  /** What it does for the player, or null. */
  gain: string | null;
  question: string;
  choices: Choice[];
  /** The id of the choice that is filled in; null: none of them can be had. */
  suggested: string | null;
  needs: Need[];
  parts: NonNullable<SetUpAsk['parts']>;
  buy: NonNullable<SetUpAsk['buy']>;
  /** What the parts to buy cost. */
  price: number;
  /** A server that runs takes it as it is. */
  live: boolean;
}

/** The work that the restart meets. */
export interface Work {
  running: string[];
  waiting: number;
}
