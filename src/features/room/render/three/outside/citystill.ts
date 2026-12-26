// The city at Low and at Medium (`view.ts`): a picture of what stands still, and over it on each frame what moves (`livelayer.ts`). The towers,
// the streets and the trees are nearly all of what the city costs, the traffic next to nothing. So the traffic moves on every frame and at the
// frame's own size, also on a GPU that cannot draw the whole city each frame. An eye that moves has the whole city drawn on each frame.
// The still picture is drawn again when the hour's light has gone on a step, a strip of it a frame, so no frame pays for all of it.
import { PerspectiveCamera, Scene } from 'three';
import type * as threeTypes from 'three';
import { holdShadowMaps } from '@/core/render/three/shadowhold';
import { CityDraw } from './citydraw';
import { CityFlow } from './cityflow';
import type { Run } from './citypaint';
import { LIVE, LiveLayer } from './livelayer';
import type { Look } from './viewtypes';

/** The still picture is drawn in this many strips, one a frame. */
export const STRIPS = 12;
/** A still picture this many hours old is not patched up in strips: the hour was set, or the city was long out of sight. */
const OLD_H = 0.25;

/** A still picture: the camera it was drawn with and what that sees, and its hour. */
interface Still {
  run: Run;
  cam: PerspectiveCamera;
  seen: threeTypes.Frustum;
  hour: number;
}
/** One under way: the strip that comes next. */
interface Strips extends Still {
  at: number;
}

/** A camera that sees as `cam` does now. */
function heldAs(cam: PerspectiveCamera): PerspectiveCamera {
  const c = new PerspectiveCamera().copy(cam, false);
  c.matrixWorld.copy(cam.matrixWorld);
  c.matrixWorldInverse.copy(cam.matrixWorldInverse);
  return c;
}

/** `cam` for its picture's columns of pixels from `x0` to `x1` alone. */
function columnsOf(cam: PerspectiveCamera, x0: number, x1: number): PerspectiveCamera {
  const c = heldAs(cam),
    { view } = cam;
  if (view) {
    c.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX + x0, view.offsetY, x1 - x0, view.height);
  }
  return c;
}

/** The hours from `a` to `b`, the short way round the clock. */
const apart = (a: number, b: number): number => 12 - Math.abs(12 - Math.abs(a - b));

export abstract class CityStill extends CityFlow {
  /** The city is drawn in the two layers. */
  protected split = false;
  private still: Still | null = null;
  private strips: Strips | null = null;
  private readonly over = new LiveLayer();
  /** Nothing: a draw of it copies a target's samples to its texture. */
  private readonly nothing = new Scene();

  /** What moves goes in the camera's own layer, which the lights light too. The sky is in both: its clouds and its aircraft move. */
  protected splitLayers(): void {
    this.split = true;
    for (const o of [...this.fleet.live, this.signals.mesh, ...(this.parts['steam'] ?? [])]) {
      o.layers.set(LIVE);
    }
    for (const o of [this.dome, ...this.lamps, ...Object.values(this.lights)]) {
      o.layers.enable(LIVE);
    }
  }

  /** A picture is under way: the scene's light holds until it is done. */
  protected get busy(): boolean {
    return this.run !== null || this.strips !== null || this.sunShares.busy;
  }

  protected override drop(): void {
    if (this.sunShares.busy) {
      this.sunShares.drop();
      this.sunMap.ask();
    }
    if (this.strips) {
      this.strips = null;
      this.stale = true;
      this.apply(this.at.hour, this.at.t);
    }
    super.drop();
  }

  /** One frame of the two layers. `stands`: the eye is where it was on the last one. */
  protected layered(
    renderer: threeTypes.WebGLRenderer,
    room: threeTypes.Scene,
    { look, stands }: { look: Look; stands: boolean },
  ): void {
    const was = renderer.getRenderTarget(),
      { still } = this;
    this.age = 0;
    const keeps =
      stands &&
      still?.run.plate.frame === look.frame &&
      apart(still.hour, this.at.hour) < OLD_H &&
      this.strip(renderer, look);
    if (!keeps) {
      this.drop();
      this.take(this.stillOf(this.drawWhole(renderer, look)));
    }
    this.drawLive(renderer, look, keeps);
    if (keeps) {
      this.flowGlass(renderer, room, look);
    } else {
      this.glass.draw(renderer, room, this.glassOf(look));
    }
    renderer.setRenderTarget(was);
    this.quad.uniforms.warped.value = 0;
    this.live = look.camera;
  }

