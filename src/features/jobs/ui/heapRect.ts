// The heap of USB keys in the world: where it is on screen, and whether the pointer is on it.
import { useComputed } from '@preact/signals';
import { hover } from '@/app/hover';
import { snapshot } from '@/app/store';
import type { Rect } from '@/core/ui/place';
import { shownRect } from '@/features/board/ui/status/useFollow';
import { nextKey } from './nextKey';

/** The heap on screen. The world names it after the key a click takes, or `tray` when there is none to take. */
export function heapRect(): Rect | null {
  const next = nextKey(snapshot.peek()?.tray ?? []);
  return shownRect('tray') ?? (next ? shownRect(`key:${next.id}`) : null);
}

/** The pointer is on the heap in the world. */
export const useOnHeap = (): boolean =>
  useComputed(() => {
    const id = hover.value?.id ?? '';
    return id === 'tray' || snapshot.value?.tray.some((k) => id === `key:${k.id}`) === true;
  }).value;
