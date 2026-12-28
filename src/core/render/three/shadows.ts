import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as boundsTypes from './shadowbounds';
import { CasterScan } from './shadowcasters';
import { Movers } from './shadowmovers';
import { LightReach } from './shadowreach';
import { StillPictures } from './shadowstill';

// Shadow maps that redraw only what moves. A side panel that swings, or a flight that opens it, moves some 45 of the 900 casters, but
// a shadow map is one depth picture: three draws every caster into every map again. Here the casters that move (the movers) are kept
// out of a still depth picture per light, drawn once; while they move, each map is that picture copied in, with only the movers drawn
// over it. Depth is a minimum over what is drawn, so the map is the same one a full redraw makes. When nothing has moved for a while the
// movers are forgotten and the next redraw is a plain one again. The side panel (`alwaysMoves`) and the fans' rotors always are movers: once the
// others are forgotten, each light's still picture is drawn again, one a frame, so that the panel's next swing and the rotors' next turn find
// them ready. A point light's map is a cube of six depth faces, and so is its still picture.
// A still scene draws no map: a catch-up request (`catchUp`) redraws only if a caster changed since the light's last draw. A light at
// intensity 0 is not seen, so its map is not drawn: its request waits, and the map is drawn on the first frame the light is lit.
// A change marks only the lights it can reach: a caster outside a light's range (`rangeOf`) is not in its map, before or after. Nor is a
// caster on none of the layers the light's map draws (`layersOf`).
// Parts: shadowcasters.ts (the casters' scan), shadowmovers.ts, shadowreach.ts (the lights a change reaches), shadowstill.ts, shadowbounds.ts (measures).

/**
 * Whole-scene map draws per frame (a light's map drawn from scratch: the no-movers path, a light whose still picture is out of date). A `scan` (one per drawn frame) refills the budget. A deferred light waits: its request stays, oldest first; while things move its map
 * is made from its last still picture meanwhile (`tideOver`), or a panel that shuts would stand in the shadow of where it was a frame ago.
 */
const MAX_FULL = 1;
/** `userData` key of a light's catch-up request (`catchUp`). */
const CATCH_UP = 'shadowCatchUp';

type Light = boundsTypes.Light;
type ShadowDraw = (lights: Light[], scene: threeTypes.Object3D, camera: threeTypes.Camera) => void;

/**
 * Ask for `l`'s shadow map to redraw if a caster in its range changed since its last draw (a move the scan saw, a fan's rotor that turns).
 * A still scene makes it a no-op. A change the caller knows of (the light moved, its map was resized) sets `shadow.needsUpdate` instead.
 */
export function catchUp(l: threeTypes.Light): void {
  l.userData[CATCH_UP] = true;
}
/** What the frame's shadow maps are drawn for. */
interface View {
  scene: threeTypes.Object3D;
  camera: threeTypes.Camera;
}

export class ShadowCache {
  /** What moved: kept out of the still pictures, drawn over them. */
  private readonly movers = new Movers();
  private readonly still: StillPictures;
  /** Did the last scan see a caster move (a redraw now is a move's, not a catch-up's)? */
  private moved = false;
  private readonly reach = new LightReach();
  private readonly casters = new CasterScan(this.reach);
  /** The lights whose maps this render draws, and the ones the budget defers. */
  private readonly due: Light[] = [];
  private late: Light[] = [];
  /** Full map draws left in this frame (`MAX_FULL`, refilled by `scan`). */
  private budget = MAX_FULL;
  private readonly top = new Group();
  private readonly draw: ShadowDraw;

  constructor(private readonly r: threeTypes.WebGLRenderer) {
    this.still = new StillPictures(r);
    const sm = r.shadowMap;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types ask for a Scene; the shadow pass walks any root (`drawMovers`)
    this.draw = sm.render.bind(sm) as ShadowDraw;
    sm.render = (lights, scene, camera) => {
      // (a draw that makes no map, `holdShadowMaps`: every request waits)
      if (sm.autoUpdate || sm.needsUpdate) {
        this.render(lights, scene, camera);
      }
    };
  }

  /**
   * After a frame is drawn (every world matrix set): which casters moved, showed or hid (`CasterScan`). Each change makes the lights it
   * reaches dirty. Returns whether any caster moved: the caller then asks every light to catch up (`catchUp`) for the next frame.
   */
  scan(root: threeTypes.Object3D, now: number): boolean {
    this.budget = MAX_FULL;
    this.reach.prune(this.still);
    const { fresh, stale } = this.casters.changes(root, this.movers.set);
    this.movers.keep(this.casters.always);
    this.moved = fresh.length > 0 || stale;
    if (this.moved) {
      this.movers.join(fresh, stale, now);
    } else if (this.movers.settle(now)) {
      // (the old still pictures lack what was forgotten: none may tide a light over)
      this.still.expireAll();
      if (this.movers.kept) {
        this.reach.askAll();
      }
    }
    return this.moved;
  }

  /** A light's map is owed and was deferred by the budget (`render`): a frame must draw it. A light at 0 is not owed (it waits, unlit). */
  get pending(): boolean {
    return this.reach.pending;
  }

  /**
   * Drop the still pictures (the maps were resized, or the lights are new). The next frame draws every map, whatever the budget: a light with no
   * map yet shines through everything (the drive cage of a new case stood white for its first frame).
   */
  reset(): void {
    this.still.clear();
    this.reach.clear();
    this.budget = Infinity;
  }

