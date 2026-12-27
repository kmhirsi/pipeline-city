/* oxlint-disable import/max-dependencies -- one model: the rack out of its parts modules */
// A server rack (docs/render/rack.md): an open frame of any height and depth (`plan.ts`) with the devices of a plain list in it (`gearlist.ts`): servers on
// rails, and all else with every cable as the gear (`gear/gear.ts`). From afar its parts draw as merged stand-ins, as the PC's (`partlod.ts`), its fine shapes as
// plain ones (`farshape.ts`) and its lights as one mesh (`farlights.ts`); the gear has its own picture from afar.
import { Box3, Group } from 'three';
import type * as threeTypes from 'three';
import { screenPx } from '@/core/render/three/artlod';
import { LOD_BAND, PartLod } from '@/core/render/three/partlod';
import { lampLit, lampLitUnder } from '@/features/room/render/three/backwall/lamplit';
import { FarLights } from './farlights';
import { rackFrame } from './frame';
import { RackGear } from './gear/gear';
import { FULL_PLAN, HALF_PLAN } from './gear/layout';
import type * as layoutTypes from './gear/layout';
import type { GearState } from './gear/state';
import { gearPlanOf } from './gearplan';
import { gearState } from './gearstate';
import type * as stateTypes from './gearstate';
import { holdFrame, raysPass } from './hold';
import { looks, settled } from './kit';
import type * as kitTypes from './kit';
import { HALF_GEAR } from './gearlist';
import type * as gearTypes from './gearlist';
import { BESIDE, CHASSIS, RACK, RACKS, mm, rackHeight } from './plan';
import type * as planTypes from './plan';
import { stand } from './seat';
import type * as seatTypes from './seat';
import type { Server } from './server';

const SEEN = new Box3();
/** Under this zoom (screen pixels a world unit) a rack is far: a server's front is some 330 pixels wide. The stand-ins' ceiling is their dead band over it. */
const FAR = 0.034,
  CEIL = FAR * (1 + LOD_BAND);

const same = (a: gearTypes.Gear, b: gearTypes.Gear): boolean =>
  a.unit === b.unit && a.kind === b.kind && a.chassis === b.chassis && a.machine === b.machine;

/** The rack's own materials: they take the rack lamp's light, which is no light of the scene. */
function lampedLooks(): kitTypes.Looks {
  const L = looks();
  for (const m of Object.values(L)) {
    lampLit(m);
  }
  return L;
}

export class Rack {
  readonly root = new Group();
  /** The frame and the servers: what the stand-ins are made of. */
  private readonly body = new Group();
  /** All that is no server, with every lead, and where the leads leave to. */
  private gear: RackGear | null = null;
  private ways: layoutTypes.GearPlan['ways'];
  private state: GearState;
  /** What stands in it, by its lowest unit, from the foot up. */
  private seats: seatTypes.Seat[] = [];
  /** The servers off their place, or open, and how far out: each has its own stand-ins. The others share the rack's, so a shut rack is a few draws from afar. */
  private readonly apart = new Map<Server, number>();
  private readonly lod: PartLod;
  private readonly lights: FarLights;
  private readonly L = lampedLooks();
  /** The rack's room, its servers in, in its own frame. */
  private readonly box: Box3;
  private far = false;

  constructor(
    readonly plan: planTypes.RackPlan = RACKS.half,
    gear: readonly gearTypes.Gear[] = HALF_GEAR,
  ) {
    const { units, d, free } = plan,
      // (what hangs beside the posts, too)
      half = mm(free ? 25 - BESIDE.strips.b : RACK.w / 2);
    this.root.name = 'rack';
    this.root.add(this.body);
    this.ways = (free ? FULL_PLAN : HALF_PLAN).ways;
    this.state = gearState([], free === true);
    const frame = settled(rackFrame(plan, this.L));
    holdFrame(frame, plan);
    this.body.add(frame);
    this.box = new Box3();
    this.box.min.set(-half, 0, 0);
    this.box.max.set(half, mm(rackHeight(units)), mm(d));
    this.lights = new FarLights(this.body);
    this.lod = new PartLod(this.body, () => ({
      anchors: [...this.apart.keys()].flatMap((s) => this.anchorsOf(s)),
      skip: [...this.servers.flatMap((s) => s.rotors), ...this.lights.hidden, this.lights.mesh],
    }));
    this.lod.hold([], CEIL);
    this.set(gear);
  }

