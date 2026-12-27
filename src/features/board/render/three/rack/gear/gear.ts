// All the gear of one rack that is not a server (docs/render/rack.md "The gear"): the switch, the patch panel, the battery supply, the power strips, the blanking
// panels, the cable bar, the cable arms and every lead. The owner of the rack adds `root` to it (one frame), and says how the things stand (`pose`), what they show
// (`show`), the time (`run`) and from where they are seen (`see`). It knows nothing of the game: the state is plain data (`state.ts`).
import { Box3, Group } from 'three';
import type * as threeTypes from 'three';
import { screenPx } from '@/core/render/three/artlod';
import { LOD_BAND } from '@/core/render/three/partlod';
import { RackCables } from './cables';
import { farGear } from './farshapes';
import { leadPose, movedKeys, slideOut } from './gearpose';
import type * as poseTypes from './gearpose';
import type * as layoutTypes from './layout';
import { GearOverlays } from './overlays';
import type * as overlayTypes from './overlays';
import { piecesOf } from './pieces';
import type * as piecesTypes from './pieces';
import type { GearState } from './state';

/** Under this zoom (screen pixels a world unit) the gear is far: its front is some 330 pixels wide. The rack's own limit is the same. */
const FAR = 0.034;
const SEEN = new Box3();

export class RackGear {
  readonly root = new Group();
  readonly pieces: piecesTypes.Pieces;
  readonly cables: RackCables;
  /** The gear from afar, in place of the models. */
  private readonly body: ReturnType<typeof farGear>;
  private readonly box: Box3;
  private readonly overlays: GearOverlays;
  private state: GearState | null = null;
  private eye: overlayTypes.Eye | null = null;
  private t = 0;
  private isFar = false;
  /** The devices off their place: they keep their real model from afar. */
  private apart: ReadonlySet<string> = new Set();

  /** `arms`: this file's plain cable arms stand behind the servers; without them the owner draws its own by `armLinks`. */
  constructor(
    readonly plan: layoutTypes.GearPlan,
    { arms = true }: { arms?: boolean } = {},
  ) {
    this.pieces = piecesOf(plan, arms);
    this.overlays = new GearOverlays(this.pieces);
    this.cables = new RackCables(plan);
    this.body = farGear(plan, arms);
    this.root.name = 'rack gear';
    this.root.add(this.pieces.still, ...[...this.pieces.seats.values()].map((s) => s.group), this.cables.root);
    this.box = new Box3().setFromObject(this.root);
    this.root.add(this.body.mesh, this.cables.far);
    this.far(false);
  }

  /** How everything stands now. `dt`: the seconds since the last call, for the swing of the leads; 0 sets them still. */
  pose(p: poseTypes.GearPose, dt = 0): void {
    const { pieces, plan } = this,
      leads = leadPose(plan, p);
    this.apart = movedKeys(plan, p);
    pieces.switch?.pose(slideOut(p.switch?.out ?? 0), p.switch?.open ?? 0);
    pieces.battery?.pose({ ...p.battery, out: slideOut(p.battery?.out ?? 0) });
    for (const [unit, part] of pieces.blanks) {
      part.to(p.blanks?.[unit] ?? 0);
    }
    for (const [j, arm] of pieces.arms.entries()) {
      arm.to(leads.servers[j] ?? 0);
    }
    this.cables.to(leads, dt);
    this.body.without(this.apart);
    this.far(this.isFar);
  }

  /** What the lights and the displays say from now on. */
  show(state: GearState): void {
    this.state = state;
    this.pieces.strips.a?.show(state.strips.a);
    this.pieces.strips.b?.show(state.strips.b);
  }

  /** The lights, the fans and the overlay at the time `t` (seconds). */
  run(t: number): void {
    if (this.state) {
      this.pieces.switch?.run(t, this.state.switch);
      this.pieces.battery?.run(t, this.state.battery);
      if (this.eye) {
        this.overlays.step({ dt: Math.max(0, t - this.t), t }, this.state, this.eye);
      }
    }
    this.t = t;
  }

  /** The overlay of the switch or of the battery supply, or none. It shows the inside: the owner takes the lid off (`pose`). */
  overlay(name: overlayTypes.OverlayName | null): void {
    this.overlays.open(name);
  }

  /** The models, or their picture from afar, by the zoom at the rack's nearest point; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    this.eye = { cam, H };
    const box = SEEN.copy(this.box).applyMatrix4(this.root.matrixWorld),
      px = screenPx(box.distanceToPoint(cam.position), cam.fov, H),
      far = px < FAR * (this.isFar ? 1 + LOD_BAND : 1);
    if (far !== this.isFar) {
      this.far(far);
    }
  }

  private far(on: boolean): void {
    const { still, seats } = this.pieces;
    this.isFar = on;
    still.visible = !on;
    this.cables.root.visible = !on;
    this.cables.far.visible = on;
    this.body.mesh.visible = on;
    for (const [key, { group, model, lit }] of seats) {
      const real = !on || this.apart.has(key);
      // (from afar the lights stand alone at the device's place)
      if (real === (model.parent === null)) {
        const [there, gone] = real ? [model, null] : [group, model];
        for (const o of lit) {
          there.add(o);
        }
        gone?.removeFromParent();
        if (real) {
          group.add(model);
        }
      }
    }
  }

  dispose(): void {
    this.overlays.dispose();
    this.cables.dispose();
    this.body.dispose();
  }
}
