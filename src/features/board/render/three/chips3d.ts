/* oxlint-disable import/max-dependencies, eslint/max-lines -- it runs every chip's die view on the board */
// The chips alive in 3D (docs/render/three.md): the CPU's die, the graphics cards' and the AI cards' dies run as in 2D.
// The 2D views themselves run here (`DieView`, `GpuView`, `NpuCardView` in their bare mode: only what moves, the still die is the face's baked
// art), fed the same snapshots, the same eased clock, and the camera's zoom. Each face shows them on a plane just over its baked art: the part in
// view, at the screen's density, drawn by the offscreen Pixi renderer (`drawLive`) at most 30 times a second, and only while the face shows.
import type * as threeTypes from 'three';
import type { Container } from 'pixi.js';
import type { Snapshot } from '@/worker/protocol';
import { machineLive } from '@/core/render/fanmotor';
import { TierBudget } from '@/core/render/lod/lod';
import { builtinTheme } from '@/core/render/theme';
import { shown } from '@/core/render/three/artlod';
import { DieView } from '@/features/cpu/render/die/diemulti';
import { GpuView } from '@/features/gpu/render/gpuview';
import { NpuCardView } from '@/features/npu/render/npuview';
import { TpmView } from '@/features/tpm/render/tpmview';
import { HelperView } from '@/features/helper/render/helperview';
import { NicView } from '@/features/network/render/nic/nicview';
import { RouterView } from '@/features/network/render/router/routerview';
import type { RouterGeo } from '@/features/network/render/router/routerlayout';
import { DIE_PLAN } from '../layout/layout';
import { copiesOf } from './accelbus';
import { railLevels } from './cardrails';
import { railLight } from './tracelight/railsight';
import type { NicLanes } from './nicflow';
import { NicTraceView } from './nictrace';
import { freeFace, hideFaces, makeFace, paintFace, splitFaces } from './chipface3d';
import type * as faceTypes from './chipface3d';
import { sightNics, zoomCards } from './chipframe3d';
import { hitFaces } from './chiphit3d';
import type { PartSources } from './chipparts3d';
import { planViews } from './chipplan3d';
import type * as planTypes from './chipplan3d';
import { dieSight, viewSight } from './chipsight3d';
import { LIVE_LEVELS, frameOf, liveCrop, livePx, viewOn } from './chipview3d';
import type * as viewTypes from './chipview3d';
import { wireViews } from './chipwire3d';

export type { ChipKind, FaceAt } from './chipface3d';
export { LIVE_LEVELS, liveCrop, livePx, viewOn } from './chipview3d';

/** A card's lit lanes, their depth, and the zoom band they fade in over. */
export interface TracesAt {
  lanes: NicLanes;
  z: number;
  band?: readonly [number, number] | undefined;
}

/** A frame: the game seconds since the last, whether the game is paused, and the screen's pixel ratio. */
export interface FrameStep {
  dt: number;
  paused: boolean;
  dpr: number;
}

export class Chips3D {
  /** The art is the dark theme's, as the machine's. */
  private readonly T = builtinTheme();
  private readonly die = new DieView(true);
  private readonly gpu = new GpuView(true);
  private readonly npu = new NpuCardView(true);
  private readonly tpm = new TpmView(true);
  private readonly helper = new HelperView();
  private readonly nic = new NicView();
  /** The cards' copper, lit: what the dies' views send runs the card's own traces (`traces`). */
  private readonly nicTrace = new NicTraceView();
  /** The router's plan over its front in the room (`setRouter`), and how much of it shows: the zoom's fade, as the die's. */
  private readonly router = new RouterView();
  private routerAlpha = 0;
  /** How much of each network card's die shows (its slot): the lid's fade, as the CPU's (`dieAlpha`). */
  private readonly nicAlpha = new Map<string, number>();
  /** What the faces' parts to point at come from. */
  private readonly src: PartSources = {
    cpuSpec: null,
    routerGeo: null,
    cards: new Map(),
    tpms: new Map(),
    helpers: new Map(),
    nics: new Map(),
  };
  private faces: faceTypes.Face[] = [];
  /** What each view was last planned from (`plan`): none after a new scene, so every view is planned. */
  private planned: planTypes.Planned = {};
  private snap: Snapshot | null | undefined = undefined;
  /** At most two cards show their counters, the ones nearest the centre (as in 2D). */
  private readonly budget = new TierBudget(2);
  private dieAlpha = 0;
  /** How often and how finely the faces draw: an entry of `LIVE_LEVELS` (the graphics settings, board3d.ts). */
  live: { ms: number; px: number; halo: boolean } = LIVE_LEVELS[2];
  /** The chips' clock: game ms, eased by the zoom (board3d.ts). */
  private t = 0;

