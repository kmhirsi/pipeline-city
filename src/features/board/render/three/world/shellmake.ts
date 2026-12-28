// The build of a new board or case, a slice at a time (`shellbuild.ts`): the room when the case is another one, the machine, then their programs
// (`shelllinks.ts`).
import { effective } from '@/app/graphics';
import { roomGeo } from '@/features/room/render/shell/room';
import { Room3D } from '@/features/room/render/three/room3d';
import { Machine3D } from '../machine3d';
import { cheap } from './build';
import { freeRoom } from './oldroom';
import { DESK_PC, spotFor } from './places';
import type { Aside } from './shellaside';
import { linkShell } from './shelllinks';
import type { Core } from './world';

/** The new room, as it will stand: its keys, its shadows, its lights, and the old room's light until its own probe is taken. */
async function makeRoom(c: Core, aside: Aside): Promise<Room3D> {
  const { held, stage } = c,
    { s } = aside,
    g = effective.peek();
  const room = await Room3D.make(stage.studio, aside.roomTurn, { slice: aside.roomTurn });
  aside.back();
  await room.ready;
  if (aside.off) {
    freeRoom(c, room);
    throw new Error('the swap is off');
  }
  aside.enter();
  room.setKeys(s?.tray ?? [], s?.plugged ?? null);
  if (held.roomEnv) {
    room.setProbe(held.roomEnv.texture);
  }
  room.setShadows(g.shadows);
  room.setLights(g.lights, g.lightShadows > 0);
  cheap(c, room.root, true);
  return room;
}

/** The new machine, with no room round it yet. */
async function makeMachine({ held, stage }: Core, aside: Aside, focus: number): Promise<void> {
  const { b, s, slices } = aside;
  aside.enter();
  const spot = spotFor(held, focus);
  b.machine = await Machine3D.make(s, roomGeo(), { q: stage.bakes, chips: b.chips, inRoom: true, spot, ...slices });
  aside.back();
}

/**
 * The room and the machine, in turns: neither reads the other, and the room waits for its workers part of the time (`SHADING`). Both have ended
 * when this does, whatever way, so nothing is made after a build that failed.
 */
async function makeBoth(c: Core, aside: Aside, focus: number): Promise<void> {
  const { b } = aside,
    room = async (): Promise<void> => {
      b.room = await makeRoom(c, aside);
      aside.back();
    };
  const parts = [...(b.newRoom ? [room()] : []), makeMachine(c, aside, focus)];
  await Promise.allSettled(parts);
  await Promise.all(parts); // (throws the first failure)
}

/** The whole build. It ends early when it is dropped: what it has made is in `aside.b` then. `plays`: does the machine that stands play its way out? */
export async function makeShell(c: Core, aside: Aside, plays = true): Promise<void> {
  const { held, stage } = c,
    { b } = aside;
  // (the click that asked for it has its frame first)
  await aside.turn();
  if (aside.off) {
    return;
  }
  await makeBoth(c, aside, plays ? held.focus : DESK_PC); // (a game starts at the desk's PC)
  aside.enter();
  const room = b.room ?? held.room,
    { machine: m } = b,
    shown = held.machine;
  if (!m || !room || !shown) {
    return;
  }
  m.setLights(room.liveLights);
  cheap(c, m.root);
  const swap = { whole: b.whole, shown: plays ? shown : null, next: m, room, fresh: b.room !== null };
  if (await linkShell(stage, aside, swap)) {
    b.state = 'built';
  }
}
