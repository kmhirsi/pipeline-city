/* oxlint-disable import/max-dependencies -- a server puts all its parts together */
// A 2U server on its rails (docs/render/rack.md): its shell, its lid, and all that comes off it. Shut, it is its shell alone, in few draws: a part gets its own
// model when it first moves (`pose`), the inside when the lid first does. `show` gives it its state, `frame` lets time go by.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { FanMotor } from '@/core/render/fanmotor';
import type * as closeupTypes from '../showcase/closeup';
import { cableArm } from './arm';
import type * as cardspotTypes from './cardspot';
import { shellOf } from './chassis';
import { earScrews } from './front';
import { HotSwap } from './hotswap';
import { serverInside } from './inside';
import type * as insideTypes from './inside';
import type * as kitTypes from './kit';
import { lidOf } from './lid';
import { SLIDE, moveAt } from './moves';
import type * as movingTypes from './moving';
import { Overlay } from './overlay';
import type * as overlayTypes from './overlay';
import { mm } from './plan';
import type * as planTypes from './plan';
import { COUNTS, shutPose } from './poses';
import type * as posesTypes from './poses';
import { offState, runningState } from './state';
import type * as stateTypes from './state';
import type * as tiersTypes from './tiers';

/** The fans at full speed (radians a second). */
const SPIN = 38;

/** What a server is built with besides its chassis: its cards by the riser's slot, and what bakes its dies. */
export interface ServerFit {
  /** Where its ears stand in the rack's frame (mm). */
  rail?: number;
  cards?: readonly (cardspotTypes.ServerCard | null)[];
  /** Which tier of each part is in each place (`tiers.ts`). */
  parts?: tiersTypes.ServerParts | undefined;
  /** The art of the dies: with it the cards, the sticks and the drives show their insides from near, as in the PC. */
  near?: closeupTypes.NearHost;
}

/** The parts of the inside that come in a row. */
const ROWS = ['heatsink', 'plate', 'cpu', 'dimm', 'fan'] as const;

export class Server {
  /** In the rack's frame: it slides along z. */
  readonly root = new Group();
  /** What the lid covers; null until it first moves. */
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
  private readonly motors = Array.from({ length: COUNTS.fan }, () => new FanMotor());
  private overlay: Overlay | null = null;
  private state: stateTypes.ServerState = offState();
  private rail: number;
  private t = 0;

  constructor(
    private readonly L: kitTypes.Looks,
    private readonly plan: planTypes.Chassis,
    private readonly fit: ServerFit = {},
  ) {
    const { shell, brackets } = shellOf(L, plan, fit.cards ?? []);
    this.root.name = 'server';
    this.rail = fit.rail ?? 0;
    this.brackets = brackets;
    this.lidPart = lidOf(L, plan.d);
    this.ears = earScrews(L);
    this.arm = cableArm(L, plan);
    this.root.add(shell, this.lidPart.root, this.ears.root, this.arm.root, brackets);
    this.swap = new HotSwap(this.root, L, { d: plan.d, near: fit.near, parts: fit.parts });
    this.pose({});
    this.show(this.state);
  }

  /** How far out of the rack it is, of its whole way (0 to 1): the gear's leads follow it. */
  get out(): number {
    return this.way / this.plan.pull;
  }

  get lid(): Group {
    return this.lidPart.root;
  }

  /** What turns or changes by itself: it stays out of the stand-ins. */
  get rotors(): readonly threeTypes.Object3D[] {
    const { inside } = this;
    return [
      ...this.swap.rotors,
      ...(this.overlay ? [this.overlay.root] : []),
      ...(inside?.fan.flatMap((f) => (f.counter ? [f.rotor, f.counter] : [f.rotor])) ?? []),
      ...(inside?.riser.cards.flatMap((c) => c?.spins.map((s) => s.rotor) ?? []) ?? []),
    ];
  }

  /** What moves by itself, for the stand-ins. */
  get anchors(): threeTypes.Object3D[] {
    const { inside } = this,
      under = inside ? [inside.guide, inside.riser, ...ROWS.flatMap((name) => inside[name])] : [];
    return [
      this.root,
      this.arm.root,
      ...this.arm.anchors,
      ...(inside ? [inside.shell, ...inside.roots] : []),
      ...[this.lidPart, ...this.swap.parts, ...under].flatMap((p) => p?.anchors ?? []),
    ];
  }

