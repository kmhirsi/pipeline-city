// On the building's column and by it: the clock over the router on its shelf, the router and its empty place (the plates: `buildPlates`).
// The client keys lie in a heap on the desk (`heap.ts`).
import { MeshStandardMaterial } from 'three';
import { rectBox, softBox } from '@/core/render/three/geometry';
import { tag, unseen } from '@/core/render/three/pick';
import { ROUTER_SPOT, SHELF_Y } from '@/features/board/render/layout/layout';
import { DigitalClock } from '../props3d';
import { CLOCK_Y, PIER } from '../roomplan';
import { buildHeap } from './heap';
import { makeRouter } from './router';
import type { Build } from './types';

/** The router's shelf, the router on it, and its empty place: an unseen box a router dragged from the inventory lands on (`router`), there while no router stands. */
function routerShelf({ room, R, dark }: Build): void {
  const shelf = softBox({ x: ROUTER_SPOT.x - 300, y: SHELF_Y, w: ROUTER_SPOT.w + 600, h: 140 }, 0, 1700, dark, 30);
  shelf.name = 'router shelf';
  R.add(shelf);
  const router = makeRouter(room);
  R.add(router);
  room.routerBody = router;
  const spot = new MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
  room.routerSpot = tag(rectBox(ROUTER_SPOT, 300, 1400, spot), 'router');
  R.add(unseen(room.routerSpot));
  // (the LAN lead is the machine's: a cable with a plug to move, `Machine3D.buildRoomCords`)
}

/** On the building's column: the clock over the router on its shelf; the key heap on the desk. */
export function buildColumn(b: Build): void {
  const { room, R, g } = b;
  room.clock = new DigitalClock({ ...g.clock, x: (PIER.x0 + PIER.x1) / 2 - g.clock.w / 2, y: CLOCK_Y });
  R.add(room.clock.root);
  buildHeap(b);
  routerShelf(b);
}
