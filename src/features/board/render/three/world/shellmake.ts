// The build of a new board or case, a slice at a time (`shellbuild.ts`): the room when the case is another one, the machine, then their programs
// (`shelllinks.ts`).
import { effective } from '@/app/graphics';
import { roomGeo } from '@/features/room/render/shell/room';
import { Room3D } from '@/features/room/render/three/room3d';
import { Machine3D } from '../machine3d';
import { cheap } from './build';
import { freeRoom } from './oldroom';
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
  room.setKeys(s.tray, s.plugged);
  if (held.roomEnv) {
    room.setProbe(held.roomEnv.texture);
  }
  room.setShadows(g.shadows);
  room.setLights(g.lights, g.lightShadows > 0);
  room.blindK = held.room?.blindK ?? 0;
  cheap(c, room.root, true);
  return room;
}

/** The whole build. It ends early when it is dropped: what it has made is in `aside.b` then. */
export async function makeShell(c: Core, aside: Aside): Promise<void> {
  const { held, stage } = c,
    { b, s, slices } = aside;
  // (the click that asked for it has its frame first)
  await aside.turn();
  if (aside.off) {
    return;
  }
  b.room = b.whole ? await makeRoom(c, aside) : null;
  const room = b.room ?? held.room;
  const m = await Machine3D.make(s, roomGeo(), { q: stage.bakes, chips: b.chips, inRoom: true, ...slices });
  b.machine = m;
  const shown = held.machine;
  if (!m || !room || !shown) {
    return;
  }
  m.setLights(room.liveLights);
  cheap(c, m.root);
  if (await linkShell(stage, aside, { whole: b.whole, shown, next: m, room, fresh: b.room !== null })) {
    b.state = 'built';
  }
}
