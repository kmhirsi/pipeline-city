// What a press on the button of an advice does, and what takes it back.
import { signal } from '@preact/signals';
import { send } from '@/app/simLink';
import { lastError, snapshot } from '@/app/store';
import type { Snapshot, ToSim } from '@/worker/protocol';
import type { Advice } from './advice';
import { goThere } from './goThere';
import { takenBack } from './nextNow';

/** What was just done, for the line that says so and offers Undo; null: nothing, or it is over. */
export interface Done {
  id: string;
  text: string;
  undo: readonly ToSim[] | null;
}
export const done = signal<Done | null>(null);

const post = (list: readonly ToSim[]): void => {
  for (const m of list) {
    send(m);
  }
};

export function press({ id, fix }: Advice): void {
  if (!fix) {
    return;
  }
  if ('go' in fix.act) {
    done.value = null;
    goThere(fix.act.go);
    return;
  }
  lastError.value = null;
  post(fix.act.send);
  done.value = fix.done === undefined ? null : { id, text: fix.done, undo: fix.undo ?? null };
}

/** A part that still waits for the job at work is not in yet: it leaves the queue, and nothing has to come out. */
export function undoOf({ undo }: Done, s: Pick<Snapshot, 'pendingSwaps'> | null, machine: number): readonly ToSim[] {
  const isFit = undo?.some((m) => m.type === 'buyFit' || m.type === 'takeOut') === true;
  return isFit && s && s.pendingSwaps.length > 0 ? [{ type: 'cancelSwap', machine }] : (undo ?? []);
}

export function takeBack(d: Done, machine: number): void {
  post(undoOf(d, snapshot.peek(), machine));
  takenBack(d.id);
  done.value = null;
}
