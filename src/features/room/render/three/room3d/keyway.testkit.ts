// The way of a finished key out of the port, for the tests of it (`keyway.test.ts`, `machine/portclear.test.ts`).
import { DESK_Y } from '@/features/board/render/layout/layout';
import { solidsOf } from '../usbkey/dims';
import { stageAt } from './flight';
import { onWay, portWay } from './keyway';
import { letterEnd } from './mailpath';
import { PORT_END } from './portkey';
import type { Form, KeyWay, Matrix4, Vector3 } from './types';

/** The way from the port to the letter that takes the key out. */
export const outWay = (): KeyWay => portWay(letterEnd(stageAt(-DESK_Y, true)), PORT_END, true);

/** Where a key is on a way, at `n` even steps. */
export const along = (w: KeyWay, n: number): Vector3[] => Array.from({ length: n + 1 }, (_, i) => onWay(w, i / n).p);

/** How near a key of this form, as it stands, comes to the nearest of `points`: to the boxes of its shape. */
export function nearestTo(points: readonly Vector3[], at: Matrix4, form: Form): number {
  const back = at.clone().invert();
  return Math.min(
    ...points.flatMap((q) => {
      const p = q.clone().applyMatrix4(back);
      return solidsOf(form).map((b) =>
        Math.hypot(
          Math.max(0, b.x0 - p.x, p.x - b.x1),
          Math.max(0, Math.abs(p.y) - b.z),
          Math.max(0, b.y0 + p.z, -p.z - b.y1),
        ),
      );
    }),
  );
}