  /** The servers, from the foot up. */
  get servers(): Server[] {
    return this.seats.flatMap((s) => s.served?.server ?? []);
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
      }
    }
    const fresh = gear.filter((g) => !stay.some((s) => same(g, s.gear))).map((g) => stand(g, this.plan, this.L));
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
      this.equip();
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
    if (this.plan.free) {
      lampLitUnder(gear.root);
    }
    gear.show(this.state);
    this.gear = gear;
    this.root.add(gear.root);
    this.follow();
  }

  /** The leads and the arms follow the servers. */
  private follow(): void {
    this.gear?.pose({ servers: this.servers.map((s) => this.apart.get(s) ?? 0) });
  }

  /** What its servers do now, from the foot up: the lights and the displays of the gear say it. */
  show(servers: readonly stateTypes.ServerNow[]): void {
    this.state = gearState(servers, this.plan.free === true);
    this.gear?.show(this.state);
  }

  /** What moves or shows by itself of a server. */
  private anchorsOf(server: Server): threeTypes.Object3D[] {
    const mid = this.seats.find((s) => s.served?.server === server)?.served?.mid;
    return [server.root, server.lid, server.inside, mid].filter((o) => o instanceof Group);
  }

  /** The stand-ins and the far lights again, as the rack stands. */
  private settle(): void {
    this.root.updateMatrixWorld(true);
    this.lod.drop();
    this.lights.build();
    this.lod.build();
  }

  /** The server `k` (from the foot up) comes out on its rails (0 to 1), its lid on or off. */
  pull(k: number, out: number, lidOff = false): void {
    const seat = this.seats.filter((s) => s.served)[k];
    if (!seat?.served) {
      return;
    }
    const { server, mid, chassis } = seat.served,
      apart = out > 0 || lidOff,
      moved = apart !== this.apart.has(server);
    if (apart) {
      this.apart.set(server, out);
    } else {
      this.apart.delete(server);
    }
    seat.hold.visible = !lidOff;
    server.slide(0, out);
    mid.position.z = mm((chassis.pull / 2) * out);
    if (server.open(lidOff) || moved) {
      this.settle();
    } else if (this.far) {
      this.lights.build();
    }
    this.follow();
  }

  /** A frame of its lights and its fans at the time `t` (seconds). `runs`: is this server on? */
  run(t: number, runs: (g: gearTypes.Gear) => boolean = () => true): void {
    for (const { gear, served } of this.seats) {
      served?.server.run(t, runs(gear));
    }
    this.lights.shine();
    this.gear?.run(t);
  }

  /** Its small parts, or all of it, as stand-ins by the zoom at its nearest point; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    const box = this.bounds(SEEN),
      was = this.far;
    this.gear?.see(cam, H);
    this.lod.update(screenPx(box.distanceToPoint(cam.position), cam.fov, H));
    this.far = this.lod.farNow.at(-1) === true;
    if (this.far !== was) {
      this.lights.show(this.far);
      this.lights.shine();
    }
  }

  /** The room it takes in the world, with what is out on its rails, put in `out`. */
  bounds(out: Box3): Box3 {
    out.copy(this.box);
    out.max.z += this.apart.size > 0 ? mm(CHASSIS.deep.pull) : 0;
    return out.applyMatrix4(this.root.matrixWorld);
  }

  dispose(): void {
    this.gear?.dispose();
    this.lights.dispose();
    this.lod.dispose();
  }
}
