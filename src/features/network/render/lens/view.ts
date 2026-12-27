/* oxlint-disable import/max-dependencies -- the lens view joins its tags and veil, the machine and its own parts */
// The network lens in 3D (docs/render/net.md "The network lens"): the path data takes, lit in the room's own space. The ISP's lead runs from the wall plate to the router, the
// LAN lead from the router to the machine's jack; data that comes in is a cyan comet, results that go out are violet, and the faster the link the faster the comets. The
// room goes dark under a veil, and the four limits of the link (plan, router, port, drive: the same ladder as the network panel) are pinned to the pieces they belong to as
// light DOM pills, the slowest tagged as the limit. What is built once (the shape) changes only when the lead or the machine does; a snapshot only rewrites a few numbers.
import * as THREE from 'three';
import type { Snapshot } from '@/worker/protocol';
import { viewInset } from '@/app/hover';
import { NET_VEIL } from '@/core/render/three/powerscale';
import { AirTags3D } from '@/features/board/render/three/air/airtags';
import { makeVeil } from '@/features/board/render/three/air/ribbons';
import type { Machine3D } from '@/features/board/render/three/machine3d';
import { netLensReady } from '../netvis';
import { NetFlows } from './flows';
import { anchorsOf } from './places';
import type * as placesTypes from './places';
import * as shapeMod from './shape';

export class NetView3D {
  private readonly group = new THREE.Group();
  private readonly veil = makeVeil(NET_VEIL);
  private readonly tags = new AirTags3D();
  private flows: NetFlows | null = null;
  private shape: shapeMod.NetShape | null = null;
  private anchors: shapeMod.NetAnchors | null = null;
  private drawn: shapeMod.NetDraw | null = null;
  private machine: Machine3D | null = null;
  private seen: Snapshot | null = null;
  private rev = -1;
  /** The plan the ISP's lead was built for (another plan's port takes another plug). */
  private plan = '';
  private clock = 0;
  /** Milliseconds a frame of the lens takes on the main thread, smoothed (a new machine's shape included). */
  cost = 0;

  constructor(
    scene: THREE.Object3D,
    private readonly dom: HTMLElement | null = null,
  ) {
    this.group.add(this.veil);
    this.group.visible = false;
    scene.add(this.group);
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      Object.assign(globalThis, { __net: this });
    }
  }

  // (for the developer: `window.__net`)
  get shapeNow(): shapeMod.NetShape | null {
    return this.shape;
  }
  get drawNow(): shapeMod.NetDraw | null {
    return this.drawn;
  }
  get anchorsNow(): shapeMod.NetAnchors | null {
    return this.anchors;
  }
  get flowsNow(): NetFlows | null {
    return this.flows;
  }

  /** Is the lens drawing? */
  get shown(): boolean {
    return this.group.visible;
  }

  hide(): void {
    this.group.visible = false;
    this.tags.show(false);
  }

  /** Make the lines of a new machine. */
  private rebuild(s: Snapshot, machine: Machine3D, room?: placesTypes.LensRoom): void {
    this.flows?.dispose();
    this.anchors = anchorsOf(s, machine, room);
    this.shape = shapeMod.netShape(this.anchors);
    this.flows = new NetFlows(this.shape);
    this.group.add(this.flows.mesh);
    this.seen = null;
  }

  /** Per frame, after the camera. `dt`: game seconds (0 holds the comets); `pxH`: the view's height in pixels; `room`: the room round the machine. */
  frame(opts: {
    cam: THREE.PerspectiveCamera;
    pxH: number;
    snap: Snapshot | null;
    machine: Machine3D | null;
    dt: number;
    room?: placesTypes.LensRoom | undefined;
  }): void {
    const { cam, pxH, snap, machine, dt, room } = opts;
    if (!snap || !machine || !netLensReady(snap)) {
      this.hide();
      return;
    }
    const t0 = performance.now();
    this.clock = t0 / 1000;
    const plan = snap.net?.isp?.id ?? '';
    if (!this.shape || machine !== this.machine || machine.cablesRev !== this.rev || plan !== this.plan) {
      this.machine = machine;
      this.rev = machine.cablesRev;
      this.plan = plan;
      this.rebuild(snap, machine, room);
    }
    const { shape, flows } = this;
    if (!shape || !flows) {
      return;
    }
    if (snap !== this.seen) {
      this.seen = snap;
      // (a part fitted or taken out moves the drive's place: the words follow it)
      this.anchors = anchorsOf(snap, machine, room);
      this.drawn = shapeMod.netDraw(shape, snap, this.anchors);
      this.tags.set(this.drawn.tags, this.clock);
      flows.set(this.drawn);
    }
    flows.frame({ cam, pxHeight: pxH, dt, clock: this.clock });
    this.group.visible = true;
    this.tags.show(true);
    const r = this.dom?.getBoundingClientRect();
    if (r) {
      this.tags.frame(cam, {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        minTop: viewInset.peek().top,
      });
    }
    this.cost += (performance.now() - t0 - this.cost) * 0.05;
  }

  dispose(): void {
    this.hide();
    this.flows?.dispose();
    this.flows = null;
    this.group.removeFromParent();
    for (const mat of [this.veil.material].flat()) {
      mat.dispose();
    }
    this.veil.geometry.dispose();
    this.tags.dispose();
  }
}
