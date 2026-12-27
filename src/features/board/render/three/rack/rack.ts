/* oxlint-disable import/max-dependencies -- one model: the rack out of its parts modules */
// A server rack (docs/render/rack.md): an open frame of any height and depth (`plan.ts`) with the devices of a plain list in it (`gearlist.ts`): servers on
// rails, and all else with every cable as the gear (`gear/gear.ts`). From afar its parts draw as merged stand-ins, as the PC's (`partlod.ts`), its fine shapes as
// plain ones (`farshape.ts`) and its small marks not at all (`farmarks.ts`); the gear has its own picture from afar.
import { Box3, Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { screenPx } from '@/core/render/three/artlod';
import { LOD_BAND, PartLod } from '@/core/render/three/partlod';
import { lampLitUnder } from '@/features/room/render/three/backwall/lamplit';
import { FarMarks } from './farmarks';
import { rackFrame, unitNumbers } from './frame';
import { RackGear } from './gear/gear';
import { FULL_PLAN, HALF_PLAN } from './gear/layout';
import type * as layoutTypes from './gear/layout';
import { gearPlanOf } from './gearplan';
import type * as gearstateTypes from './gearstate';
import { gearState } from './gearstate';
import { holdFrame, raysPass } from './hold';
import { settled } from './kit';
import type * as kitTypes from './kit';
import { HALF_GEAR } from './gearlist';
import type * as gearTypes from './gearlist';
import type * as wiresTypes from './lens/wires';
import { BESIDE, RACK, RACKS, mm, rackHeight } from './plan';
import type * as planTypes from './plan';
import { isStill } from './poses';
import type * as posesTypes from './poses';
import { rearPoseOf } from './rearpose';
import { holdsNow, stand } from './seat';
import type * as seatTypes from './seat';
import { setShade, shadeOf, shaded, shadedLooks } from './shade';
import type * as shadeTypes from './shade';
import type { Server, ServerFit } from './server';
import { offState, runningState } from './state';
import type * as stateTypes from './state';

const SEEN = new Box3();
/** Under this zoom (screen pixels a world unit) a rack is far: a server's front is some 330 pixels wide. The stand-ins' ceiling is their dead band over it. */
const FAR = 0.034,
  CEIL = FAR * (1 + LOD_BAND);

const same = (a: gearTypes.Gear, b: gearTypes.Gear): boolean =>
  a.unit === b.unit && a.kind === b.kind && a.chassis === b.chassis && a.machine === b.machine;

export class Rack {
  readonly root = new Group();
  /** The frame and the servers: what the stand-ins are made of. */
  private readonly body = new Group();
  /** All that is no server, with every lead, and where the leads leave to. */
  private gear: RackGear | null = null;
  private ways: layoutTypes.GearPlan['ways'];
  /** What each server does now; `told`: the gear shows it. */
  private readonly states = new Map<Server, stateTypes.ServerState>();
  private told = false;
  private power: gearstateTypes.RackPower = {};
  /** The rack's own clock (s). */
  private t = 0;
  /** What stands in it, by its lowest unit, from the foot up. */
  private seats: seatTypes.Seat[] = [];
  /** The servers off their place, or open: each has its own stand-ins. The others share the rack's, so a shut rack is a few draws from afar. */
  private readonly apart = new Set<Server>();
  private readonly lod: PartLod;
  private readonly marks: FarMarks;
  private readonly shade: shadeTypes.Shade;
  private readonly L: kitTypes.Looks;
  /** The rack's room, its servers in, in its own frame. */
  private readonly box: Box3;
  private far = false;

  /** `fits`: what each server of the list is built with, from the foot up (`server.ts`). */
  constructor(
    readonly plan: planTypes.RackPlan = RACKS.half,
    gear: readonly gearTypes.Gear[] = HALF_GEAR,
    private readonly fits: readonly ServerFit[] = [],
  ) {
    const { units, d, free } = plan,
      top = rackHeight(units),
      // (what hangs beside the posts, too)
      half = mm(free ? 25 - BESIDE.strips.b : RACK.w / 2);
    this.shade = shadeOf(plan);
    this.L = shadedLooks(this.shade);
    this.root.name = 'rack';
    this.root.add(this.body);
    this.ways = (free ? FULL_PLAN : HALF_PLAN).ways;
    const frame = settled(rackFrame(plan, this.L));
    holdFrame(frame, plan);
    const numbers = settled(unitNumbers(plan));
    this.body.add(frame, numbers);
    this.box = new Box3(new Vector3(-half, 0, 0), new Vector3(half, mm(top), mm(d)));
    this.marks = new FarMarks(this.body, numbers.children);
    this.lod = new PartLod(this.body, () => ({
      anchors: [...this.apart].flatMap((s) => this.anchorsOf(s)),
      skip: [...this.servers.flatMap((s) => s.rotors), ...this.marks.marks],
    }));
    this.lod.hold([], CEIL);
    this.set(gear);
  }

  /** The servers, from the foot up. */
  get servers(): Server[] {
    return this.seats.flatMap((s) => s.served?.server ?? []);
  }

  /** Its leads as they lie now, for an overlay that lights them (`lens/`). */
  get wiring(): wiresTypes.Wiring | null {
    const { gear } = this;
    return gear && { plan: gear.plan, rev: `${gear.root.id}.${gear.cables.rev}`, wires: () => gear.cables.wires() };
  }

  /** The devices that stand in it, each by its lowest unit. */
  get devices(): [number, Group][] {
    return this.seats.map((s) => [s.gear.unit, s.root]);
  }

  /** The device whose lowest unit is `unit`: its root, to frame it. */
  rootAt(unit: number): Group | null {
    return this.seats.find((s) => s.gear.unit === unit)?.root ?? null;
  }

  /** The rack holds these devices now: the ones that were in it already stay as they are. */
  set(gear: readonly gearTypes.Gear[]): void {
    const kept = (s: seatTypes.Seat): boolean => gear.some((g) => same(g, s.gear)),
      stay = this.seats.filter(kept),
      gone = this.seats.filter((s) => !kept(s));
    this.lod.drop();
    for (const s of gone) {
      s.root.removeFromParent();
      if (s.served) {
        this.apart.delete(s.served.server);
        this.states.delete(s.served.server);
      }
    }
    const serving = gear.filter((g) => g.kind === 'server').toSorted((a, b) => a.unit - b.unit),
      fresh = gear
        .filter((g) => !stay.some((s) => same(g, s.gear)))
        .map((g) => stand(g, { plan: this.plan, L: this.L, fit: this.fits[serving.indexOf(g)] ?? {} }));
    for (const s of fresh) {
      (s.served ? this.body : this.root).add(s.root);
    }
    this.seats = [...stay, ...fresh].toSorted((a, b) => a.gear.unit - b.gear.unit);
    this.settle();
    this.equip();
  }

  /** Where the leads go to in the room now. */
  lead(ways: layoutTypes.GearPlan['ways']): void {
    if (JSON.stringify(ways) !== JSON.stringify(this.ways)) {
      this.ways = ways;
      this.gear?.reach(ways);
    }
  }

  /** The gear and its leads again, as the list and the ways are. */
  private equip(): void {
    this.gear?.root.removeFromParent();
    this.gear?.dispose();
    const gear = new RackGear(
      gearPlanOf(
        this.plan,
        this.seats.map((s) => s.gear),
        this.ways,
      ),
    );
    raysPass(gear.root);
    lampLitUnder(gear.root, (m) => shaded(m, this.shade));
    this.gear = gear;
    this.told = false;
    this.root.add(gear.root);
    this.follow();
  }

  /** The leads follow the servers; `dt`: the seconds since the last time, for their swing (0: they hang still). */
  private follow(dt = 0): void {
    this.gear?.pose(rearPoseOf(this.servers), dt);
  }

  /** The state of the server `k`, from the foot up (`state.ts`); the lights and the displays of the gear say what they all do. */
  show(k: number, state: stateTypes.ServerState): void {
    const server = this.servers[k];
    if (!server) {
      return;
    }
    this.states.set(server, state);
    this.told = false;
    if (server.show(state)) {
      this.settle();
    }
  }

  /** The rack's power as the game has it now. */
  feed(power: gearstateTypes.RackPower): void {
    this.told &&= JSON.stringify(power) === JSON.stringify(this.power);
    this.power = power;
  }

  /** What moves or shows by itself of a server. */
  private anchorsOf(server: Server): threeTypes.Object3D[] {
    const mid = this.seats.find((s) => s.served?.server === server)?.served?.mid;
    return [...server.anchors, ...(mid ? [mid] : [])];
  }

  /** The stand-ins again, as the rack stands. */
  private settle(): void {
    this.root.updateMatrixWorld(true);
    this.lod.drop();
    this.marks.build();
    this.lod.build();
    for (const s of this.servers) {
      s.renewed();
    }
  }

  /** The server `k` comes out on its rails (0 to 1), its lid on or off, its leads after it. */
  pull(k: number, out: number, lidOff = false): void {
    this.pose(k, { slide: out, lid: Number(lidOff) });
    this.follow();
  }

  /** The parts of the server `k` (from the foot up) named in `to` move (`poses.ts`); its leads follow in the next `frame`. */
  pose(k: number, to: Partial<posesTypes.ServerPose>): void {
    const seat = this.seats.filter((s) => s.served)[k];
    if (!seat?.served) {
      return;
    }
    const { server, mid } = seat.served,
      built = server.pose(to),
      apart = !isStill(server.at),
      moved = apart !== this.apart.has(server);
    if (apart) {
      this.apart.add(server);
    } else {
      this.apart.delete(server);
    }
    holdsNow(this.seats);
    mid.position.z = mm(server.way / 2);
    if (built || moved) {
      this.settle();
    }
  }

  /** `dt` seconds of the game go by. */
  frame(dt: number): void {
    this.t += dt;
    holdsNow(this.seats);
    if (this.servers.map((s) => s.frame(dt)).includes(true)) {
      this.settle();
    }
    if (!this.told) {
      this.told = true;
      const states = this.servers.map((s) => this.states.get(s) ?? offState());
      this.gear?.show(gearState(states, this.plan.free === true, this.power));
    }
    this.follow(dt);
    this.gear?.run(this.t);
  }

  /** All its servers at work: for a view without a game. */
  work(): void {
    for (const k of this.servers.keys()) {
      this.show(k, runningState());
    }
  }

  /** Its small parts, or all of it, as stand-ins by the zoom at its nearest point; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    const box = this.bounds(SEEN),
      was = this.far;
    setShade(this.shade, this.root, this.plan.free === true);
    this.gear?.see(cam, H);
    for (const s of this.servers) {
      s.see(cam, H);
    }
    // (only the stand-ins of what came or went since the last picture)
    for (const anchor of new Set(this.servers.flatMap((s) => s.renewed()))) {
      this.lod.renew(anchor);
    }
    this.lod.update(screenPx(box.distanceToPoint(cam.position), cam.fov, H));
    this.far = this.lod.farNow.at(-1) === true;
    if (this.far !== was) {
      this.marks.show(this.far);
    }
  }

  /** The room it takes in the world, its servers in, put in `out`. */
  shut(out: Box3): Box3 {
    return out.copy(this.box).applyMatrix4(this.root.matrixWorld);
  }

  /** The room it takes in the world, with what is out on its rails, put in `out`. */
  bounds(out: Box3): Box3 {
    out.copy(this.box);
    out.max.z += mm(Math.max(0, ...[...this.apart].map((s) => s.way)));
    return out.applyMatrix4(this.root.matrixWorld);
  }

  dispose(): void {
    this.gear?.dispose();
    this.lod.dispose();
  }
}
