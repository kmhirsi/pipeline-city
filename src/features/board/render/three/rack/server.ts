/* oxlint-disable import/max-dependencies -- a server puts all its parts together */
// A 2U server on its rails (docs/render/rack.md): its shell, its lid, and all that comes off it. Shut, it is its shell alone, in few draws: a part gets its own
// model when it first moves (`pose`), the inside when the lid first does. `show` gives it its state, `frame` lets time go by.
import { Group } from 'three';
import type * as threeTypes from 'three';
import type { CpuSpec } from '@/features/board/sim/specs';
import type * as closeupTypes from '../showcase/closeup';
import { cableArm } from './arm';
import { laid } from './boardkit';
import type * as cardspotTypes from './cardspot';
import { shellOf } from './chassis';
import { earScrews } from './front';
import { HotSwap } from './hotswap';
import { insideSteps } from './inside';
import type * as insideTypes from './inside';
import type * as kitTypes from './kit';
import { lidOf } from './lid';
import { SLIDE, moveAt } from './moves';
import type * as movingTypes from './moving';
import { Near, boxIn } from './near';
import type * as nearTypes from './near';
import { Overlay } from './overlay';
import type * as overlayTypes from './overlay';
import { mm } from './plan';
import type * as planTypes from './plan';
import { shutPose } from './poses';
import type * as posesTypes from './poses';
import { Spins } from './spin';
import { offState, runningState } from './state';
import type * as stateTypes from './state';
import { takePose } from './touches';
import type * as tiersTypes from './tiers';

/** The zoom (screen pixels per unit) from which a server builds its inside: it can be taken hold of. */
const REACH = 0.035;
/** How long a picture may spend on the inside of a server (ms): a step more than this ends it. */
const BUILD_MS = 4;

/** What a server is built with besides its chassis: its cards by the riser's slot, and what bakes its dies. */
export interface ServerFit {
  /** Where its ears stand in the rack's frame (mm). */
  rail?: number;
  cards?: readonly (cardspotTypes.ServerCard | null)[];
  /** The processors by socket, null for an empty one (`Server.wear` changes them). */
  cpus?: readonly (CpuSpec | null)[];
  /** Which tier of each other part is in each place (`tiers.ts`). */
  parts?: tiersTypes.ServerParts | undefined;
  /** The art of the dies: with it the cards, the sticks and the drives show their insides from near, as in the PC. */
  near?: closeupTypes.NearHost;
  /** Links the programs of what is built, before it draws (`near.ts`). */
  prepare?: nearTypes.Prepare;
}

export class Server {
  /** In the rack's frame: it slides along z. */
  readonly root = new Group();
  /** In board space: what draws over the board and changes on every picture (`serverdies.ts`). */
  readonly live = laid();
  /** What the lid covers; null until it is built: a little a picture once the camera has it in reach or it slides out (`frame`), or all of it when the lid moves first. */
  inside: insideTypes.Inside | null = null;
  /** Where each part is now. */
  readonly at: posesTypes.ServerPose = shutPose();
  /** How far out of the rack it is (mm). */
  way = 0;
  private readonly lidPart: movingTypes.Part;
  private readonly ears: ReturnType<typeof earScrews>;
  private readonly arm: ReturnType<typeof cableArm>;
  private readonly brackets: Group;
  private readonly swap: HotSwap;
  private cpus: readonly (CpuSpec | null)[];
  private readonly spins = new Spins();
  private overlay: Overlay | null = null;
  private state: stateTypes.ServerState = offState();
  private rail: number;
  private t = 0;
  private readonly reach: Near;
  private reached = false;
  private steps: Generator<void, insideTypes.Inside> | null = null;
  /** What the stand-ins do not know of yet: anchors under which something came or went. */
  private changed: threeTypes.Object3D[] = [];

