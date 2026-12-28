/* oxlint-disable import/max-dependencies -- the view puts together each part of the city and its picture */
// The view out of the room's window: a real city in 3D (`plan.ts`), drawn from where the room's camera stands, moved out to the room's
// floor (`toOutside`), into a supersampled target the size of the window on screen, on each frame (`EVERY`), and only what the camera sees
// (`sweep.ts`). At Low and Medium what stands still is a picture of its own under what moves (`citystill.ts`). The window's quad shows the
// picture (`quad.ts`), so the perspective is the room camera's own. Its light: the hour's sky (`sky.ts`, also what its materials mirror),
// the sun with its shadows, the lamps and the lit windows at night (`lightsAt`), each sign's light on its wall (`signlight.ts`), the glow
// (`glow.ts`), the haze (`haze.ts`). The traffic moves on each frame (`traffic.ts`), steam rises off a few roofs (`steam.ts`). As the light
// goes the room shows faintly in the glass (`mirror.ts`). Another camera (the room's probe) sees the window as the sky's cube instead.
import { Vector2 } from 'three';
import type * as threeTypes from 'three';
import { startPassPrograms, startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { citySteps } from './citybuild';
import type * as citybuildTypes from './citybuild';
import { CityStill } from './citystill';
import { cityCuts, massDetail } from './detail';
import type * as detailTypes from './detail';
import { disposeKit } from './kit';
import { SUN_STEPS, shadowSize } from './sunmap';
import { seenPlan } from './seen';
import { heldTint, windowQuad } from './quad';
import type * as quadTypes from './quad';
import { outsideDraws } from './sight';
import type * as signlightTypes from './signlight';
import { skyUniformsOf } from './sky';
import type * as skyTypes from './sky';
import { disposeGeometries } from './parts';
import { massSteps } from './towers/rings';
import { EVERY, RAPID_EVERY } from './viewstate';
import type { Look, MakeOptions, Shot, ViewOptions } from './viewtypes';
import { cropOf, driftOf, screenBox } from './windowbox';

/**
 * The glass's share of the light: a neutral grey glass, the same at every hour, so the bright day keeps to the room's exposure and the night
 * city is as dim through it as the day's. The room's light from outside (the sky's, the sun's) takes the same share (`room3d/frame.ts`).
 */
export const GLASS_T = 0.47;

export { EVERY } from './viewstate';

/** The eye's move of the window's box (the frame's pixels) that has the picture drawn again at once. */
const HOLD_PX = 1;
/** At Low the steam, and at Low and Medium the leaves, the signs and the haze, stand at this clock (s), for good. */
const STILL_T = 0;

export class OutsideView extends CityStill {
  /** The quad in the window's opening (room units). */
  readonly mesh: quadTypes.QuadMesh;
  readonly detail: detailTypes.CityDetail;
  private readonly cuts: detailTypes.CityCuts;
  /** The buildings' detail (`massDetail`). */
  private readonly mass: detailTypes.CityDetail;

  /** The window's quad (room units: its middle, its size, the depth of the glass). */
  constructor(
    rect: quadTypes.WindowRect,
    { detail = 'high', cuts = cityCuts(detail), defer = false }: ViewOptions = {},
  ) {
    super();
    this.detail = detail;
    this.cuts = cuts;
    this.mass = massDetail(detail, cuts);
    const { quad, mesh } = windowQuad(rect, this.env.cube.texture, GLASS_T);
    this.quad = quad;
    this.mesh = mesh;
    mesh.onBeforeRender = (r, _s, camera) => {
      const live = camera === this.live && Boolean(this.target);
      this.quad.uniforms.live.value = live ? 1 : 0;
      if (live) {
        this.eye.begin(r);
      }
    };
    mesh.onAfterRender = (r) => {
      this.eye.end(r);
    };
    if (!defer) {
      const run = this.build();
      while (run.next().done !== true) {
        /* every step in a row */
      }
    }
  }

  /**
   * The buildings' geometry, which needs no texture, a slice at a time (`massSteps`; a `yield` is a turn for the page): the boot builds it while
   * the baked textures load (`make`), and `build` takes it in place of building it. The same geometry as `build` makes.
   */
  *massing(): Generator<unknown, void> {
    const plan = seenPlan(),
      washes: signlightTypes.SignWash[] = [],
      { blocks, seen } = plan;
    this.early = { ...plan, washes, rings: yield* massSteps(blocks, washes, { detail: this.mass, seen }) };
  }

  /**
   * The city's geometry and lights, in steps. Each `yield` names the work that comes next and how far along the city is (0 to 1): a caller may
   * give the page a turn there (`make`); the constructor runs the steps in a row. The city holds the page for about 1.6 s in all
   * (docs/render/load.md).
   */
  *build(): Generator<citybuildTypes.Step> {
    this.clockCut = this.cuts.clock;
    const { scene, haze, traffic, carLight, lampLight } = this;
    const envScene = this.env.scene;
    const base: citybuildTypes.CityBase = { scene, envScene, haze, traffic, carLight, lampLight, ...this.lights };
    const { lamps, ...city } = yield* citySteps(base, { cuts: this.cuts, detail: this.mass }, this.early);
    // the rest of the city's fields (`City`) are the view's own
    Object.assign(this, city);
    this.lamps.push(...lamps);
    this.early = null;
    if (this.detail !== 'high') {
      this.splitLayers();
    }
    this.setShadows(3);
  }

  /**
   * The city built a step at a time: `between` runs before each step, told its name and how far along the city is, so the page can paint and
   * answer a click between the long steps (the boot, `prepareCity`). The same city as `new OutsideView(…)`. `early`: the boot builds the
   * buildings first, in slices with `turn` between, while `until` (the baked textures) loads, and the first step waits for `until`.
   */
  static async make(rect: quadTypes.WindowRect, { detail, between, early }: MakeOptions): Promise<OutsideView> {
    const view = new OutsideView(rect, { detail, defer: true });
    if (early) {
      // the buildings need no texture: they build in slices while the textures (`until`) load, a turn between for that load to go on
      const mass = view.massing();
      for (let step = mass.next(); step.done !== true; step = mass.next()) {
        // oxlint-disable-next-line no-await-in-loop -- a turn for the page between two slices, in order
        await early.turn();
      }
      await early.until;
    }
    const run = view.build();
    for (let step = run.next(); step.done !== true; step = run.next()) {
      // oxlint-disable-next-line no-await-in-loop -- each step waits for its turn, in order
      await between(step.value.label, step.value.share);
    }
    return view;
  }

  /** The sun's shadow map at `level` of the graphics settings. */
  setShadows(level: number): void {
    this.sunShares.drop();
    shadowSize(this.lights.sun, level);
    this.sunMap.ask();
  }

  /** The hour's sky and light (a few times a game hour), the clouds' drift and the wind every frame. */
  frame(hour: number, t: number): void {
    this.count(hour, t);
    this.ticks++;
    this.pace.tick();
    // a picture under way holds the scene as it began, so all its shares are of one moment (`cityflow.ts`); what moves over a still one goes on
    if (!this.busy) {
      this.every = this.pace.rapid && !this.split ? RAPID_EVERY : EVERY;
      this.apply(hour, t);
    } else if (this.split) {
      this.move(t);
    }
  }

  /** The clock of what moves: the traffic, the sky, the steam (it stands at Low, `STILL_T`). */
  private move(t: number): skyTypes.SkyUniforms {
    const clock = this.off.has('freeze') ? this.clock : t,
      sky = skyUniformsOf(this.sky.uniforms);
    sky.time.value = clock;
    this.steam.time.value = this.clockCut ? STILL_T : clock;
    this.clock = clock;
    return sky;
  }

  protected apply(hour: number, t: number): void {
    const sky = this.move(t),
      // (the leaves, the signs' text, the rooms and the haze are of the still picture at Low and Medium: they stand, as they would only hop)
      still = this.split || this.clockCut ? STILL_T : this.clock;
    this.leaf.time.value = still;
    this.facade.time.value = still;
    this.haze.hzTime.value = still;
    const key = Math.round(hour * SUN_STEPS);
    if (key === this.key) {
      return;
    }
    this.key = key;
    this.stale = true;
    this.envDirty = true;
    this.light(hour, sky);
    this.sunMap.frame(hour);
  }

  /**
   * Draw the view for `camera` (the room's, this frame) into the window's picture: the camera moved outside, cropped to the window's box on
   * screen, and the room in the glass as the light goes. Call it before the frame's own draw. `room`: the scene the window stands in; `samples`:
   * the multisampling of the frame's scene target.
   */
  draw(renderer: threeTypes.WebGLRenderer, room: threeTypes.Scene, shot: Shot): void {
    // (a frame after a frame: the picture may take its time. The second draw of a frame, or the first after a pause, is whole)
    const follows = this.ticks === 1;
    this.ticks = 0;
    if (!outsideDraws(Boolean(this.mesh.parent), this.mesh.visible)) {
      this.live = null;
      this.age = 0;
      this.drop();
      return;
    }
    this.quad.uniforms.tint.value.setScalar(heldTint(GLASS_T, shot.gain));
    const shown = this.live === shot.camera,
      look = this.look(renderer, shot);
    if (!look) {
      this.drop();
      return;
    }
    if (this.split) {
      this.layered(renderer, room, { look, stands: shown && !look.moved });
      return;
    }
    this.note(shot.camera, follows);
    if (shown && follows && this.flow(renderer, room, look)) {
      return;
    }
    this.drop();
    if (!(shown && this.holds(look))) {
      this.age = 0;
      this.paint(renderer, room, look);
    }
  }

  /** This frame's look at the window; null when no picture shows, or the last one stands. */
  private look(renderer: threeTypes.WebGLRenderer, { camera, samples }: Shot): Look | null {
    camera.updateMatrixWorld();
    this.mesh.updateWorldMatrix(true, false);
    const size = renderer.getDrawingBufferSize(new Vector2()),
      fw = size.x,
      fh = size.y;
    const frame = `${fw}x${fh}x${samples}`,
      moved = this.eye.look(renderer, camera, frame);
    // the eye sees no window, and has not moved: the picture stands as it is, ready when something moves off the window
    if (this.eye.hidden && this.live === camera) {
      this.age = 0;
      return null;
    }
    this.live = null;
    // the window's box on screen, and how near its nearest corner is
    const box = screenBox(this.mesh, camera),
      crop = cropOf(box, { fw, fh, moved });
    if (!crop) {
      this.age = 0;
      return null;
    }
    return { camera, samples, frame, fw, fh, moved, box, crop };
  }

  /** The eye has held (nearly) still since the picture was drawn: it stands for a few ticks (`EVERY`, counted by `frame`). */
  private holds({ camera, frame, box, ...size }: Look): boolean {
    if (frame === this.boxFrame && driftOf(box, this.box, size) < HOLD_PX && this.age < this.every) {
      this.live = camera;
      return true;
    }
    this.box.set(box.x0, box.y0, box.x1, box.y1);
    this.boxFrame = frame;
    return false;
  }

  /**
   * Starts linking the programs the view draws with (`compile.ts`): its city's and its sky's, those of its sun's shadow (drawn with the city, with
   * the city's own lights: other keys than the room's), its clouds' and its glow's, and with the `room` it stands in, its glass's.
   */
  startPrograms(r: threeTypes.WebGLRenderer, room?: threeTypes.Scene): compileTypes.Program[] {
    this.env.stand(r, this.scene);
    return [
      ...startPrograms(r, this.scene, { cam: this.cam }),
      ...startShadowPrograms(r, this.scene, { cam: this.cam }),
      ...startPrograms(r, this.env.scene, { cam: this.cam }),
      ...startPassPrograms(r, [{ clouds: this.cloud.materials, glow: this.glow.materials }]),
      ...(room ? this.glass.startPrograms(r, room) : []),
    ];
  }

  dispose(): void {
    this.eye.dispose();
    this.env.dispose();
    this.lights.sun.shadow.map?.dispose();
    const { fleet, signals, sky, disposables, kit } = this;
    fleet.dispose();
    this.freeTargets();
    signals.mesh.dispose();
    for (const m of [signals.mesh.material].flat()) {
      m.dispose();
    }
    for (const s of [this.scene, this.env.scene]) {
      disposeGeometries(s);
    }
    this.mesh.geometry.dispose();
    sky.dispose();
    for (const m of disposables) {
      m.dispose();
    }
    disposeKit(kit);
    this.quad.dispose();
  }
}
