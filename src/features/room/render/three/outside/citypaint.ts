// One picture of the city out of the window (`view.ts`): its size, its target, the draw of all of it at once, and the window's quad set to show it.
/* oxlint-disable import/max-dependencies -- it leads each part of a picture */
import { HalfFloatType, PerspectiveCamera, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { initWithoutSpareDepth } from '@/core/render/three/targetdepth';
import { CityDraw } from './citydraw';
import { MEDIUM_SUPER } from './detail';
import type * as detailTypes from './detail';
import { lensOf } from './focus';
import type * as focusTypes from './focus';
import type { GlassFrame } from './glasspass';
import { sizeOf } from './picture';
import type * as pictureTypes from './picture';
import { superFor } from './quad';
import type * as quadTypes from './quad';
import { SunShares } from './sunshares';
import type { Look } from './viewtypes';
import { seenBy } from './warp';
import type * as warpTypes from './warp';
import type * as windowboxTypes from './windowbox';

/** A picture: its target, its place, the eye it is drawn for, and its lens. */
export interface Run {
  plate: warpTypes.Plate;
  target: WebGLRenderTarget;
  size: pictureTypes.PictureSize;
  crop: windowboxTypes.Crop;
  lens: focusTypes.Lens;
}

export abstract class CityPaint extends CityDraw {
  abstract readonly mesh: quadTypes.QuadMesh;
  abstract readonly detail: detailTypes.CityDetail;
  /** The sun's map is drawn in a frame of its own: with a camera that sees next to nothing, into a target that nothing reads. */
  private readonly blind = new PerspectiveCamera(1, 1, 1, 2);
  private readonly blindTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  protected readonly sunShares = new SunShares();

  protected pictureSize({ samples, fw, fh }: Look, crop: windowboxTypes.Crop): pictureTypes.PictureSize {
    // (supersampled, less at Medium, then at most 2 samples each; never fewer pixels than the frame has)
    const cap = this.detail === 'medium' ? MEDIUM_SUPER : Infinity;
    const ss = samples > 0 && !this.off.has('flat') ? Math.min(superFor(fw, fh), cap) : 1;
    return sizeOf(crop, ss, Math.min(samples, 2));
  }

  /** What the city mirrors of the sky, once that has changed. */
  protected mirrored(renderer: threeTypes.WebGLRenderer): void {
    if (this.envDirty) {
      this.envDirty = false;
      this.env.update(renderer, this.scene);
    }
  }

  /** What is noted of a picture drawn now (`cam`: as the city's camera stands) for the room camera `eye`. */
  protected plateFor(eye: threeTypes.PerspectiveCamera, frame: string): warpTypes.Plate {
    return { clip: seenBy(this.cam), eye: seenBy(eye), frame };
  }

  /** Draws the city whole into the picture's target, which has `spare` frame pixels over it each way. */
  protected drawWhole(renderer: threeTypes.WebGLRenderer, look: Look, spare = 0): Run {
    const size = this.pictureSize(look, look.crop),
      { sun } = this.lights;
    const target = this.picture.fit(size, spare * size.ss);
    initWithoutSpareDepth(renderer, target);
    const shadowNow = this.stage({ ...look, size });
    this.cloudStep(renderer);
    this.mirrored(renderer);
    sun.shadow.autoUpdate = shadowNow;
    CityDraw.clear(renderer, target, size);
    renderer.render(this.scene, this.cam);
    sun.shadow.autoUpdate = false;
    if (shadowNow) {
      this.sunMap.drawn();
    }
    return this.runOf(look, { target, size, crop: look.crop });
  }

  /** A picture for this frame's eye (the city's camera stands for it), with its lens. */
  protected runOf(look: Look, picture: Pick<Run, 'target' | 'size' | 'crop'>): Run {
    const lens = lensOf(look, this.mesh, picture.size.ss);
    return { ...picture, plate: this.plateFor(look.camera, look.frame), lens };
  }

  /** What the room in the glass is drawn for. */
  protected glassOf({ camera, fw, fh, moved }: Look): GlassFrame {
    return { at: this.mirrorAt, camera, mesh: this.mesh, quad: this.quad, fw, fh, moved };
  }

  /** The window shows the picture of `run`: its lens and its glow, and where the quad finds it. */
  protected reveal(renderer: threeTypes.WebGLRenderer, { fh }: Look, { target, size, crop, lens }: Run): void {
    const u = this.quad.uniforms;
    this.target = target;
    this.develop(renderer, { target, w: size.rw, h: size.rh, ...lens });
    u.tOut.value = target.texture;
    u.off.value.set(crop.rx, fh - crop.ry - size.rh / size.ss);
    u.ss.value = size.ss;
    u.inv.value.set(1 / target.width, 1 / target.height);
    u.fit.value.set(size.rw / target.width, size.rh / target.height);
  }

  /** The city cut to what the camera or the sun sees. */
  private cutForSun(): void {
    this.cull.cut({ cam: this.cam, sun: this.lights.sun, shadowNow: true, sweeps: this.sweeps, fleet: this.fleet });
  }

  /** A render that draws the sun's shadow map and next to nothing else. */
  private drawMap(renderer: threeTypes.WebGLRenderer): void {
    const { sun } = this.lights,
      was = renderer.getRenderTarget();
    sun.shadow.autoUpdate = true;
    renderer.setRenderTarget(this.blindTarget);
    renderer.render(this.scene, this.blind);
    sun.shadow.autoUpdate = false;
    renderer.setRenderTarget(was);
  }

  /** The sun's shadow map, in a frame of its own. */
  protected sunAlone(renderer: threeTypes.WebGLRenderer): void {
    this.cutForSun();
    this.drawMap(renderer);
    this.sunMap.drawn();
  }

  /** The next share of the sun's shadow map (`sunshares.ts`). */
  protected sunShare(renderer: threeTypes.WebGLRenderer): void {
    const { shadow } = this.lights.sun;
    if (!this.sunShares.busy) {
      if (!shadow.map) {
        // (a new map: there is no last one to show meanwhile)
        this.sunAlone(renderer);
        return;
      }
      this.sunShares.begin(this.scene, shadow, () => {
        this.cutForSun();
      });
      this.sunMap.drawn();
    }
    this.sunShares.step(renderer, shadow, () => {
      this.drawMap(renderer);
    });
  }

  /** Frees the sun's own targets. */
  protected freeBlind(): void {
    this.blindTarget.dispose();
    this.sunShares.dispose();
  }
}
