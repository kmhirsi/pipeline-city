// What the machine's next patch builds, made ahead a little each frame (`Machine3D.prepare`), as the game does (`world/ahead.ts`): while the parts play
// their way out, or just before a new one goes in. The patch then builds nothing.
import { lowDetail } from '@/core/render/three/detail';
import { roomGeo } from '@/features/room/render/shell/room';
import type { Snapshot } from '@/worker/protocol';
import type { Machine3D } from '../machine3d';
import { linkAhead } from '../world/links';
import type { Stage } from '../world/stage';

/** What it takes of a frame (ms): with a part that moves, and with none. */
const BESIDE = 4,
  ALONE = 8;

type Draw = Pick<Stage, 'renderer' | 'camera' | 'scene'>;

function* steps(draw: Draw, m: Machine3D, build: Generator<void>): Generator<void> {
  yield* build;
  // (Low draws cheaper materials, made once the parts stand: the ones here are not what it draws)
  if (!lowDetail()) {
    yield* linkAhead(draw, m.prepared);
  }
}

export class PatchAhead {
  /** The snapshot whose patch is made, or is on its way. */
  private of: Snapshot | null = null;
  private run: Generator<void> | null = null;
  private heard: (() => void) | null = null;

  /** The patch of `m` to the snapshot `s` is made from now on, in place of the one before. */
  start(draw: Draw, m: Machine3D, s: Snapshot): void {
    if (this.of === s) {
      return;
    }
    this.drop();
    const build = m.prepare(s, roomGeo());
    this.of = s;
    this.run = build && steps(draw, m, build);
  }

  /** One frame of it, with a part that moves or with none. */
  step(moves: boolean): void {
    const end = performance.now() + (moves ? BESIDE : ALONE);
    while (this.run && performance.now() < end) {
      if (this.run.next().done === true) {
        this.stop();
      }
    }
  }

  /** Resolves once it is made (at once with none on its way). */
  async made(): Promise<void> {
    if (this.run) {
      await new Promise<void>((resolve) => {
        this.heard = resolve;
      });
    }
  }

  /** The machine has changed, or goes: what was made for it as it stood is of no use. */
  drop(): void {
    this.of = null;
    this.stop();
  }

  private stop(): void {
    this.run = null;
    this.heard?.();
    this.heard = null;
  }
}