  constructor() {
    const { die, gpu, npu, nic, nicTrace } = this;
    wireViews({ die, gpu, npu, nic, nicTrace }, () => this.t);
  }

  /** A new machine (machine3d.ts): the CPU's floorplan and the cards from its parts; the old faces go, the parts bring their new ones (`face`). */
  setScene(s: Snapshot | null): void {
    this.drop();
    this.planned = {};
    this.plan(s);
    this.nicTrace.clear();
    // (the router is the room's, not the machine's: the machine brings it back with `setRouter`)
    this.src.routerGeo = null;
    this.router.setScene(this.T, null);
    this.snap = undefined;
    this.update(s);
  }

  /**
   * A machine patched (machine3d.ts, `patch`): the faces of the parts taken out go (the ones under `gone`, their roots, which stay built and hidden),
   * the other parts keep theirs and the parts that came bring their own (`face`). Only the views whose parts changed are planned again; the router
   * stands as it was.
   */
  patchScene(s: Snapshot | null, gone: readonly threeTypes.Object3D[]): void {
    const { kept, taken } = splitFaces(this.faces, gone);
    for (const f of taken) {
      freeFace(f);
    }
    this.faces = kept;
    this.nicTrace.leave(gone);
    this.plan(s);
    this.snap = undefined;
    this.update(s);
  }

  /** The views planned from a snapshot's parts (`planViews`): a view whose parts are the ones it was last planned from stands. */
  private plan(s: Snapshot | null): void {
    const { T: theme, src, die, gpu, npu, tpm, helper, nic } = this;
    this.planned = planViews(s, this.planned, { theme, src, die, gpu, npu, tpm, helper, nic });
  }

  /** The router SoC's die (machine3d.ts): its floorplan's live layer, or none (no router stands). The old router's face goes; the new one brings its own (`face`). */
  setRouter(geo: RouterGeo | null): void {
    this.faces = this.faces.filter((f) => {
      if (f.kind !== 'router') {
        return true;
      }
      freeFace(f);
      return false;
    });
    this.src.routerGeo = geo;
    this.routerAlpha = 0;
    this.router.setScene(this.T, geo ? { tier: geo.tier } : null);
  }

  /**
   * A card's copper (card3d.ts): its lit lanes over the card's component side, in `parent` (the frame the card's parts stand in; the lanes' drawing is layout's, y down) at depth `z`. The
   * frames and words the card's die view sends run on them (nictrace.ts), in the motherboard's colours.
   */
  traces(parent: threeTypes.Object3D, slot: string, { lanes, z, band }: TracesAt): void {
    if (lanes.media.length > 0 || lanes.host.length > 0) {
      this.nicTrace.add(slot, lanes, { parent, z, band });
    }
  }

  /** Show the live layer of the `kind` view on the face `at.rect` (layout units) at depth `at.z` under `parent`: it shows, moves and turns with it. */
  face(parent: threeTypes.Object3D, kind: faceTypes.ChipKind, at: faceTypes.FaceAt): void {
    this.faces.push(makeFace(parent, kind, at));
  }

  /** A snapshot: each view's replay gets its part (the 2D's `Live.update` and `DieView.update`). */
  update(s: Snapshot | null): void {
    if (s === this.snap) {
      return;
    }
    this.snap = s;
    this.die.update(s, false, this.t);
    this.gpu.update(s?.gpus, s?.devices, machineLive(s));
    this.npu.update(s?.npus);
    this.tpm.update(s?.tpm);
    this.helper.update(machineLive(s) ? s?.helper : null);
    this.nic.update(s);
    this.router.update(s);
    this.nicTrace.power(railLevels(s));
    this.nicTrace.stream(copiesOf(machineLive(s) ? s?.gpus : []));
    if (!machineLive(s)) {
      this.nicTrace.still();
    }
  }

