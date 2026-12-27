/* oxlint-disable import/max-dependencies -- one model: the rack out of its parts modules */
// A server rack (docs/render/rack.md): an open frame of any height and depth (`plan.ts`) with the devices of a plain list in it (`gearlist.ts`): servers on
// rails, a patch panel, a switch, a battery supply, blank plates. From afar its parts draw as merged stand-ins, as the PC's (`partlod.ts`), its fine shapes
// as plain ones (`farshape.ts`) and its lights as one mesh (`farlights.ts`).
import { Box3, Group } from 'three';
import type * as threeTypes from 'three';
import { screenPx } from '@/core/render/three/artlod';
import { LOD_BAND, PartLod } from '@/core/render/three/partlod';
import { lampLit } from '@/features/room/render/three/backwall/lamplit';
import { FarLights } from './farlights';
import { rackFrame } from './frame';
import { holdFrame } from './hold';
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
  /** What stands in it, by its lowest unit, from the foot up. */
  private seats: seatTypes.Seat[] = [];
  /** The servers off their place, or open: each has its own stand-ins. The others share the rack's, so a shut rack is a few draws from afar. */
  private readonly apart = new Set<Server>();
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
    const frame = settled(rackFrame(plan, this.L));
    holdFrame(frame, plan);
    this.root.add(frame);
    this.box = new Box3();
    this.box.min.set(-half, 0, 0);
    this.box.max.set(half, mm(rackHeight(units)), mm(d));
    this.lights = new FarLights(this.root);
    this.lod = new PartLod(this.root, () => ({
      anchors: [...this.apart].flatMap((s) => this.anchorsOf(s)),
      skip: [...this.servers.flatMap((s) => s.rotors), ...this.lights.hidden, this.lights.mesh],
    }));
    this.lod.hold([], CEIL);
    this.set(gear);
  }

  /** The servers, from the foot up. */
  get servers(): Server[] {
    return this.seats.flatMap((s) => s.server ?? []);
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
      if (s.server) {
        this.apart.delete(s.server);
      }
    }
    const fresh = gear.filter((g) => !stay.some((s) => same(g, s.gear))).map((g) => stand(g, this.plan, this.L));
    for (const s of fresh) {
      this.root.add(s.root);
    }
    this.seats = [...stay, ...fresh].toSorted((a, b) => a.gear.unit - b.gear.unit);
    this.settle();
  }

  /** What moves or shows by itself of a server. */
  private anchorsOf(server: Server): threeTypes.Object3D[] {
    const mid = this.seats.find((s) => s.server === server)?.mid;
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
    const seat = this.seats.filter((s) => s.server)[k];
    if (!seat?.server || !seat.mid) {
      return;
    }
    const { server, mid, chassis } = seat,
      apart = out > 0 || lidOff,
      moved = apart !== this.apart.has(server);
    if (apart) {
      this.apart.add(server);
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
  }

  /** A frame of its lights and its fans at the time `t` (seconds). `runs`: is this device on? */
  run(t: number, runs: (g: gearTypes.Gear) => boolean = () => true): void {
    for (const s of this.seats) {
      s.device.run?.(t, runs(s.gear));
    }
    this.lights.shine();
  }

  /** Its small parts, or all of it, as stand-ins by the zoom at its nearest point; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    const box = this.bounds(SEEN),
      was = this.far;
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
    this.lights.dispose();
    this.lod.dispose();
  }
}
