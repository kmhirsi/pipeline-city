// How close the camera goes for one part to have the view for itself. Pure.
import { Box3, Vector3 } from 'three';
import type { Rect } from '@/core/ui/place';

/** The share of the free area the part takes: well over the one at which its card shows alone (`perfLevel.ts`). */
const FILL = 0.75;

/** The zoom (client px for a unit of the world) that brings the boxes to `FILL` of the area; none for no box. */
export function partZoom(boxes: readonly Box3[], free: Rect): { zoom?: number } {
  const all = new Box3();
  for (const b of boxes) {
    all.union(b);
  }
  if (all.isEmpty()) {
    return {};
  }
  const { x, y } = all.getSize(new Vector3());
  return { zoom: FILL * Math.min(free.w / Math.max(1, x), free.h / Math.max(1, y)) };
}