  /** The picture of `run`, as the city's camera and its light stand now. */
  private stillOf(run: Run): Still {
    this.stale = false;
    return { run, cam: heldAs(this.cam), seen: this.cull.seen.clone(), hour: this.at.hour };
  }

  /** `still` is whole: it shows from now on. */
  private take(still: Still): void {
    this.picture.finish(still.run.target);
    this.still = still;
  }

  /** The window has the still picture with what moves over it. `kept`: the traffic and the clouds have not gone on yet in this frame. */
  private drawLive(renderer: threeTypes.WebGLRenderer, look: Look, kept: boolean): void {
    if (!this.still) {
      return;
    }
    const { run, cam, seen } = this.still,
      { size, target } = run;
    if (kept) {
      this.drive(seen);
      this.cloudStep(renderer);
    }
    holdShadowMaps(renderer.shadowMap, () => {
      const picture = { still: target, cam, w: size.rw, h: size.rh };
      this.reveal(renderer, look, {
        ...this.runOf(look, run),
        target: this.over.draw(renderer, this.scene, picture),
      });
    });
  }

  /** The next strip of the next still picture. False when it must be drawn whole. */
  private strip(renderer: threeTypes.WebGLRenderer, look: Look): boolean {
    const { sun } = this.lights;
    if (!this.strips) {
      if (this.sunShares.busy || this.sunMap.due(sun.castShadow, sun.intensity)) {
        this.sunShare(renderer);
        this.stale = true;
        return true;
      }
      if (!this.stale) {
        return true;
      }
      const size = this.pictureSize(look, look.crop),
        target = this.picture.under(size);
      if (!target) {
        return false;
      }
      this.stage({ ...look, size });
      this.mirrored(renderer);
      const run = this.runOf(look, { target, size, crop: look.crop });
      this.strips = { ...this.stillOf(run), at: 0 };
      CityDraw.clear(renderer, target, size);
    }
    this.drawStrip(renderer, this.strips);
    return true;
  }

  private drawStrip(renderer: threeTypes.WebGLRenderer, strips: Strips): void {
    const { target, size } = strips.run,
      { samples } = target,
      auto = renderer.autoClear,
      x0 = Math.round((size.rw * strips.at) / STRIPS),
      x1 = Math.round((size.rw * ++strips.at) / STRIPS);
    // (a strip has only what stands in it: the triangles are a large share of the cost)
    const { sun } = this.lights,
      cam = columnsOf(strips.cam, x0, x1);
    this.cull.cut({ cam, sun, shadowNow: false, sweeps: this.sweeps, fleet: this.fleet });
    renderer.autoClear = false;
    target.scissor.set(x0, 0, x1 - x0, size.rh);
    renderer.setRenderTarget(target);
    // (three copies the samples to the texture after each draw. The window reads the last picture there until this one is whole: a target with
    // no samples to its name is not copied)
    target.samples = 0;
    holdShadowMaps(renderer.shadowMap, () => {
      renderer.render(this.scene, strips.cam);
    });
    target.samples = samples;
    if (strips.at === STRIPS) {
      // (that copy keeps to the scissor too: it is made for the whole picture)
      target.scissor.set(0, 0, size.rw, size.rh);
      renderer.setRenderTarget(target);
      renderer.render(this.nothing, strips.cam);
      this.strips = null;
      this.take(strips);
    }
    renderer.autoClear = auto;
  }

  /** Frees every target the window's picture goes through. */
  protected freeTargets(): void {
    this.picture.dispose();
    this.glow.dispose();
    this.focus.dispose();
    this.cloud.dispose();
    this.glass.dispose();
    this.over.dispose();
    this.freeBlind();
  }
}
