// The rows of the USB heap's list: the keys the machine can run in the order they came, then the ones it cannot run with the reason. Pure.
import { fmtMoney } from '@/core/ui/logic';
import type { KeySnap, Snapshot } from '@/worker/game/game';
import { nextKey } from './nextKey';

export interface KeyRow {
  id: number;
  name: string;
  /** The time left, "Late", or what the machine lacks. */
  note: string;
  late: boolean;
  pay: string;
  /** The machine cannot run it: the row is dim and takes no click. */
  blocked: boolean;
  /** It goes into the port next: the player's pick, or the one a click on the heap takes. */
  next: boolean;
}

/** `0:48`, `12:05`. */
export function clockText(ticks: number): string {
  const t = Math.max(0, Math.round(ticks));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function noteOf(k: KeySnap, now: number): string {
  if (!k.runnable) {
    return `Needs ${k.missing.join(' and ')}`;
  }
  return k.late ? 'Late' : clockText(k.deadlineTick - now);
}

/** `held`: the key the player picked while another one is in the port. */
export function keyRows(s: Pick<Snapshot, 'tray' | 'baseTick'>, held: number | null): KeyRow[] {
  const next = held ?? nextKey(s.tray)?.id;
  return [...s.tray.filter((k) => k.runnable), ...s.tray.filter((k) => !k.runnable)].map((k) => ({
    id: k.id,
    name: k.label,
    note: noteOf(k, s.baseTick),
    late: k.runnable && k.late,
    pay: fmtMoney(k.payoutEstimate),
    blocked: !k.runnable,
    next: k.runnable && k.id === next,
  }));
}

/** The line over the rows: why nothing can go in, or what a click does while the port is taken. Null: the rows say it all. */
export function keyNote(s: Pick<Snapshot, 'tray' | 'plugged'>): string | null {
  if (!s.tray.some((k) => k.runnable)) {
    return 'This PC cannot run these keys.';
  }
  return s.plugged ? `${s.plugged.label} is in the port. Your pick goes next.` : null;
}
