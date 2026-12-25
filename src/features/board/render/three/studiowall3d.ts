// The studio's wall on the Build my PC stage (docs/PC_PARTS.md "Build my PC"): a back wall behind the machine with what the stage's power and network
// plug into, so a build is tried against a real supply and a real link. The mains plate (a Swiss triple socket, `swisssocket3d.ts`: the monitor's plug in
// one, the PC's in another, the third free), the ISP's wall
// port (an RJ45 jack, or a QSFP+ cage for the plan copper cannot carry: `ispPort`) with the plan's name and five lights for its tier (`IspWall`, the room's too), a shelf with the router of the game's tier on it, and the lead from the
// port to the router's WAN port (a patch lead, a direct attach lead, or a patch lead with an adapter where the two ports are unlike: `cagePlug`).
// The machine's own cords (`Machine3D`, `wall` option) go to the outlets and from the router's first LAN port to the case's network jack.
// World frame: x east, y up, z toward the viewer; `MM` = 23 units a mm. The plan is pure (the cords and the camera read it); the wall is built from it
// (the pieces: `studiowall/`).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { disposeTree } from '@/core/render/three/geometry';
import { lightJack } from '@/features/network/render/jackleds';
import type * as jackledsTypes from '@/features/network/render/jackleds';
import type { ArtSet } from './artset3d';
import { IspWall } from './studiowall/isp';
import { studioRun } from './studiowall/lead';
import type * as planTypes from './studiowall/plan';
import { shelfRouter, statusLevel } from './studiowall/router';
import type * as routerTypes from './studiowall/router';
import { buildStill } from './studiowall/still';

export {
  ISP,
  ispPort,
  ispTier,
  JACK_SINK,
  MAINS,
  MM,
  ROUTER_SIZE,
  ROUTER_TIERS,
  routerSolid,
  routerTier,
  wallPlan,
} from './studiowall/plan';
export type { StageWall, WallIn, WallNet, WallPlan } from './studiowall/plan';

export class StudioWall {
  readonly root = new Group();
  private router: Group | null = null;
  /** The ISP's port with its label and its lights, and the lead from it to the router. */
  private readonly isp: IspWall;
  /** The router's tier as built (`undefined`: not yet). */
  private built: number | null | undefined = undefined;
  /** The router's own lights and its jacks' (the link and activity lights of each jack). */
  private status: routerTypes.ShelfRouter['status'] = [];
  private jacks: routerTypes.ShelfRouter['jacks'] = [];
  /** What takes the router's board away again (its art, its reveals), once it has one. */
  private insides: (() => void) | null = null;

  /** `art`: the set that bakes the router's die and runs its reveals (the stage's queue, run by `lod`); none: the router is its shell alone (the tests). */
  constructor(
    readonly plan: planTypes.WallPlan,
    net: planTypes.WallNet,
    private readonly art?: ArtSet,
  ) {
    buildStill(this.root, plan);
    this.isp = new IspWall(plan, { run: (n) => studioRun(plan, n) });
    this.root.add(this.isp.root);
    this.set(net);
  }

  /** What the wall shows now: the plate's port for the plan, the router of this tier (a new one is built), the plan's lights, the patch lead. A new router has every jack light out until `lights` sets them. */
  set(net: planTypes.WallNet): void {
    this.isp.set(net);
    if (net.router !== this.built) {
      this.buildRouter(net.router);
    }
    for (const m of this.status) {
      m.emissiveIntensity = statusLevel(net);
    }
  }

  /**
   * The lights of the router's jacks, from the link's frames (`network/render/jackleds.ts`): the first LAN jack, where the PC's cord plugs in, and the WAN jack, where the
   * patch lead from the wall goes. The other three jacks have no cable and stay dark. Nothing here sets a level by itself.
   */
  lights(v: jackledsTypes.LinkLevels): void {
    lightJack(this.jacks[0], v.lan);
    lightJack(this.jacks[4], v.wan);
  }

  /** Per frame: the router's shell fades for the camera's zoom and its board shows through (`routerInsides`), the die's tiles ask for what the camera needs. */
  lod(cam: threeTypes.PerspectiveCamera, H: number, dpr: number): void {
    this.art?.look(cam, H, dpr);
  }

  dispose(): void {
    this.insides?.();
    this.insides = null;
    this.art?.dispose();
    disposeTree(this.root);
    this.root.clear();
  }

  private buildRouter(tier: number | null): void {
    this.built = tier;
    this.insides?.();
    this.insides = null;
    if (this.router) {
      this.root.remove(this.router);
      disposeTree(this.router);
    }
    this.router = null;
    this.status = [];
    this.jacks = [];
    if (tier === null) {
      return;
    }
    const r = shelfRouter(this.plan, tier, this.art);
    this.insides = r.insides;
    this.status = r.status;
    this.jacks = r.jacks;
    this.router = r.group;
    this.root.add(r.group);
  }
}