  constructor(
    private readonly L: kitTypes.Looks,
    private readonly plan: planTypes.Chassis,
    private readonly fit: ServerFit = {},
  ) {
    const { shell, brackets } = shellOf(L, plan, fit.cards ?? []);
    this.root.name = 'server';
    this.rail = fit.rail ?? 0;
    this.cpus = fit.cpus ?? [];
    this.live.name = 'server live';
    this.brackets = brackets;
    this.lidPart = lidOf(L, plan.d);
    this.ears = earScrews(L);
    this.arm = cableArm(L, plan);
    this.root.add(shell, this.lidPart.root, this.ears.root, this.arm.root, brackets, this.live);
    this.swap = new HotSwap(this.root, L, { d: plan.d, near: fit.near, parts: fit.parts });
    this.pose({});
    this.show(this.state);
    this.reach = new Near(this.root, boxIn(this.root, shell), REACH);
  }

  /** How far out of the rack it is, of its whole way (0 to 1): the gear's leads follow it. */
  get out(): number {
    return this.way / this.plan.pull;
  }

  /** The zoom at the processor that the camera is nearest to (`CpuDie.zoom`). */
  get zoom(): number {
    return Math.max(0, ...(this.inside?.dies.map((d) => d.zoom) ?? []));
  }

  /** The processors in its sockets (null: an empty one). */
  wear(cpus: readonly (CpuSpec | null)[]): void {
    this.cpus = cpus;
    this.inside?.wear(cpus);
  }

  get lid(): Group {
    return this.lidPart.root;
  }

  /** What turns or changes by itself: it stays out of the stand-ins. */
  get rotors(): readonly threeTypes.Object3D[] {
    return [
      this.live,
      ...this.swap.rotors,
      ...(this.overlay ? [this.overlay.root] : []),
      ...(this.inside?.rotors ?? []),
    ];
  }

  /** What moves by itself, for the stand-ins. */
  get anchors(): threeTypes.Object3D[] {
    return [
      this.root,
      this.arm.root,
      ...this.arm.anchors,
      this.swap.faces.root,
      ...[this.lidPart, ...this.swap.parts].flatMap((p) => p?.anchors ?? []),
      ...(this.inside?.anchors ?? []),
    ];
  }

  /** The anchors under which something came or went since this was last asked. */
  renewed(): readonly threeTypes.Object3D[] {
    const { changed } = this;
    this.changed = [];
    return changed;
  }

  /** Moves the parts named in `to` (`poses.ts` has the order: 0 in place, 1 open or out), leaves the rest. Returns whether something was built for it. */
  pose(to: Partial<posesTypes.ServerPose>): boolean {
    const at = takePose(this.at, to),
      { ears, way } = moveAt(SLIDE, at.slide);
    this.way = this.plan.pull * way;
    this.root.position.z = mm(this.rail + this.way);
    this.ears.set(0, ears);
    this.ears.set(1, ears);
    this.arm.pose(this.way, at.arm);
    this.lidPart.pose(at.lid);
    const built = [
        this.swap.drives(at.caddy),
        this.swap.power(at.psu),
        at.lid > 0 && this.build(Infinity),
        this.swap.open(at),
      ].includes(true),
      bare = this.inside?.shown === false && at.lid > 0;
    if (this.inside) {
      this.changed.push(...this.inside.pose(at));
      // (the cards have brackets of their own)
      this.brackets.visible = !this.inside.shown;
    }
    if (this.overlay) {
      this.overlay.root.visible = at.lid > 0;
    }
    if (this.swap.faces.moved()) {
      this.changed.push(this.swap.faces.root);
    }
    this.swap.lights.follow();
    return built || bare;
  }

  /** Its ears at `at` (mm) in the frame it hangs in, `out` of the rack (0 to 1). */
  slide(at: number, out: number): void {
    this.rail = at;
    this.pose({ slide: out });
  }

  /** Its lid off, or on. Returns whether something was built for it. */
  open(lidOff: boolean): boolean {
    return this.pose({ lid: Number(lidOff) });
  }

