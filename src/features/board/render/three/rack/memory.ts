/* oxlint-disable import/max-dependencies -- the PC's own sockets, sticks and motion, each from its own file */
// A server's memory (docs/render/rack.md "Inside a server"), in board space: the PC's own sockets and sticks (`ram3d.ts`), moved by the PC's own motion for a stick
// (`buildmotion.ts`: the latches press out, then the stick comes up and is carried away). The sticks at rest are copies of one, a set for each processor; a stick that
// moves, or that the camera comes near to, has a model of its own.
import { Box3, Group, Matrix4, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import type * as geometryTypes from '@/core/render/three/geometry';
import { allOfKind } from '@/features/board/sim/specs';
import type * as specsTypes from '@/features/board/sim/specs';
import { DIMM_H } from '../../layout/layout';
import { latchOpen, motionFor, motionSeconds, poseAt, solidAt } from '../buildmotion';
import { turnLatches } from '../partlatch';
import { dimmSlot, ramStick } from '../ram3d';
import { stickNear } from '../showcase/closeup';
import type * as closeupTypes from '../showcase/closeup';
import { TOP_Z } from './boardkit';
import { Copies } from './copies';
import { settled } from './kit';
import { Solid } from './moving';
import type * as movingTypes from './moving';
import { Near } from './near';
import type * as nearTypes from './near';
import { mm } from './plan';
import { DIMMS, SINK } from './serverplan';

/** The stick by its `visual`; with none the plain one with its error correction chip. */
const stickOf = (visual = 'dimm-ecc'): specsTypes.RamSpec =>
  must(
    allOfKind('ram').find((s) => s.visual === visual),
    "the server's stick",
  );
const MOTION = motionFor('ram');
/** The zoom from which a stick has its own model: before its chips show their dies. */
const NEAR = 0.9;
/** The sticks of one processor, and how high one stands over the board (mm). */
const SET = 4,
  TALL = 34;

/** The socket `k`'s rect on the board (units), as the PC's layout gives its own. */
export const dimmRect = (k: number): geometryTypes.RectLike => ({
  x: mm(DIMMS[k] ?? 0) - 85,
  y: mm(SINK.y) - DIMM_H / 2,
  w: 170,
  h: DIMM_H,
});

/** The stick `k` with its latches. `visual`: which stick. `near`: its chips show their dies from near. */
function stick(k: number, visual?: string, near?: closeupTypes.NearHost): movingTypes.Part {
  const r = dimmRect(k),
    root = new Group(),
    { latches } = dimmSlot(r, false),
    spec = stickOf(visual),
    body = near ? stickNear(near, spec, r) : settled(ramStick(spec.visual, r, { ecc: true, label: spec.name }).root),
    levers: threeTypes.Object3D[] = [...latches.children].map((p) => settled(p));
  root.name = `server memory ${k}`;
  root.add(body, latches);
  const solid = new Solid([body]),
    whole = motionSeconds(MOTION);
  let at = -1;
  return {
    root,
    anchors: [body, ...levers],
    pose: (u) => {
      if (u === at) {
        return;
      }
      at = u;
      const s = u * whole;
      body.position.set(...poseAt(MOTION, s).offset);
      turnLatches(levers, latchOpen(MOTION, s, 'out'));
      solid.set(solidAt(MOTION, s));
    },
  };
}

/** Sticks of one kind at the processor `c`, by their numbers: one set of copies. */
interface StickSet {
  c: number;
  ks: number[];
  visual: string | undefined;
}
/** The sticks in sets: one for each processor, and one more for each other kind of stick it has. */
function setsOf(visuals: readonly (string | undefined)[] = []): StickSet[] {
  const sets: StickSet[] = [];
  for (const k of DIMMS.keys()) {
    const c = Math.floor(k / SET),
      visual = visuals[k],
      mine = sets.find((s) => s.c === c && s.visual === visual);
    if (mine) {
      mine.ks.push(k);
    } else {
      sets.push({ c, ks: [k], visual });
    }
  }
  return sets;
}

/** What the memory is built with: which stick is in each socket (`tiers.ts`), the art of its dies, and who hears of a model that is new. */
interface MemoryFit {
  visuals?: readonly (string | undefined)[] | undefined;
  near?: closeupTypes.NearHost | undefined;
  prepare?: nearTypes.Prepare | undefined;
  made: (part: movingTypes.Part, k: number) => void;
}

export class Memory {
  /** In board space. */
  readonly root = new Group();
  /** The sticks at rest, by set. */
  rows: readonly Copies[] = [];
  private sets: readonly StickSet[] = [];
  /** One finished stick of each kind, for the copies. */
  private readonly models = new Map<string | undefined, threeTypes.Object3D>();
  private readonly own: (movingTypes.Part | null)[] = DIMMS.map(() => null);
  private readonly nears: readonly Near[];
  private at: readonly number[] = DIMMS.map(() => 0);
  /** The models that may not draw yet (`Prepare`). */
  private readonly waits = new Map<number, () => boolean>();

  constructor(private readonly o: MemoryFit) {
    this.lay();
    this.nears = DIMMS.map((_, k) => {
      const { x, y, w, h } = dimmRect(k),
        low = new Vector3(x, -y - h, TOP_Z),
        high = new Vector3(x + w, -y, TOP_Z + mm(TALL));
      return new Near(this.root, new Box3(low, high), NEAR);
    });
    this.root.name = 'server memory';
  }

  /** The sets of copies, as the sticks are now. */
  private lay(): void {
    for (const r of this.rows) {
      r.dispose();
    }
    this.sets = setsOf(this.o.visuals);
    this.rows = this.sets.map(({ c, ks, visual }) => {
      const from = DIMMS[0] ?? 0,
        model = this.models.get(visual) ?? settled(stick(0, visual).root),
        spots = ks.map((k) => new Matrix4().makeTranslation(mm((DIMMS[k] ?? 0) - from), 0, 0));
      this.models.set(visual, model);
      return new Copies(`server memory of ${c}`, model, spots);
    });
    this.root.add(...this.rows.map((r) => r.root));
  }

  /** Another stick is in the socket `k` (`visuals` says which): the sets are laid again. */
  wear(k: number): void {
    this.own[k]?.root.removeFromParent();
    this.own[k] = null;
    this.waits.delete(k);
    this.lay();
    this.pose(this.at);
  }

  get parts(): readonly movingTypes.Part[] {
    return this.own.filter((p) => p !== null);
  }

  /** What an overlay lights: the sets at rest, and the sticks with a model of their own, each by the number of a stick. */
  glows(): { k: number; root: threeTypes.Object3D }[] {
    return [
      ...this.rows.map((r, i) => ({ k: this.sets[i]?.ks[0] ?? 0, root: r.root })),
      ...this.own.flatMap((p, k) => (p ? [{ k, root: p.root }] : [])),
    ];
  }

  /** The sticks at their poses. */
  pose(at: readonly number[]): void {
    this.at = at;
    for (const k of DIMMS.keys()) {
      this.set(k);
    }
  }

  /** Its own model for each stick near the camera: one new model a picture. */
  see(view: nearTypes.View): void {
    let spare = 1;
    if (this.o.near) {
      for (const [k, n] of this.nears.entries()) {
        const was = n.on;
        if (n.see(view) !== was || this.waits.has(k)) {
          if (n.on && !this.own[k] && spare-- <= 0) {
            n.on = false;
          }
          this.set(k);
        }
      }
    }
  }

  /** The stick `k` as one of the copies, or as its own model. */
  private set(k: number): void {
    const u = this.at[k] ?? 0,
      wanted = u > 0 || this.nears[k]?.on === true;
    let part = this.own[k];
    if (wanted && !part) {
      part = stick(k, this.o.visuals?.[k], this.o.near);
      this.own[k] = part;
      this.root.add(part.root);
      this.o.made(part, k);
      this.waits.set(k, this.o.prepare?.([part.root]) ?? ((): boolean => true));
    }
    if (this.waits.get(k)?.() === true) {
      this.waits.delete(k);
    }
    // (one that moves has no time to wait)
    const apart = wanted && (u > 0 || !this.waits.has(k));
    if (part) {
      part.root.visible = apart;
      part.pose(u);
    }
    for (const [i, { ks }] of this.sets.entries()) {
      const n = ks.indexOf(k);
      if (n !== -1) {
        this.rows[i]?.show(n, !apart);
      }
    }
  }
}

/** The sockets' bodies, which stand still. */
export const memorySockets = (): threeTypes.Object3D[] => DIMMS.map((_, k) => dimmSlot(dimmRect(k), false).housing);
