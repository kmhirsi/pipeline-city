// The way of a finished key out of the port, for the tests of it (`keyway.test.ts`, `machine/portclear.test.ts`).
import { DESK_Y } from '@/features/board/render/layout/layout';
import { stageAt } from './flight';
import { onWay, portWay } from './keyway';
import { letterEnd } from './mailpath';
import { PORT_END } from './portkey';
import type { KeyWay, Vector3 } from './types';

/** The way from the port to the letter that takes the key out. */
export const outWay = (): KeyWay => portWay(letterEnd(stageAt(-DESK_Y, true)), PORT_END, true);

/** Where a key is on a way, at `n` even steps. */
export const along = (w: KeyWay, n: number): Vector3[] => Array.from({ length: n + 1 }, (_, i) => onWay(w, i / n).p);
