// The city's picture spread over the frames (`view.ts`): each picture takes `every` frames, a share of its draws a frame (`slices.ts`), so no
// frame pays for a whole city. The window shows the last finished picture; while the eye moves, the quad sees it from this frame's eye
// (`warp.ts`), and the next one is drawn for where the eye will be (`eyepath.ts`). What this cannot show (a jump, a new size, an eye that
// outruns the picture's edge, a frame that comes alone) is drawn whole at once.
/* oxlint-disable import/max-dependencies -- it leads each part of the picture through its frames */
import { HalfFloatType, Matrix4, PerspectiveCamera, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { CityDraw } from './citydraw';
import { MEDIUM_SUPER } from './detail';
import type * as detailTypes from './detail';
import { EyePath } from './eyepath';
import { lensOf } from './focus';
import type * as focusTypes from './focus';
import type { GlassFrame } from './glasspass';
import { Pace } from './pace';
import { poseOutside, sizeOf } from './picture';
import type * as pictureTypes from './picture';
import { superFor } from './quad';
import type * as quadTypes from './quad';
import { Slices } from './slices';
import type { Look } from './viewtypes';
import { covers, depthOfPlate, seenBy, warpOf } from './warp';
import type * as warpTypes from './warp';
import { cropOf, growCrop, nearly, screenBox } from './windowbox';
import type * as windowboxTypes from './windowbox';

/**
 * The frame's pixels a picture holds past the window's box on each side, for the eye's next steps. The widest first: a target too small for it
 * takes the next. (By fours: the picture's scale goes in quarters, so its pixels stay at the same places in the window's.)
 */
const MARGINS = [32, 16, 8, 0];
/** The frame's pixels a picture may miss at the window's edge: they show its last row. */
const SLACK_PX = 3;

/** A picture under way: what it will be, and its lens. */
interface Run {
  plate: warpTypes.Plate;
  target: WebGLRenderTarget;
  size: pictureTypes.PictureSize;
  crop: windowboxTypes.Crop;
  lens: focusTypes.Lens;
}

export abstract class CityFlow extends CityDraw {
  abstract readonly mesh: quadTypes.QuadMesh;
  abstract readonly detail: detailTypes.CityDetail;
  protected readonly pace = new Pace();
  /** May a moving eye see its last picture warped while the frames come fast? Off: thin edges differ a little then, so each frame is drawn. */
  protected warps = false;
  /** The picture the window shows, and the one under way (the scene holds its frame until it is done). */
  protected plate: warpTypes.Plate | null = null;
  protected run: Run | null = null;
  /** The frames (`frame`) since the last `draw`. */
  protected ticks = 0;
  private readonly slices = new Slices();
  private readonly path = new EyePath();
  private readonly seenFrom = new PerspectiveCamera();
  private readonly warp = new Matrix4();
  /** The sun's map is drawn in a frame of its own: with a camera that sees next to nothing, into a target that nothing reads. */
  private readonly blind = new PerspectiveCamera(1, 1, 1, 2);
  private readonly blindTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType });

  /** The hour's and the clock's changes to the scene (`frame`). */
  protected abstract apply(hour: number, t: number): void;

  /** The picture under way is given up: the scene takes the frame it was held from. */
  protected drop(): void {
    if (this.run) {
      this.run = null;
      this.apply(this.at.hour, this.at.t);
    }
  }

  private pictureSize({ samples, fw, fh }: Look, crop: windowboxTypes.Crop): pictureTypes.PictureSize {
    // (supersampled, less at Medium, then at most 2 samples each)
    const cap = this.detail === 'medium' ? MEDIUM_SUPER : Infinity;
    const ss = samples > 0 && !this.off.has('flat') ? Math.min(superFor(fw, fh), cap) : 1;
    return sizeOf(crop, ss, Math.min(samples, 2));
  }

  /** The sky for the next picture: a strip of its clouds, and what the city mirrors of it once it has changed. */
  private skies(renderer: threeTypes.WebGLRenderer): void {
    this.cloudStep(renderer);
    if (this.envDirty) {
      this.envDirty = false;
      this.env.update(renderer, this.scene);
    }
  }

  /** What is noted of a picture drawn now (`cam`: as the city's camera stands) for the room camera `eye`. */
  private plateFor(eye: threeTypes.PerspectiveCamera, frame: string): warpTypes.Plate {
    const { near, far } = this.cam;
    return { clip: seenBy(this.cam), near, far, eye: seenBy(eye), frame, deep: this.warping };
  }

  /** A moving eye sees its last picture warped now. */
  private get warping(): boolean {
    return this.warps && this.pace.quick;
  }

  /** Draws the picture whole, and the room in the glass over it. */
  protected paint(renderer: threeTypes.WebGLRenderer, room: threeTypes.Scene, look: Look): void {
    const size = this.pictureSize(look, look.crop),
      { sun } = this.lights;
    const target = this.picture.fit(size);
    const shadowNow = this.stage({ ...look, size });
    this.skies(renderer);
    const was = renderer.getRenderTarget(),
      plate = this.plateFor(look.camera, look.frame);
    sun.shadow.autoUpdate = shadowNow;
    CityDraw.clear(renderer, target, size);
    target.resolveDepthBuffer = plate.deep;
    renderer.render(this.scene, this.cam);
    sun.shadow.autoUpdate = false;
    if (shadowNow) {
      this.sunMap.drawn();
    }
    const lens = lensOf(look, this.mesh, size.ss);
    this.finish(renderer, look, { plate, target, size, crop: look.crop, lens });
    this.glass.draw(renderer, room, this.glassOf(look));
    renderer.setRenderTarget(was);
    this.quad.uniforms.warped.value = 0;
    this.live = look.camera;
  }

  /** What the room in the glass is drawn for. */
  private glassOf({ camera, fw, fh, moved }: Look): GlassFrame {
    return { at: this.mirrorAt, camera, mesh: this.mesh, quad: this.quad, fw, fh, moved };
  }

  /** The window has the picture of `run`: its lens and its glow, and where the quad finds it. */
  private finish(renderer: threeTypes.WebGLRenderer, { fh }: Look, run: Run): void {
    const { plate, target, size, crop, lens } = run,
      u = this.quad.uniforms;
    this.plate = plate;
    this.picture.finish(target);
    this.target = target;
    this.develop(renderer, { target, w: size.rw, h: size.rh, ...lens });
    u.tOut.value = target.texture;
    u.off.value.set(crop.rx, fh - crop.ry - size.rh / size.ss);
    u.ss.value = size.ss;
    u.inv.value.set(1 / target.width, 1 / target.height);
    u.fit.value.set(size.rw / target.width, size.rh / target.height);
    u.tDepth.value = plate.deep ? target.depthTexture : null;
    u.depthK.value.set(...depthOfPlate(plate));
  }

  /** Notes this frame's eye for the pictures to come. `follows`: the last frame drew too. */
  protected note(camera: threeTypes.PerspectiveCamera, follows: boolean): void {
    this.path.note(camera, follows);
  }

  /**
   * One frame of the flow: a share of the next picture, and the window's last one as this frame's eye sees it. False when the picture must be
   * drawn whole.
   */
  protected flow(renderer: threeTypes.WebGLRenderer, room: threeTypes.Scene, look: Look): boolean {
    const { plate } = this;
    // (while the frames come slowly each frame of a moving eye is drawn: a picture some long frames old would swim)
    if (!plate || plate.frame !== look.frame || (look.moved && !this.warping)) {
      return false;
    }
    if (!this.reaches(this.run && this.slices.last ? this.run.plate : plate, look)) {
      return false;
    }
    if (!this.run && (this.age >= this.every || !nearly(plate.eye, this.eye.now))) {
      if (this.sunMap.due(this.lights.sun.castShadow, this.lights.sun.intensity)) {
        this.sunAlone(renderer);
      } else if (!this.begin(renderer, look)) {
        return false;
      }
    }
    if (this.run) {
      this.step(renderer, look, this.run);
    }
    const was = renderer.getRenderTarget();
    this.glass.flow(renderer, room, {
      ...this.glassOf(look),
      ahead: (frames) => this.path.ahead(look.camera, frames),
    });
    renderer.setRenderTarget(was);
    this.show(look);
    return true;
  }

  /** Starts a picture. False when its target cannot hold it. */
  private begin(renderer: threeTypes.WebGLRenderer, look: Look): boolean {
    const n = this.every,
      // (it shows from the frame of its last share until the next one is done)
      eye = look.moved ? this.path.ahead(look.camera, 1.5 * (n - 1)) : look.camera,
      box = look.moved ? screenBox(this.mesh, eye) : look.box,
      seen = look.moved ? cropOf(box, look) : look.crop;
    if (!seen) {
      return false;
    }
    for (const px of this.warping ? MARGINS : [0]) {
      const crop = growCrop(seen, px),
        size = this.pictureSize(look, crop),
        target = this.picture.under(size);
      if (target) {
        const was = renderer.getRenderTarget();
        this.age = 0;
        // (a frame drawn whole after this one does not hold on to an older picture's box)
        this.boxFrame = '';
        this.stage({ ...look, camera: eye, box, crop, size });
        this.skies(renderer);
        this.run = {
          plate: this.plateFor(eye, look.frame),
          target,
          size,
          crop,
          lens: lensOf(look, this.mesh, size.ss),
        };
        this.slices.begin(this.scene, n);
        CityDraw.clear(renderer, target, size);
        renderer.setRenderTarget(was);
        return true;
      }
    }
    return false;
  }

  /** Draws the next share of the picture under way; after the last one the window has it. */
  private step(renderer: threeTypes.WebGLRenderer, look: Look, run: Run): void {
    const { target, plate } = run,
      { samples } = target,
      { last } = this.slices,
      was = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    // (three copies the samples to the texture after each draw. The window reads the last picture there until this one is whole: a target with
    // no samples to its name is not copied)
    target.samples = last ? samples : 0;
    target.resolveDepthBuffer = plate.deep;
    this.slices.next(() => {
      renderer.render(this.scene, this.cam);
    });
    target.samples = samples;
    renderer.autoClear = auto;
    if (last) {
      this.run = null;
      this.finish(renderer, look, run);
    }
    renderer.setRenderTarget(was);
  }

  /** The sun's shadow map, in a frame of its own. */
  private sunAlone(renderer: threeTypes.WebGLRenderer): void {
    const { sun } = this.lights,
      was = renderer.getRenderTarget();
    this.cull.cut({ cam: this.cam, sun, shadowNow: true, sweeps: this.sweeps, fleet: this.fleet });
    sun.shadow.autoUpdate = true;
    renderer.setRenderTarget(this.blindTarget);
    renderer.render(this.scene, this.blind);
    sun.shadow.autoUpdate = false;
    renderer.setRenderTarget(was);
    this.sunMap.drawn();
  }

  /** The window shows its picture as this frame's eye sees it. */
  private show(look: Look): void {
    const { plate, quad } = this,
      u = quad.uniforms;
    if (!plate) {
      return;
    }
    this.reaches(plate, look);
    u.warped.value = nearly(plate.eye, this.eye.now) ? 0 : 1;
    u.warp.value.copy(this.warp);
    u.frame.value.set(look.fw, look.fh);
    this.live = look.camera;
  }

  /** Does `plate` hold what shows in the window from this frame's eye? Sets `warp`, the way from the frame to it. */
  private reaches(plate: warpTypes.Plate, { camera, crop, fw, fh }: Look): boolean {
    if (nearly(plate.eye, this.eye.now)) {
      return true;
    }
    if (!plate.deep) {
      return false;
    }
    const c = this.seenFrom;
    poseOutside(c, camera);
    c.projectionMatrix.copy(camera.projectionMatrix);
    warpOf(plate, c, this.warp);
    const part = {
      x0: (crop.rx / fw) * 2 - 1,
      x1: (crop.rr / fw) * 2 - 1,
      y0: 1 - (crop.rb / fh) * 2,
      y1: 1 - (crop.ry / fh) * 2,
    };
    return covers(this.warp, part, (2 * SLACK_PX) / fh);
  }

  /** Frees the flow's own target. */
  protected freeFlow(): void {
    this.blindTarget.dispose();
  }
}
