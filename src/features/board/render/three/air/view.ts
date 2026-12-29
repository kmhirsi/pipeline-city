// The airflow lens in 3D (docs/render/air.md): the case's air as particles in the machine's own space, seen as a thermal camera sees it. It makes the air of a
// machine from its parts' boxes (plan.ts), has the flow of every fan solved once (build.ts, by a worker before the lens opens: flows.ts), and then only moves particles: they ride the flow,
// slide round the parts, take heat from the hot ones by the sim's coefficients and leave where air leaves (and go on outside as a jet). The coolant is a liquid of
// its own, run along the hoses and the radiator's lanes (water.ts). The parts glow by their temperature on the thermal scale (`Machine3D.thermal`), the room goes cold and dark under a veil.
// It has no words: the page's boxes and tags (`ui/heat`) say them, with the two ends of the scale (`heatEnds`).
/* oxlint-disable import/max-dependencies -- the lens's view wires every part of the airflow picture */
import * as THREE from 'three';
import type { Snapshot } from '@/worker/protocol';
import { heatEnds } from '@/app/hover';
import { FAN_FULL_LEVEL, FanMotor, fanBank, machineLive } from '@/core/render/fanmotor';
import { spareTime } from '@/core/render/three/spare';
import type { Machine3D } from '../machine3d';
import type { AirSim } from './build';
import { AirDebug } from './viewDebug';
import { AirFlows } from './flows';
import { airShown, wanted } from './made';
import type * as madeTypes from './made';
import type { AirParticles } from './particles';
import * as planMod from './plan';
import { makeVeil } from './ribbons';
import { ThermalScale } from './viewScale';
import { AirWater } from './viewWater';

/** Milliseconds a frame may spend on solving the flow of a new machine where no worker does it (`flows.ts`). */
const SOLVE_MS = 4;

/** How hard a fan blows by its speed (0 to 1): a fan that turns moves air, a faster one more. */
const blow = (l: number): number => (l > 0.02 ? 0.3 + 0.7 * Math.min(1.3, l) : 0);
/** The same by the fans' bank id (`fanBank`: the 3D machine publishes the speed its fans turn at). */
const levelOf = (bank: string): number => blow(fanBank.level(bank));

/** What a frame of the lens shows; `dt`: game seconds. */
export interface AirFrame {
  snap: Snapshot | null;
  machine: Machine3D | null;
  dt: number;
}

export class AirView3D {
  private readonly group = new THREE.Group();
  private readonly veil = makeVeil();
  private readonly water = new AirWater(this.group);
  /** The thermal scale (its foot is the room's temperature). */
  private readonly scale = new ThermalScale();
  private plan: planMod.AirPlan | null = null;
  private air: madeTypes.Air | null = null;
  private readonly flows = new AirFlows();
  private parts: planMod.AirPart[] = [];
  private temps: ReadonlyMap<string, number> = new Map();
  private seen: Snapshot | null = null;
  private machine: Machine3D | null = null;
  private filled = false;
  /** The snapshot the air was last made ready for (`ahead`). */
  private readied: Snapshot | null = null;
  private readonly lines = new AirDebug(this.group);
  /** Whether the parts glow now. */
  private glowing = false;
  /** The power supply's fan: it has no fan in the 3D machine, so it turns here by the rule of the 2D board (1 + 8 x the load, only while it runs). */
  private readonly psuFan = new FanMotor();
  private psuLevel = 0;
  private readonly levelFor = (bank: string): number => (bank === planMod.PSU_BANK ? this.psuLevel : levelOf(bank));
  /** Milliseconds a frame of the lens takes on the main thread, smoothed (the solve of a new machine included). */
  cost = 0;

