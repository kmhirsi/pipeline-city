// The key a click on the heap of client keys takes: the first waiting key the machine can run, else the first one (the port then says why
// it cannot take it). The room's heap and the tutorial both point at it. Pure.
import type { KeySnap } from '@/worker/game/game';

export const nextKey = <K extends Pick<KeySnap, 'runnable'>>(tray: readonly K[]): K | undefined =>
  tray.find((k) => k.runnable) ?? tray[0];

/** What a press on the heap means: the next key, or `tray` (the queue's card) with a key in the port or none to take. */
export function heapId(s: { tray: readonly Pick<KeySnap, 'id' | 'runnable'>[]; plugged: unknown } | null): string {
  const next = s && s.plugged === null ? nextKey(s.tray) : undefined;
  return next ? `key:${next.id}` : 'tray';
}
