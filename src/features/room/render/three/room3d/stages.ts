/* oxlint-disable import/max-dependencies -- the stages call every builder of the room, each in its own module */
// The room's build in stages (`buildRoom`): the shell with its window and bench, and the desk with the column's things and the light.
import { deskHolders } from '@/features/board/render/three/deskholds3d';
import { buildBackWall, setsOf } from '../backwall/backwall';
import { buildBench } from './bench';
import { buildColumn } from './column';
import { deskBase } from './desk';
import { lightRig } from './lighting';
import { buildPlates } from './plates';
import { buildFloor, buildSkirting, buildWalls, rackWall } from './shell';
import { setDesk } from './tabletop';
import { buildWindow } from './window';
import type { Build, Texture } from './types';

/** The walls, the skirting, the floor, the window and the bench; a `yield` where the page may have its turn. */
export function* buildShell(b: Build): Generator<undefined> {
  buildWalls(b);
  buildSkirting(b);
  yield;
  buildFloor(b);
  yield;
  buildWindow(b);
  yield;
  buildBench(b);
}

/** The desk and what stands on it, the column's things and the plates, and the light (`env`: the reflections' first), in steps too. */
export function* buildDesk(b: Build, env: Texture | null): Generator<undefined> {
  const base = deskBase(b);
  yield;
  setDesk(b, base);
  b.R.add(deskHolders());
  yield;
  buildColumn(b);
  yield;
  buildPlates(b);
  yield;
  const { racks, wallLamp, rackLamp } = b.room;
  buildBackWall(racks, wallLamp.root);
  racks.board.add(...rackWall(b));
  wallLamp.light.visible = false;
  rackLamp.light.visible = false;
  rackLamp.root.name = 'rack downlight';
  b.R.add(...setsOf(racks), racks.cut, rackLamp.root);
  lightRig(b, env);
}
