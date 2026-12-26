// The hour's light on the city and the draw of its picture (`view.ts`).
import type * as threeTypes from 'three';
import { lightHour } from './hour';
import { aimCamera } from './picture';
import type * as pictureTypes from './picture';
import { GRID } from './plan';
import { SUPER, nightLookAt } from './quad';
import { skyUniformsOf } from './sky';
import type * as skyTypes from './sky';
import { SUN_STEPS } from './sunmap';
import { sunInSky, sunOutside } from './sunway';
import { ViewState } from './viewstate';
import type { Focused, Look } from './viewtypes';

/** The most the traffic moves on in one picture (s). */
const CATCH_UP = 0.5;

export class CityDraw extends ViewState {
  /** The hour and the clock of the last frame (another city takes the window at them). */
  at = { hour: 0, t: 0 };

  /** The GPU lost its pictures (a lost context): the sky's light, the sun's shadow and the window's picture are drawn again. */
  redrawAll(): void {
    this.key = -1;
    this.sunMap.ask();
    this.live = null;
  }

  /** One frame more. */
  protected count(hour: number, t: number): void {
    this.age++;
    this.at = { hour, t };
  }

  protected light(hour: number, sky: skyTypes.SkyUniforms): void {
    const { scene, haze, carLight, lampLight, lamps, lowLamps, off, leaf, facade, steam, kit } = this;
    const rig = { sky, scene, haze, leaf, facade, steam, lamps, lowLamps, kit, carLight, lampLight, off };
    const g = lightHour({ ...rig, ...this.lights }, hour);
    this.quad.uniforms.glowK.value = g.glowK;
    this.quad.uniforms.toe.value.set(g.toe[0], g.toe[1]);
    // the night's look (`quad.ts`) comes on with the lamps; the wide glow is High's (`glow.ts`)
    this.quad.uniforms.night.value = nightLookAt(hour);
    this.glow.wide = lowLamps === null;
    this.mirrorAt = g.mirrorAt;
  }

  /** Sets the camera outside and what it sees: the city as of this frame. True when the frame draws the sun's shadow map. */
  protected stage({ camera, fw, fh, box, crop, size }: Look & { size: pictureTypes.PictureSize }): boolean {
    const c = this.cam,
      { sun } = this.lights;
    aimCamera(c, { camera, nearest: box.nearest, fw, fh, crop, size });
    // (at Low, half a window pixel at any scale: a thin thing grows to one pixel of the window, as High's supersampled one; a whole 1x
    // pixel each side would draw it two pixels wide, twice as bold as High's)
    const per = fh * (this.lowLamps ? SUPER : size.ss);
    this.facade.pixel.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / c.zoom / per;
    this.dome.position.copy(c.position);
    // (a sun at 0 draws no shadow map: it waits for its first lit frame, `sunmap.ts`)
    const shadowNow = this.sunMap.due(sun.castShadow, sun.intensity);
    this.drive(this.cull.cut({ cam: c, sun, shadowNow, sweeps: this.sweeps, fleet: this.fleet }));
    // the leaves' light from behind, in the camera's frame
    const sd = sunOutside(this.key / SUN_STEPS);
    this.leaf.sunView.value.set(sd[0], sd[1], sd[2]).transformDirection(c.matrixWorldInverse);
    return shadowNow;
  }

  /**
   * The traffic on to the frame's clock, each car placed for the eye that sees `seen`, the signals lit (after a time out of sight it goes on from
   * where it was: it does not run after the clock). The moving cars are always for the eye's frustum alone: they cast no shadows in the sun's
   * map. Their distances run from the window's point, as the rings', the trees' and the parked cars' do (CITY-07): a car does not change its
   * model when the camera moves.
   */
  protected drive(seen: threeTypes.Frustum): void {
    const dt = this.ran < 0 ? 0.1 : Math.min(CATCH_UP, this.clock - this.ran);
    this.ran = this.clock;
    this.fleet.update(Math.max(0, dt), { x: GRID.av0, z: 0 }, seen);
    this.signals.update(this.traffic.t);
  }

  /** One more strip of the clouds' map (`cloudmap.ts`), for the sky to read: before the sky is drawn, into the picture or the environment. */
  protected cloudStep(renderer: threeTypes.WebGLRenderer): void {
    const sky = skyUniformsOf(this.sky.uniforms);
    this.cloud.step(renderer, { clock: this.clock, sun: sunInSky(this.key / SUN_STEPS), cover: sky.clouds.value }, sky);
  }

  /** An empty target for a picture of this size. */
  protected static clear(
    renderer: threeTypes.WebGLRenderer,
    t: threeTypes.WebGLRenderTarget,
    size: pictureTypes.PictureSize,
  ): void {
    t.viewport.set(0, 0, size.rw, size.rh);
    t.scissor.set(0, 0, size.rw, size.rh);
    t.scissorTest = true;
    renderer.setRenderTarget(t);
    renderer.clear();
  }

  /**
   * What a lens and the air add to a picture: it is soft when the eye looks at a thing in the room (`disc`: the radius of the lens's disc, in the
   * picture's pixels), with a glow round its bright things: the soft picture's own glow where the quad shows it alone.
   */
  protected develop(renderer: threeTypes.WebGLRenderer, picture: Focused): void {
    const { disc, soft } = picture,
      u = this.quad.uniforms;
    const blurred = soft > 0 && !this.off.has('focus') ? this.focus.run(renderer, picture, disc) : null;
    u.soft.value = blurred ? soft : 0;
    u.tSoft.value = blurred?.target.texture ?? null;
    if (u.glowK.value > 0) {
      const whole = blurred !== null && soft >= 1;
      this.glow.run(renderer, whole ? blurred : picture, whole);
      u.tGlow.value = this.glow.texture;
    }
  }
}