  /** Builds the inside for `ms` more milliseconds. Returns whether it is done now, and was not before. */
  private build(ms: number): boolean {
    if (this.inside) {
      return false;
    }
    this.steps ??= this.buildSteps();
    const run = this.steps,
      until = performance.now() + ms;
    let step = run.next();
    while (step.done !== true && performance.now() < until) {
      step = run.next();
    }
    if (step.done !== true) {
      return false;
    }
    this.inside = step.value;
    this.steps = null;
    this.root.add(...this.inside.roots);
    this.inside.wear(this.cpus);
    this.fit.prepare?.(this.inside.roots);
    this.swap.lights.fansAt(this.inside.parts.fan.map((f) => f.lamp));
    return true;
  }

  private *buildSteps(): Generator<void, insideTypes.Inside> {
    const inside = yield* insideSteps(
      {
        chassis: this.plan,
        cards: this.fit.cards ?? [],
        parts: this.fit.parts ?? {},
        near: this.fit.near,
        prepare: this.fit.prepare,
        made: ({ kind, k, root, anchors }) => {
          this.changed.push(...anchors);
          this.overlay?.add({ kind, k, root, gain: 0.8 });
        },
      },
      this.L,
    );
    yield;
    this.swap.cage();
    for (const k of [0, 1] as const) {
      yield;
      this.swap.supply(k);
    }
    return inside;
  }

  /** The server's state: its lights and its overlay now, its fans from the next `frame` on. An overlay draws over a server whose lid is off. Returns whether something was built for it. */
  show(state: stateTypes.ServerState): boolean {
    this.state = state;
    this.swap.lights.set(state, this.t);
    const first = state.overlay !== 'none' && this.inside !== null && !this.overlay;
    if (first && this.inside) {
      this.overlay = new Overlay(this.plan, this.glows(this.inside));
      this.root.add(this.overlay.root);
    }
    this.overlay?.set(state);
    // (the guide would hide what an overlay shows)
    this.inside?.veil(state.overlay === 'none' ? 1 : 0);
    return first;
  }

  /** What glows in an overlay. */
  private glows({ parts: { heatsink, cpu, memory, riser } }: insideTypes.Inside): overlayTypes.Glows[] {
    return [
      ...heatsink.map((p, k): overlayTypes.Glows => ({ kind: 'cpu', k, root: p.root, gain: 0.42 })),
      ...cpu.map((p, k): overlayTypes.Glows => ({ kind: 'cpu', k, root: p.shell, gain: 1 })),
      ...memory.glows().map(({ k, root }): overlayTypes.Glows => ({ kind: 'memory', k, root, gain: 0.8 })),
      ...riser.cards.flatMap((c, k): overlayTypes.Glows[] => (c ? [{ kind: 'card', k, root: c.root, gain: 0.8 }] : [])),
      ...([0, 1] as const).map((k): overlayTypes.Glows => ({
        kind: 'supply',
        k,
        root: this.swap.supply(k).body,
        gain: 0.32,
      })),
    ];
  }

  /** What changes with the camera; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    this.swap.see(cam, H);
    this.reached ||= this.reach.see({ cam, H });
    this.changed.push(...(this.inside?.see({ cam, H }) ?? []));
    this.overlay?.see(cam, H);
  }

  /** At the time `t` (seconds), at work or off: a view without a game. */
  run(t: number, on: boolean): void {
    this.show(on ? runningState() : offState());
    this.frame(Math.max(0, t - this.t));
  }

  /** `dt` seconds of the game go by: the fans run up or down, the lights of what works flicker. Returns whether the inside was finished in it. */
  frame(dt: number): boolean {
    this.t += dt;
    this.overlay?.frame(dt);
    this.swap.lights.set(this.state, this.t);
    this.spins.step(dt, this.state, { inside: this.inside, supplies: this.swap.supplies });
    if ((this.reached || this.at.slide > 0) && this.build(BUILD_MS)) {
      this.inside?.pose(this.at);
      return true;
    }
    return false;
  }
}