  constructor(scene: THREE.Object3D) {
    this.group.add(this.veil);
    this.group.visible = false;
    scene.add(this.group);
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      Object.assign(globalThis, { __air: this });
    }
  }

  // (for the developer: `window.__air`)
  get planNow(): planMod.AirPlan | null {
    return this.plan;
  }
  get simNow(): AirSim | null {
    return this.air?.sim ?? null;
  }
  get particlesNow(): AirParticles | null {
    return this.air?.particles ?? null;
  }
  get partsNow(): readonly planMod.AirPart[] {
    return this.parts;
  }
  /** The thermal scale now: its foot and its top, C. */
  get scaleNow(): [number, number] {
    return [this.scale.lo, this.scale.hi];
  }
  set debug(on: boolean) {
    this.lines.wanted = on;
    this.lines.sync(this.plan, this.simNow);
  }
  get debug(): boolean {
    return this.lines.wanted;
  }

  /** Is the lens drawing? */
  get shown(): boolean {
    return this.group.visible;
  }

  hide(): void {
    this.group.visible = false;
    heatEnds.value = null;
    // (the parts take their own look back)
    if (this.glowing) {
      this.machine?.thermal(null);
      this.glowing = false;
    }
  }

  /** Make the plan of a new machine. */
  private rebuild(snap: Snapshot, bodies: ReturnType<Machine3D['airBodies']>): planMod.AirPlan {
    this.release();
    const plan = planMod.airPlan(snap, bodies);
    this.plan = plan;
    this.filled = false;
    this.scale.reset();
    this.seen = null;
    this.lines.sync(plan, null);
    return plan;
  }

  /** The air of the plan: its particles are made the moment it is solved. Null while a worker solves it. */
  private airOf(snap: Snapshot, plan: planMod.AirPlan): madeTypes.Air | null {
    const sim = this.air ? null : this.flows.of(plan);
    if (sim) {
      this.air = airShown(sim, snap);
      this.group.add(this.air.ribbons.mesh);
      this.seen = null;
      this.lines.sync(plan, sim);
    }
    return this.air;
  }

  /** The lens is off: the air of the machine in the view is made ready for it, in time the frames have to spare. */
  ahead(snap: Snapshot, machine: Machine3D): void {
    this.hide();
    if ((snap !== this.readied || !this.air) && !this.flows.busy && spareTime()) {
      if (this.air && this.air.particles.cap !== wanted()) {
        this.release();
      }
      this.readied = snap;
      this.airOf(snap, this.adopt(snap, machine));
    }
  }

  private release(): void {
    this.water.release();
    this.air?.ribbons.dispose();
    this.air = null;
    this.plan = null;
  }

  /** Per frame, after the camera. `dt`: game seconds (0 holds the air); `pxH`: the view's height in pixels. */
  frame(cam: THREE.PerspectiveCamera, pxH: number, now: AirFrame): void {
    const { snap, machine, dt } = now;
    if (!snap || !machine) {
      this.hide();
      return;
    }
    const t0 = performance.now();
    const plan = this.adopt(snap, machine),
      air = this.airOf(snap, plan),
      running = machineLive(snap);
    this.turnPsuFan(snap, dt, running);
    if (air) {
      this.solve(air, snap.site.climate.airC);
    }
    this.read(snap, plan);
    // the thermal scale: from the room's temperature to a little over the hottest part, eased
    this.scale.step(this.temps, dt, snap.site.climate.airC);
    machine.thermal(this.temps, this.scale.lo, this.scale.hi);
    this.glowing = true;
    if (air) {
      this.stream(cam, pxH, { snap, dt, air });
    }
    const loop = snap.board?.loop;
    this.water.frame(
      { cam, pxH },
      machine,
      loop
        ? {
            lo: this.scale.lo,
            hi: this.scale.hi,
            hotC: loop.hotC,
            coldC: loop.coldC,
            flow: running ? loop.flow : 0,
            dt,
          }
        : null,
    );
    this.group.visible = true;
    this.tell();
    this.cost += (performance.now() - t0 - this.cost) * 0.05;
  }

  /** Make the air again if the machine or its plan changed; the old machine's parts take their own look back. */
  private adopt(snap: Snapshot, machine: Machine3D): planMod.AirPlan {
    const bodies = machine.airBodies();
    if (this.plan && machine === this.machine && planMod.planKey(snap, bodies) === this.plan.key) {
      return this.plan;
    }
    if (machine !== this.machine && this.glowing) {
      this.machine?.thermal(null);
      this.glowing = false;
    }
    this.machine = machine;
    return this.rebuild(snap, bodies);
  }

  /** The supply's fan turns here: the 3D machine has none (it blows by what it draws). */
  private turnPsuFan(snap: Snapshot, dt: number, running: boolean): void {
    const load = snap.power.budgetW > 0 ? Math.min(1, Math.max(0, snap.power.totalW / snap.power.budgetW)) : 0;
    this.psuLevel = blow(Math.min(1, this.psuFan.step(dt, running ? 1 + 8 * load : 0) / FAN_FULL_LEVEL));
  }

  /** The flow of each fan, a slice a frame; the case fills the moment it is all solved. */
  private solve({ sim, particles }: madeTypes.Air, roomC: number): void {
    if (!sim.field.ready) {
      sim.run(SOLVE_MS);
    }
    if (!sim.field.ready) {
      return;
    }
    // (a kept air may stand at these speeds already)
    sim.levels(this.levelFor);
    if (!this.filled && sim.inflow > 0) {
      particles.fill(roomC);
      this.filled = true;
    }
  }

  /** The parts and their temperatures of a new snapshot. */
  private read(snap: Snapshot, plan: planMod.AirPlan): void {
    if (snap === this.seen) {
      return;
    }
    this.seen = snap;
    this.parts = planMod.airParts(snap, plan);
    this.temps = planMod.surfaceTemps(snap, this.parts);
    this.air?.particles.setParts(this.parts);
  }

  /** Move the air and draw it. */
  private stream(
    cam: THREE.PerspectiveCamera,
    pxH: number,
    now: { snap: Snapshot; dt: number; air: madeTypes.Air },
  ): void {
    const { sim, particles, ribbons } = now.air;
    if (sim.field.ready) {
      particles.step({ dt: now.dt, ambientC: now.snap.site.climate.airC, mixC: planMod.airReference(now.snap) });
    }
    ribbons.frame(cam, pxH, this.scale);
    if (ribbons.mesh.parent !== this.group) {
      this.group.add(ribbons.mesh);
    }
  }

  /** The page gets the ends of the scale when one shows another whole degree. */
  private tell(): void {
    const lo = Math.round(this.scale.lo),
      hi = Math.round(this.scale.hi),
      was = heatEnds.peek();
    if (was?.[0] !== lo || was[1] !== hi) {
      heatEnds.value = [lo, hi];
    }
  }

  dispose(): void {
    this.hide();
    this.release();
    this.flows.dispose();
    this.lines.clear();
    this.group.removeFromParent();
    for (const material of [this.veil.material].flat()) {
      material.dispose();
    }
    this.veil.geometry.dispose();
  }
}
