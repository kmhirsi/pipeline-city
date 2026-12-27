// The desk's architect lamp and its light (`setDesk`).
import { mergeWithin } from '@/core/render/three/merge';
import { laptopOn } from '../laptop/plan';
import { lamp } from '../props3d';
import { LAPTOP_ROOM } from '../roomplan';
import type { Build } from './types';

/**
 * The architect lamp, and its light from the shade's mouth. (Every tier: its base, arms and joints in one draw, its shade's steel in another;
 * CITY-06. `pbr`: at Low its steel keeps High's reflection of the room, the blue rim the monitor's wash gives the shade's lip.)
 */
export function deskLamp({ room, R, g, ys, deskTop }: Build): void {
  const lx = g.lamp.x;
  const { head, mouth } = g.lamp,
    bend = laptopOn() ? LAPTOP_ROOM.elbow : { x: -1300, y: -4350 };
  room.lamp = lamp({ base: { x: lx, y: ys }, elbow: { x: lx + bend.x, y: ys + bend.y }, head, mouth, z: 2600 });
  mergeWithin(room.lamp.root, { twin: room.envTwin, pbr: true });
  R.add(room.lamp.root);
  const [mx, my, mz] = room.lamp.mouth;
  const ll = room.lampLight;
  ll.position.set(mx, my, mz);
  ll.target.position.set(mx + room.lamp.dir[0] * 4000, deskTop, mz + 2500);
  ll.castShadow = true;
  ll.shadow.mapSize.set(1024, 1024);
  ll.shadow.bias = -0.0005;
  ll.shadow.radius = 6;
  Object.assign(ll.shadow.camera, { near: 200, far: 90_000 });
  R.add(ll, ll.target);
}
