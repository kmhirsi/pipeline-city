// The city's picture spread over the frames (`view.ts`): each picture takes `every` frames, a share of its draws a frame (`slices.ts`), so no
// frame pays for a whole city. The window shows the last finished picture; while the eye moves, the quad sees it from this frame's eye
// (`warp.ts`), and the next one is drawn for where the eye will be (`eyepath.ts`). What this cannot show (a jump, a new size, an eye that
// outruns the picture's edge, a frame that comes alone) is drawn whole at once.
import { Matrix4, PerspectiveCamera } from 'three';
import type * as threeTypes from 'three';
import { CityDraw } from './citydraw';
import { CityPaint } from './citypaint';
import type * as citypaintTypes from './citypaint';
import { EyePath } from './eyepath';
import { Pace } from './pace';
import { poseOutside } from './picture';
import { Slices } from './slices';
import type { Look } from './viewtypes';
import { covers, warpOf } from './warp';
import type * as warpTypes from './warp';
import { cropOf, growCrop, nearly, screenBox } from './windowbox';

/**
 * The frame's pixels a picture holds past the window's box on each side, for the eye's next steps. The widest first: a target too small for it
 * takes the next. (By fours: the picture's scale goes in quarters, so its pixels stay at the same places in the window's.)
 */
const WIDEST = 32,
  MARGINS = [WIDEST, 16, 8, 0];
type Run = citypaintTypes.Run;

/** The frame's pixels a picture may miss at the window's edge: they show its last row. */
const SLACK_PX = 3;

export abstract class CityFlow extends CityPaint {
  protected readonly pace = new Pace();
  /** May a moving eye see its last picture warped while the frames come fast (the owner's call, 2026-12-26)? Off: each frame is drawn. */
  protected warps = true;
  /** The picture the window shows, and the one under way (the scene holds its frame until it is done). */
  protected plate: warpTypes.Plate | null = null;
  protected run: Run | null = null;
  /** The frames (`frame`) since the last `draw`. */
  protected ticks = 0;
  private readonly slices = new Slices();
  private readonly path = new EyePath();
  private readonly seenFrom = new PerspectiveCamera();
  private readonly warp = new Matrix4();

  /** The hour's and the clock's changes to the scene (`frame`). */
  protected abstract apply(hour: number, t: number): void;

  /** The picture under way is given up: the scene takes the frame it was held from. */
  protected drop(): void {
    if (this.run) {
      this.run = null;
      this.apply(this.at.hour, this.at.t);
    }
  }

  /** A moving eye sees its last picture warped now. */
  private get warping(): boolean {
    return this.warps && this.pace.quick;
  }

  /** Draws the picture whole, and the room in the glass over it: a lot of it a frame when this frame `follows` another of the same eye. */
  protected paint(
    renderer: threeTypes.WebGLRenderer,
    room: threeTypes.Scene,
    { look, follows }: { look: Look; follows: boolean },
  ): void {
    const was = renderer.getRenderTarget();
    this.finish(renderer, look, this.drawWhole(renderer, look, this.warps ? 2 * WIDEST : 0));
    this.glassFrame(renderer, room, { look, follows });
    renderer.setRenderTarget(was);
    this.quad.uniforms.warped.value = 0;
    this.live = look.camera;
  }

  /** The window has the picture of `run`. */
  private finish(renderer: threeTypes.WebGLRenderer, look: Look, run: Run): void {
    this.plate = run.plate;
    this.picture.finish(run.target);
    this.reveal(renderer, look, run);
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
        // (a picture a frame: no frame goes without its own, so the map is drawn with it)
        if (this.every === 1) {
          return false;
        }
        this.sunAlone(renderer);
      } else if (!this.begin(renderer, look)) {
        return false;
      }
    }
    if (this.run) {
      this.step(renderer, look, this.run);
    }
    const was = renderer.getRenderTarget();
    this.flowGlass(renderer, room, look);
    renderer.setRenderTarget(was);
    this.show(look);
    return true;
  }

  /** The room in the glass: a lot of its picture when this frame `follows` another, so slow frames do not pay for all of it. Else whole. */
  protected glassFrame(
    renderer: threeTypes.WebGLRenderer,
    room: threeTypes.Scene,
    { look, follows }: { look: Look; follows: boolean },
  ): void {
    if (follows) {
      this.flowGlass(renderer, room, look);
    } else {
      this.glass.draw(renderer, room, this.glassOf(look));
    }
  }

  /** The room in the glass, a lot of its picture a frame. */
  protected flowGlass(renderer: threeTypes.WebGLRenderer, room: threeTypes.Scene, look: Look): void {
    this.glass.flow(renderer, room, {
      ...this.glassOf(look),
      ahead: (frames) => this.path.ahead(look.camera, frames),
    });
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
    // (a picture done in this frame is not seen by a later eye: no margin)
    for (const px of this.warping && n > 1 ? MARGINS : [0]) {
      const crop = growCrop(seen, px),
        size = this.pictureSize(look, crop),
        target = this.picture.under(size);
      if (target) {
        const was = renderer.getRenderTarget();
        this.age = 0;
        // (a frame drawn whole after this one does not hold on to an older picture's box)
        this.boxFrame = '';
        this.stage({ ...look, camera: eye, box, crop, size });
        this.cloudStep(renderer);
        this.mirrored(renderer);
        this.run = { ...this.runOf(look, { target, size, crop }), plate: this.plateFor(eye, look.frame) };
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
    const { target } = run,
      { samples } = target,
      { last } = this.slices,
      was = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    // (three copies the samples to the texture after each draw. The window reads the last picture there until this one is whole: a target with
    // no samples to its name is not copied)
    target.samples = last ? samples : 0;
    this.slices.next(renderer.shadowMap, () => {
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
}
