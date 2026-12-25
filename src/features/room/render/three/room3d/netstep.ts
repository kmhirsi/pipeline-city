// The room's network at a frame: the router on its shelf (or its empty place), its row of lights and its jacks', and the ISP's port with its lead.
import { LED_ON } from '@/features/board/render/three/router3d';
import { statusLevel } from '@/features/board/render/three/studiowall/router';
import { DARK, lightJack } from '@/features/network/render/jackleds';
import { setRouterStatus } from './fade';
import type { Shown } from './arrive';
import type { RoomFrame, RoomParts } from './types';

/** The router and the ISP's port at frame `f`; `shown`: whether the router's body shows, and the share of its lights (`arriveStep`). */
export function netStep(room: RoomParts, f: RoomFrame, shown: Pick<Shown, 'router' | 'status'>): void {
  room.routerBody.visible = shown.router;
  room.routerSpot.visible = !shown.router;
  if (f.router > 0) {
    room.routerBuild(f.router);
  }
  // (the jacks' lights follow the frames the link carries; no router stands, or no game: they are out)
  const net = f.router > 0 ? (f.net ?? DARK) : DARK;
  lightJack(room.routerLamps?.lan, net.lan);
  lightJack(room.routerLamps?.wan, net.wan);
  const fitted = { router: f.router > 0 ? f.router : null, isp: f.isp > 0 ? f.isp : null };
  room.isp.set(fitted);
  setRouterStatus(room, (shown.status * statusLevel(fitted)) / LED_ON);
}
