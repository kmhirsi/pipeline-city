// The key a click on the heap of client keys takes: the first waiting key the machine can run, else the first one (the port then says why
// it cannot take it). The room's heap and the tutorial both point at it. Pure.
import type { KeySnap } from '@/worker/game/game';

export const nextKey = <K extends Pick<KeySnap, 'runnable'>>(tray: readonly K[]): K | undefined =>
  tray.find((k) => k.runnable) ?? tray[0];