  /**
   * Moves the parts named in `to` (`poses.ts`: 0 in place, 1 open or out) and leaves the rest. Any order: the caller keeps to `poses.ts`' own. Returns whether
   * something was built for it.
   */
  pose(to: Partial<posesTypes.ServerPose>): boolean {
    Object.assign(this.at, to);
    const { at } = this,
      { ears, way } = moveAt(SLIDE, at.slide);
    this.way = this.plan.pull * way;
    this.root.position.z = mm(this.rail + this.way);
    this.ears.set(0, ears);
    this.ears.set(1, ears);
    this.arm.pose(this.way, at.arm);
    this.lidPart.pose(at.lid);
    const built = [this.swap.drives(at.caddy), this.swap.power(at.psu), this.poseInside()].includes(true);
    this.swap.lights.follow();
    return built;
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

  /** The inside, built now. */
  private build(): insideTypes.Inside {
    const { cards = [], near, parts } = this.fit,
      inside = serverInside({ chassis: this.plan, cards, near, parts }, this.L);
    this.swap.cage();
    this.swap.supply(0);
    this.swap.supply(1);
    this.brackets.visible = false;
    this.root.add(inside.shell, ...inside.roots);
    return inside;
  }

  private poseInside(): boolean {
    const { at } = this,
      first = at.lid > 0 && !this.inside;
    if (first) {
      this.inside = this.build();
    }
    const { inside } = this;
    if (!inside) {
      return false;
    }
    for (const g of [inside.shell, ...inside.roots, ...(this.overlay ? [this.overlay.root] : [])]) {
      g.visible = at.lid > 0;
    }
    inside.guide.pose(at.guide);
    inside.riser.pose(at.riser);
    for (const [k, c] of inside.riser.cards.entries()) {
      c?.pose(at.card[k] ?? 0);
    }
    for (const name of ROWS) {
      for (const [k, p] of inside[name].entries()) {
        p.pose(at[name][k] ?? 0);
      }
    }
    return first;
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
    this.inside?.guide.dim(state.overlay === 'none' ? 1 : 0);
    return first;
  }

  /** What glows in an overlay. */
  private glows({ heatsink, cpu, dimm, riser }: insideTypes.Inside): overlayTypes.Glows[] {
    return [
      ...heatsink.map((p, k): overlayTypes.Glows => ({ kind: 'cpu', k, root: p.root, gain: 0.42 })),
      ...cpu.map((p, k): overlayTypes.Glows => ({ kind: 'cpu', k, root: p.root, gain: 1 })),
      ...dimm.map((p, k): overlayTypes.Glows => ({ kind: 'memory', k, root: p.root, gain: 0.8 })),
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
    this.overlay?.see(cam, H);
  }

  /** The server at the time `t` (seconds), at work or off: for a view without a game. */
  run(t: number, on: boolean): void {
    this.show(on ? runningState() : offState());
    this.frame(Math.max(0, t - this.t));
  }

  /** `dt` seconds of the game go by: the fans run up or down, the lights of what works flicker. */
  frame(dt: number): void {
    this.t += dt;
    this.overlay?.frame(dt);
    this.swap.lights.set(this.state, this.t);
    for (const [k, m] of this.motors.entries()) {
      const f = this.state.fans[k],
        speed = m.step(dt, this.state.power === 'on' && f?.failed === false ? f.speed * SPIN : 0),
        fan = this.inside?.fan[k];
      if (fan) {
        fan.rotor.rotation.z -= speed * dt;
      }
      if (fan?.counter) {
        fan.counter.rotation.z += speed * 0.86 * dt;
      }
    }
    for (const [k, s] of this.swap.supplies.entries()) {
      if (s && this.state.supplies[k]?.live === true) {
        s.rotor.rotation.z -= SPIN * 0.7 * dt;
      }
    }
    if (this.state.power === 'on') {
      for (const s of this.inside?.riser.cards.flatMap((c) => c?.spins ?? []) ?? []) {
        s.rotor.rotation.z -= SPIN * 0.6 * dt;
      }
    }
  }
}
