/* oxlint-disable max-classes-per-file -- two small helpers of a moving part: its fade, its captive screws */
// What the moving parts of a server are made with (docs/render/rack.md "The movements"): a part that is carried away and fades, its captive screws.
import { InstancedMesh, Matrix4 } from 'three';
import type * as threeTypes from 'three';
import type * as casekitTypes from '../casekit3d';
import { PartFade } from '../partfade';
import { solidAt } from './moves';
import type * as movesTypes from './moves';
import { mm } from './plan';

/** A part of a server that moves: its root, all of it that moves by itself (its stand-ins hang there, `partlod.ts`), and its pose from 0 to 1. */
export interface Part {
  root: threeTypes.Group;
  anchors: readonly threeTypes.Object3D[];
  pose: (u: number) => void;
}
/** A part that an overlay can see through. */
export interface Clear extends Part {
  /** Draws it `a` solid (0 to 1) at every pose. */
  dim: (a: number) => void;
}

/** How solid some objects are drawn (`PartFade`): the copies of their materials live only while they are see-through. */
export class Solid {
  private fade: PartFade | null = null;

  constructor(private readonly objs: readonly threeTypes.Object3D[]) {}

  set(a: number): void {
    const shown = a > 0.001,
      clear = shown && a < 0.999;
    for (const o of this.objs) {
      o.visible = shown;
    }
    if (clear) {
      this.fade ??= new PartFade(this.objs);
      this.fade.set(a);
    } else {
      this.fade?.end();
      this.fade = null;
    }
  }
}

/** A part with the movement `m`: `place` sets it at a pose, and it fades at the end of its way. */
export function partOf<C extends string>(
  root: threeTypes.Group,
  m: movesTypes.Move<C>,
  o: { anchors?: readonly threeTypes.Object3D[]; fades?: readonly threeTypes.Object3D[]; place: (u: number) => void },
): Clear {
  const solid = new Solid(o.fades ?? [root]);
  let at = -1,
    dimmed = 1;
  return {
    root,
    dim: (a) => {
      if (a !== dimmed) {
        dimmed = a;
        solid.set(solidAt(m, Math.max(0, at)) * a);
      }
    },
    anchors: [root, ...(o.anchors ?? [])],
    pose: (u) => {
      if (u !== at) {
        at = u;
        o.place(u);
        solid.set(solidAt(m, u) * dimmed);
      }
    },
  };
}

const moved = new Matrix4();
/** How many turns a captive screw makes, and how far it comes up on its spring (mm). */
const TURNS = 3,
  UP = 3.2;

/** Screws that stay in their part: each turns and comes up by itself (0 in, 1 out). */
export class Captive {
  /** `root`: the screws as the PC's kit makes them (`screws`, `thumbscrews`), one copy a spot, their heads to +z. */
  constructor(
    private readonly spots: readonly casekitTypes.Spot[],
    readonly root: threeTypes.Group,
  ) {}

  set(i: number, k: number): void {
    const s = this.spots[i];
    if (!s) {
      return;
    }
    // (out: against the clock, seen from the head)
    const a = k * TURNS * 2 * Math.PI,
      up = mm(UP) * k;
    moved.makeRotationZ(a).setPosition(s.x, s.y, s.z + up);
    for (const o of this.root.children) {
      if (o instanceof InstancedMesh) {
        o.setMatrixAt(i, moved);
        o.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
