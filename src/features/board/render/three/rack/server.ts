/* oxlint-disable import/max-dependencies -- a server puts all its parts together */
// A 2U server on its rails (docs/render/rack.md): its shell, its lid, and all that comes off it. Shut, it is its shell alone, in few draws: a part gets its own
// model when it first moves (`pose`), the inside when the lid first does. `show` gives it its state, `frame` lets time go by.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { FanMotor } from '@/core/render/fanmotor';
import type * as driveinnerTypes from '../driveinner3d';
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
import { mm } from './plan';
import type * as planTypes from './plan';
import { COUNTS, shutPose } from './poses';
import type * as posesTypes from './poses';
import type * as riserTypes from './riser';
import { offState, runningState } from './state';
import type * as stateTypes from './state';

/** The fans at full speed (radians a second). */
const SPIN = 38;

/** What a server is built with besides its chassis: its cards by the riser's slot, and how the machine builds a card or a drive that shows its dies. */
export interface ServerFit {
  /** Where its ears stand in the rack's frame (mm). */
  rail?: number;
  cards?: readonly (cardspotTypes.ServerCard | null)[];
  make?: riserTypes.MakeCard;
  drives?: driveinnerTypes.DriveHost;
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
  private state: stateTypes.ServerState = offState();
  private t = 0;

  constructor(
    private readonly L: kitTypes.Looks,
    private readonly plan: planTypes.Chassis,
    private readonly fit: ServerFit = {},
  ) {
    const { shell, brackets } = shellOf(L, plan, fit.cards ?? []);
    this.root.name = 'server';
    this.brackets = brackets;
    this.lidPart = lidOf(L, plan.d);
    this.ears = earScrews(L);
    this.arm = cableArm(L, plan);
    this.root.add(shell, this.lidPart.root, this.ears.root, this.arm.root, brackets);
    this.swap = new HotSwap(this.root, L, { d: plan.d, host: fit.drives });
    this.pose({});
    this.show(this.state);
  }

  get lid(): Group {
    return this.lidPart.root;
  }

  /** What turns or changes by itself: it stays out of the stand-ins. */
  get rotors(): readonly threeTypes.Object3D[] {
    const { inside } = this;
    return [
      ...this.swap.rotors,
      ...(inside?.fan.map((f) => f.rotor) ?? []),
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
    this.root.position.z = mm((this.fit.rail ?? 0) + this.way);
    this.ears.set(0, ears);
    this.ears.set(1, ears);
    this.arm.pose(this.way, at.arm);
    this.lidPart.pose(at.lid);
    const built = [this.swap.drives(at.caddy), this.swap.power(at.psu), this.poseInside()].includes(true);
    this.swap.lights.follow();
    return built;
  }

  /** The inside, built now. */
  private open(): insideTypes.Inside {
    const inside = serverInside({ chassis: this.plan, cards: this.fit.cards ?? [], make: this.fit.make }, this.L);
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
      this.inside = this.open();
    }
    const { inside } = this;
    if (!inside) {
      return false;
    }
    for (const g of [inside.shell, ...inside.roots]) {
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

  /** The server's state: its lights now, its fans from the next `frame` on. */
  show(state: stateTypes.ServerState): void {
    this.state = state;
    this.swap.lights.set(state, this.t);
  }

  /** The server at the time `t` (seconds), at work or off: for a view without a game. */
  run(t: number, on: boolean): void {
    this.show(on ? runningState() : offState());
    this.frame(Math.max(0, t - this.t));
  }

  /** `dt` seconds of the game go by: the fans run up or down, the lights of what works flicker. */
  frame(dt: number): void {
    this.t += dt;
    this.swap.lights.set(this.state, this.t);
    for (const [k, m] of this.motors.entries()) {
      const f = this.state.fans[k],
        speed = m.step(dt, this.state.power === 'on' && f?.failed === false ? f.speed * SPIN : 0),
        rotor = this.inside?.fan[k]?.rotor;
      if (rotor) {
        rotor.rotation.z -= speed * dt;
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