  /**
   * Per frame, after the camera and the parts' poses (`Machine3D.lod`): the views' zoom and view from the camera and their replays on by `dt` (game
   * seconds, eased by the zoom), then each face that shows draws the part of it in view.
   */
  frame(cam: threeTypes.PerspectiveCamera, H: number, { dt, paused, dpr }: FrameStep): void {
    this.t += dt * 1000;
    cam.updateMatrixWorld();
    const now = performance.now(),
      eye = { cam, H };
    this.frameDie(eye, paused);
    const lod = zoomCards(eye, { gpu: this.gpu, npu: this.npu, tpm: this.tpm, helper: this.helper }, this.budget);
    sightNics(eye, this.faces, { nic: this.nic, alphas: this.nicAlpha });
    this.tpm.frame(dt, true, { paused, lod });
    this.helper.frame(dt, { paused, lod });
    this.nic.frame(dt, true, paused);
    this.nicTrace.frame(this.nic.clock, { ...eye, dpr, halo: this.live.halo, rail: railLight(now) });
    this.gpu.frame(dt, true, paused, lod);
    this.npu.frame(dt, true, { paused, lod });
    this.sightRouter(eye);
    this.router.frame(dt, true, paused);
    for (const f of this.faces) {
      this.draw(f, eye, { dpr, now });
    }
  }

  /** The die: its zoom, and its tiles' and wash's by the view, as board.ts gives them, read in the die's own frame (its face's parent is drawn at `CPU_S` of it). */
  private frameDie(eye: viewTypes.Eye, paused: boolean): void {
    const f = this.faces.find((x) => x.kind === 'die');
    if (!this.src.cpuSpec || !f) {
      return;
    }
    const { zoom, seen, view, alpha } = dieSight(eye, f, DIE_PLAN);
    this.dieAlpha = alpha;
    this.die.setZoom(zoom, seen, view);
    this.die.frame(this.t, paused, alpha > 0.01 && shown(f.parent));
  }

  /** The router SoC's die: read in its own frame as the NIC's is (it stands up with its board, and its lid, which hides it, fades over the die view's band). */
  private sightRouter(eye: viewTypes.Eye): void {
    const f = this.src.routerGeo ? this.faces.find((x) => x.kind === 'router') : undefined;
    if (!f) {
      return;
    }
    const { alpha, ...sight } = viewSight(eye, f);
    this.routerAlpha = alpha;
    this.router.setSight(sight);
  }

  /** The id of the part of a die under the screen point (`hitFaces`). */
  hitAt(cam: threeTypes.PerspectiveCamera, H: number, at: { x: number; y: number }): string | null {
    return hitFaces({ cam, H }, { faces: this.faces, src: this.src }, at);
  }

  private viewOf(kind: faceTypes.ChipKind): Container {
    const views: Record<faceTypes.ChipKind, { root: Container }> = {
      die: this.die,
      gpu: this.gpu,
      npu: this.npu,
      tpm: this.tpm,
      helper: this.helper,
      nic: this.nic,
      router: this.router,
    };
    return views[kind].root;
  }

  /** How much of a face shows. */
  private alphaOf(f: faceTypes.Face): number {
    const slot = f.slot ?? '';
    const alphas: Record<faceTypes.ChipKind, () => number> = {
      die: () => this.dieAlpha,
      router: () => this.routerAlpha,
      nic: () => this.nicAlpha.get(slot) ?? 0,
      gpu: () => 1,
      npu: () => 1,
      tpm: () => 1,
      helper: () => 1,
    };
    return alphas[f.kind]();
  }

  /** Draw a face's live layer: the part of it in view (in its own frame: a card may still be turning), at the screen's density. */
  private draw(f: faceTypes.Face, { cam, H }: viewTypes.Eye, { dpr, now }: { dpr: number; now: number }): void {
    const opacity = this.alphaOf(f);
    if (opacity <= 0.01 || !shown(f.parent)) {
      f.mesh.visible = false;
      return;
    }
    if (now - f.at < this.live.ms) {
      return;
    }
    const v = viewOn(cam, H, { z: f.z, inv: frameOf(f.parent) }),
      crop = liveCrop(f.rect, v.rect);
    if (!crop || v.zoom <= 0) {
      f.mesh.visible = false;
      return;
    }
    const px = livePx(crop, v.zoom * dpr, { max: this.live.px });
    if (paintFace(f, this.viewOf(f.kind), { crop, px, opacity })) {
      f.at = now;
    } else {
      f.mesh.visible = false;
    }
  }

  private drop(): void {
    for (const f of this.faces) {
      freeFace(f);
    }
    this.faces = [];
  }

  /** The dies rest: no live layer shows until the next `frame` (a PC out of focus, `world/pcpark.ts`). */
  rest(): void {
    hideFaces(this.faces);
    this.nicTrace.still();
  }

  dispose(): void {
    this.drop();
    this.die.clear();
    this.nicTrace.clear();
    this.router.setScene(this.T, null);
  }
}
