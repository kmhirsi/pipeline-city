/* oxlint-disable import/max-dependencies -- joins what lives in the servers: the dies, their art, the overlays */
// What lives in the servers of the racks (docs/render/rack.md "The dies"): the art of their dies, the programs of what they build later, and the processors of
// the server in view at work. One for all the racks; it goes with the last of them. A part of the racks' own chunk (`rackmodels.ts`).
import { workMs } from '@/app/boot';
import type { Snapshot } from '@/worker/protocol';
import { builtinTheme } from '@/core/render/theme';
import { BakeQueue } from '@/core/render/three/artlod';
import { ArtSet } from '../artset3d';
import type * as chips3dTypes from '../chips3d';
import { RackOverlays } from '../rack/lens/overlays';
import type * as nearTypes from '../rack/near';
import type { Server } from '../rack/server';
import type * as serverfitTypes from '../rack/serverfit';
import { ServerDies } from '../rack/serverdies';
import { RackPrograms } from './rackprograms';

/** The server whose processors are seen at work, and its snapshot. */
export interface Seen {
  server: Server;
  s: Snapshot | null;
}
/** The dies' replay in this frame, and how much of it the preset draws. */
export interface LifeStep extends chips3dTypes.FrameStep {
  level: chips3dTypes.Chips3D['live'];
}

export class RackLife {
  /** What each server is built with. */
  readonly fit: serverfitTypes.ServerFit;
  readonly overlays = new RackOverlays();
  private readonly bakes = new BakeQueue();
  private readonly art = new ArtSet(this.bakes);
  private readonly programs: RackPrograms;
  private live: { server: Server; dies: ServerDies } | null = null;

  constructor(draw: ConstructorParameters<typeof RackPrograms>[0]) {
    this.programs = new RackPrograms(draw);
    this.fit = { near: { art: this.art, T: builtinTheme() }, prepare: this.programs.prepare };
  }

  /** Is all the art drawn, and has all that was built its programs? */
  get idle(): boolean {
    return this.bakes.size === 0 && this.programs.idle;
  }

  /** The zoom at the processor in view, for the game's pace (0: none is near). */
  get zoom(): number {
    return this.live?.server.zoom ?? 0;
  }

  /** The id of the part of a die of the server in view under the screen point; null: none is there. */
  hitAt(...at: Parameters<chips3dTypes.Chips3D['hitAt']>): string | null {
    return this.live?.dies.chips.hitAt(...at) ?? null;
  }

  /** Per frame, after the racks' own (`Rack.see`). `seen`: null while no server in the picture is the one in view. */
  frame({ cam, H }: nearTypes.View, seen: Seen | null, step: LifeStep): void {
    if (this.live && this.live.server !== seen?.server) {
      this.live.dies.dispose();
      this.live = null;
    }
    if (seen) {
      this.live ??= { server: seen.server, dies: new ServerDies(seen.server) };
      const { dies } = this.live;
      dies.chips.live = step.level;
      dies.show(seen.s);
      dies.frame({ cam, H }, step);
    }
    this.art.look(cam, H, step.dpr);
    this.bakes.run(workMs(6));
    this.programs.step();
  }

  dispose(): void {
    this.live?.dies.dispose();
    this.live = null;
    this.overlays.dispose();
    this.art.dispose();
  }
}
