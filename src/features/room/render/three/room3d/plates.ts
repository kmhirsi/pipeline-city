// The plates low on the building's column, under the desk: the mains plate (a Swiss triple socket) and the ISP's port with its lead to the router. Both are
// the studio wall's models (`studiowall/`), at the room's places (`roomwall.ts`).
import { Group } from 'three';
import { mergeWithin } from '@/core/render/three/merge';
import { tag } from '@/core/render/three/pick';
import { roomLead, roomPlates } from '@/features/board/render/three/roomwall';
import { IspWall } from '@/features/board/render/three/studiowall/isp';
import { addMains } from '@/features/board/render/three/studiowall/still';
import type { Build, RoomEnv } from './types';

/** The mains plate: a socket each for the PC's cord, the monitor's and the power strip's (the plugs are the machine's and `striplead3d.ts`'s). */
function socketPlate({ room }: Build): Group {
  const socket = tag(new Group(), 'socket');
  addMains(socket, roomPlates());
  mergeWithin(socket, { twin: room.envTwin }); // (the plate and its holes in a few draws, every tier)
  return socket;
}

/** The mains plate and the ISP's port. The port, its label and its lead are built again when the plan or the router changes (`frameRoom`), and take the room's reflections then. */
export function buildPlates(b: Build): void {
  const { room, R } = b;
  room.isp = new IspWall(roomPlates(), {
    run: roomLead,
    built: (g) => {
      mergeWithin(g, { twin: room.envTwin });
      // (the first ones are built before the reflections' register: it takes the whole room then)
      (room.envs as RoomEnv | undefined)?.adopt(g);
    },
  });
  room.isp.root.name = 'isp port';
  tag(room.isp.face, 'wall');
  tag(room.isp.line, 'wall');
  room.isp.set({ router: null, isp: null });
  R.add(socketPlate(b), room.isp.root);
}
