// The second PC's lines (`benchline.ts`) stand in the room while two PCs or more do, at the layout of the PC on the desk.
import { disposeTree } from '@/core/render/three/geometry';
import type { RoomEnv } from '@/features/room/render/three/roomenv';
import { benchLine } from '../benchline';
import type * as benchlineTypes from '../benchline';
import { routerTier } from '../studiowall3d';
import type { Held } from './held';
import { atDesk, deskFocused } from './pcs';

/** The lines as they stand: the room they are in, and what they were built for. */
export interface Lines {
  line: benchlineTypes.BenchLine;
  room: NonNullable<Held['room']>;
  key: string;
}

/** The lines that stand, or null when they are not for `key` in the room `room` any more: then they go (with their room, when that one went). */
function stillFor(had: Lines | null, room: Held['room'], key: string | null): Lines | null {
  if (!had || (had.room === room && had.key === key)) {
    return had;
  }
  if (had.room === room) {
    room.root.remove(had.line.root);
    disposeTree(had.line.root);
  }
  return null;
}

/** The lines follow the two PCs: they come with the second one, and the switch box shows which has the monitor. While that PC links its programs they are there, unseen, to link theirs. */
export function linesFollow(held: Held): void {
  const { room } = held,
    stand = held.others.length > 0 || !deskFocused(held),
    two = stand || ['links', 'built'].includes(held.coming?.state ?? ''),
    router = routerTier(held.snap?.net?.router?.id);
  const key = two ? `${held.roomKey}|${router}` : null;
  held.lines = stillFor(held.lines, room, key);
  if (!room || key === null) {
    return;
  }
  if (!held.lines) {
    const line = atDesk(held, () => benchLine(router));
    room.root.add(line.root);
    (room.envs as RoomEnv | undefined)?.adopt(line.root);
    held.lines = { line, room, key };
  }
  held.lines.line.root.visible = stand;
  held.lines.line.show(deskFocused(held) ? 0 : 1);
}