  private render(lights: Light[], scene: threeTypes.Object3D, camera: threeTypes.Camera): void {
    const due = this.pick(lights),
      view = { scene, camera };
    for (const l of this.late) {
      this.tideOver(l, view);
    }
    if (due.length === 0) {
      return;
    }
    if (this.movers.list.length === 0) {
      this.draw(due, scene, camera);
      due.length = 0;
      return;
    }
    for (const l of due) {
      const sh = l.shadow;
      if (!sh || sh.autoUpdate) {
        this.draw([l], scene, camera);
      } else {
        this.redraw(l, sh, view);
      }
    }
    due.length = 0;
  }

  /** The lights whose maps this render draws: those that are due, the whole-scene draws within the frame's budget. */
  private pick(lights: Light[]): Light[] {
    const { due } = this;
    due.length = 0;
    const full: Light[] = [];
    for (const l of lights) {
      if (this.isDue(l)) {
        (this.isFull(l) ? full : due).push(l);
      }
    }
    due.push(...this.serve(full));
    for (const l of due) {
      const r = this.reach.get(l);
      if (r) {
        r.dirty = false;
        r.since = Infinity;
      }
    }
    return due;
  }

  /** The budget goes to the oldest deferred lights first; the rest wait, their requests and dirty flags kept. Returns the ones served. */
  private serve(full: Light[]): Light[] {
    full.sort((a, b) => this.reach.of(a).since - this.reach.of(b).since);
    const served = full.splice(0, this.budget);
    this.budget -= served.length;
    for (const l of full) {
      this.reach.defer(this.reach.of(l));
    }
    this.late = full;
    return served;
  }

  /**
   * Is `l`'s map a whole-scene draw this render (budgeted)? Not so for an autoUpdate light, nor a cheap redraw: a still picture valid, copied in
   * with the movers drawn over it.
   */
  private isFull(l: Light): boolean {
    const sh = l.shadow;
    if (!sh || sh.autoUpdate) {
      return false;
    }
    return this.movers.list.length === 0 || !this.cheap(l);
  }

  /** `l`'s still picture, if its map can be a copy of it now: one of this epoch and the map's size. */
  private cheap(l: Light): threeTypes.RenderTarget | undefined {
    const map = l.shadow?.map;
    return map ? this.still.current(l, map, this.movers.epoch) : undefined;
  }

  /** A deferred light's map while things move: its last still picture with the movers where they stand now. Its request stays. */
  private tideOver(l: Light, view: View): void {
    const sh = l.shadow,
      last = this.moved && sh?.map ? this.still.last(l, sh.map) : undefined;
    if (!last || !sh?.map) {
      return;
    }
    this.still.copy(last, sh.map);
    this.drawMovers(l, sh, view);
    sh.needsUpdate = true;
  }

  /**
   * Is `l`'s map drawn in this render? A catch-up becomes a redraw only if a caster in the light's range changed since its last draw. A light at 0 draws
   * nothing: its request waits (`needsUpdate` stays set), so the map is drawn on the first frame it is lit. A light its owner redraws by
   * `autoUpdate` (the window's sun outside) is drawn as asked.
   */
  private isDue(l: Light): boolean {
    const sh = l.shadow;
    if (!sh) {
      return true;
    }
    const r = this.reach.of(l);
    // (asked by the light's owner, not by a catch-up nor the budget: the light moved, so its still picture is of another place)
    if (sh.needsUpdate && r.since === Infinity) {
      this.still.expire(l);
    }
    if (l.userData[CATCH_UP] === true) {
      l.userData[CATCH_UP] = false;
      if (r.dirty) {
        sh.needsUpdate = true;
      }
    }
    if (sh.autoUpdate) {
      return true;
    }
    if (!sh.needsUpdate) {
      return false;
    }
    if (l.intensity <= 0) {
      this.still.expire(l);
      return false;
    }
    return true;
  }

  /** One light's map: its still picture (drawn again if out of date), then the movers over it. */
  private redraw(l: Light, sh: threeTypes.LightShadow, view: View): void {
    const kept = this.cheap(l);
    if (kept && sh.map) {
      this.still.copy(kept, sh.map);
    } else if (!this.drawStill(l, sh, view)) {
      return;
    }
    this.drawMovers(l, sh, view);
  }

  /** Draws `l`'s map without the movers and keeps it as the light's still picture. False: the draw made no map. */
  private drawStill(l: Light, sh: threeTypes.LightShadow, { scene, camera }: View): boolean {
    this.movers.without(() => {
      this.draw([l], scene, camera);
    });
    if (!sh.map) {
      return false;
    }
    this.still.copy(sh.map, this.still.at(l, sh.map, this.movers.epoch));
    return true;
  }

  /** Draws the movers shown in the scene over `l`'s map, with no clear. */
  private drawMovers(l: Light, sh: threeTypes.LightShadow, { scene, camera }: View): void {
    const shown = this.movers.shown(scene);
    if (shown.length === 0) {
      return;
    }
    this.top.children = shown;
    sh.needsUpdate = true;
    // oxlint-disable-next-line typescript/unbound-method -- three makes `clear` per renderer, with no `this`; it is only put back
    const { clear } = this.r;
    this.r.clear = () => {
      // the movers draw over the still picture
    };
    try {
      this.draw([l], this.top, camera);
    } finally {
      this.r.clear = clear;
      this.top.children = [];
    }
  }
}
