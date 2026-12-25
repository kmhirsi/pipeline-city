// The way out of a room's memory (rebuild.ts): the room that a new one replaces, and a room the boot built that nobody needs.
import { freeWhenLinked } from '@/core/render/three/compile';
import { disposeTree } from '@/core/render/three/geometry';
import type { Room3D } from '@/features/room/render/three/room3d';
import { uncheap } from './build';
import type { Core } from './world';

/**
 * Frees a room that stands no more, or never stood. Its materials go once their programs have linked: one deleted while it links logs GL
 * warnings. The city is one for every room: it goes back to the window of the room that stands.
 */
export function freeRoom(c: Core, room: Room3D): void {
  const { held, stage } = c,
    { root } = room;
  uncheap(c, root);
  stage.scene.remove(root);
  room.dispose();
  if (held.room && held.room !== room) {
    held.room.window.add(held.room.outside.mesh);
  }
  freeWhenLinked(stage.renderer, root, {
    free: () => {
      disposeTree(root);
    },
  });
}

/** Takes the room that stands out of the scene and frees it. */
export function dropRoom(c: Core): void {
  if (c.held.room) {
    freeRoom(c, c.held.room);
  }
}

/** The steps that what a swap replaced stays: the new machine draws its art in them (the sheets come at its first live steps). */
const KEEP_STEPS = 8;

/** What a swap replaced goes a few steps after the swap: the new one has drawn by then, so no program that both use links twice. */
export function freeReplaced(c: Core): void {
  const { held } = c,
    old = held.replaced;
  if (!old) {
    return;
  }
  // (Low's shade on the new machine's sheets, while the old one still keeps their program)
  held.cheaps.get(held.machine?.root ?? c.stage.scene)?.sync();
  if (old.steps++ < KEEP_STEPS) {
    return;
  }
  held.replaced = null;
  old.machine?.dispose();
  if (old.room) {
    freeRoom(c, old.room);
  }
}

/** The room the boot built (`made`) if it is still the one for `key`; one for another key goes. */
export function madeFor<T extends { room: Room3D; key: string }>(made: T | null, key: string): T | null {
  if (!made || made.key === key) {
    return made;
  }
  made.room.dispose();
  disposeTree(made.room.root);
  return null;
}
