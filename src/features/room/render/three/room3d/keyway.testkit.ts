// The way of a finished key out of the port, for the tests of it (`keyway.test.ts`, `machine/portclear.test.ts`).
import { DESK_Y } from '@/features/board/render/layout/layout';
import { stageAt } from './flight';
import { onWay, portWay } from './keyway';
import { letterEnd } from './mailpath';
import { PORT_END } from './portkey';
import { TAIL_MIN, TIP } from '../usbkey/dims';
import type { KeyWay, Vector3 } from './types';

/** The way from the port to the letter that takes the key out. */
export const outWay = (): KeyWay => portWay(letterEnd(stageAt(-DESK_Y, true)), PORT_END, true);

/** Where a key is on a way, at `n` even steps. */
export const along = (w: KeyWay, n: number): Vector3[] => Array.from({ length: n + 1 }, (_, i) => onWay(w, i / n).p);

/** The nearest a key at `p`, which lies along x near the port, comes with its middle line to the points of a cable. */
export const gap = (p: Vector3, points: readonly Vector3[]): number =>
  Math.min(...points.map((q) => Math.hypot(Math.max(0, q.x - p.x - TIP, p.x + TAIL_MIN - q.x), q.y - p.y, q.z - p.z)));
