// A new board or case as it is built beside the machine that stands (`shellbuild.ts`), and the layout meanwhile. The layout is one for the page: it
// points at the new tiers only while a slice of the build runs, and the frames between read the shown machine's.
import type { Program } from '@/core/render/three/compile';
import type { Room3D } from '@/features/room/render/three/room3d';
import type { Snapshot } from '@/worker/protocol';
import { LAYOUT_CASE, LAYOUT_TIER, setLayoutTier } from '../../layout/layout';
import type { ChipQueue } from '../chipqueue';
import type { Machine3D } from '../machine3d';
import { roomAt } from './build';
import { turn } from './consts';
import type { ComingPc } from './pcs';
import type { Core } from './world';

/** A new board or case on its way: the room (null: the one that stands) and the machine, what the dies hear of it, and its programs. */
export interface ShellBuild {
  readonly key: string;
  /** The machine's key: another part fitted meanwhile makes another build. */
  readonly mk: string;
  readonly whole: boolean;
  /** Does the room come new too: is it the desk PC's case? */
  readonly newRoom: boolean;
  readonly chips: ChipQueue;
  room: Room3D | null;
  machine: Machine3D | null;
  programs: Program[];
  state: 'builds' | 'built' | 'failed' | 'dropped';
}

/** The page has a turn after this many ms of a build. */
const BUDGET = 12;
/** The room's step that reads no layout and waits for its workers (`buildRoom`): the shown machine's layout stands all through it. */
const SHADING = 'Shading the corners';

/** The build `b` for the snapshot `s`: the new tiers' layout in its slices (`enter`), the shown machine's between them (`back`). `B`: what is built, a swap of the shell or a whole PC (`pcbuild.ts`). */
export class Aside<
  B extends { state: ShellBuild['state'] | ComingPc['state'] } = ShellBuild,
  S extends Snapshot | null = Snapshot | null,
> {
  /** The layout that stands between the slices, in a slice; null between them. */
  private was: { tier: number; caseTier: number } | null = null;
  private readonly at: ReturnType<typeof roomAt>;
  private shading = false;

  constructor(
    private readonly c: Core,
    readonly b: B,
    readonly s: S,
  ) {
    this.at = roomAt(s);
  }

  /** Is the build off (`dropBuild`)? It leaves the layout alone from then on: another machine may stand. */
  get off(): boolean {
    return this.b.state === 'dropped';
  }

  /** How the machine's build and the links run in slices (`sliced`). */
  readonly slices = {
    slice: async (): Promise<void> => this.turn(),
    budget: BUDGET,
    stop: (): boolean => this.off,
  };

  enter(): void {
    if (!this.off) {
      this.was ??= { tier: LAYOUT_TIER, caseTier: LAYOUT_CASE };
      setLayoutTier(this.at.tier, this.at.caseTier);
    }
  }

  back(): void {
    if (this.off) {
      return;
    }
    if (this.was) {
      setLayoutTier(this.was.tier, this.was.caseTier);
      this.was = null;
    }
    // (the city is one for every room: the new room's window took it as it was built)
    const { room } = this.c.held;
    if (room && room.outside.mesh.parent !== room.window) {
      room.window.add(room.outside.mesh);
    }
  }

  /** The page's turn: a task of its own. */
  readonly turn = async (): Promise<void> => {
    this.back();
    await turn();
    this.enter();
  };

  /** The same, for the room's build, which ends by an error only. `label`: its step that comes next; the machine builds on between them. */
  readonly roomTurn = async (label?: string): Promise<void> => {
    this.shading = label === undefined ? this.shading : label === SHADING;
    this.back();
    await turn();
    if (this.off) {
      throw new Error('the swap is off');
    }
    if (!this.shading) {
      this.enter();
    }
  };
}
