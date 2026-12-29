import type * as threeTypes from 'three';
import type * as boundsTypes from './shadowbounds';
import { castIn } from './flatdraw';
import { CasterScan } from './shadowcasters';
import { Movers } from './shadowmovers';
import { LightReach, isOwn } from './shadowreach';
import { Roster } from './shadowroster';
import { StillShares } from './shadowshares';
import { paintOver } from './shadowsheet';
import type * as sheetTypes from './shadowsheet';
import { StillPictures } from './shadowstill';

// Shadow maps that redraw only what moves. A side panel that swings, or a flight that opens it, moves some 45 of the 900 casters, but
// a shadow map is one depth picture: three draws every caster into every map again. Here the casters that move (the movers) are kept
// out of a still depth picture per light, drawn once; while they move, each map is that picture copied in, with only the movers drawn
// over it. Depth is a minimum over what is drawn, so the map is the same one a full redraw makes. When nothing has moved for a while the
// movers are drawn into the still pictures and forgotten. The side panel (`alwaysMoves`) and the fans' rotors always are movers: the panel's
// next swing and the rotors' next turn find the pictures ready. A point light's map is a cube of six depth faces, and so is its still picture.
// The still pictures follow the still casters a share a frame (`shadowshares.ts`).
// A still scene draws no map: a catch-up request (`catchUp`) redraws only if a caster changed since the light's last draw. A light at
// intensity 0 is not seen, so its map is not drawn: its request waits, and the map is drawn on the first frame the light is lit.
// A change marks only the lights it can reach: a caster outside a light's range (`rangeOf`) is not in its map, before or after. Nor is a
// caster on none of the layers the light's map draws (`layersOf`).
// Parts: shadowcasters.ts (the casters' scan), shadowmovers.ts, shadowreach.ts (the lights a change reaches), shadowstill.ts,
// shadowsheet.ts (a still picture and what it holds), shadowroster.ts (the still casters), shadowshares.ts, shadowbounds.ts (measures).

/**
 * Whole-scene map draws per frame (a light with no still picture). A `scan` (one per drawn frame) refills the budget. A deferred light waits: its
 * request stays, oldest first.
 */
const MAX_FULL = 1;
/** `userData` key of a light's catch-up request (`catchUp`). */
const CATCH_UP = 'shadowCatchUp';

type Light = boundsTypes.Light;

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

/** The owner of `l` says when its map is drawn, and then it is drawn as it is. */
const direct = (l: Light): boolean => !l.shadow || l.shadow.autoUpdate || isOwn(l);

export class ShadowCache {
  /** What moved: kept out of the still pictures, drawn over them. */
  private readonly movers = new Movers();
  private readonly still: StillPictures;
  private readonly reach = new LightReach();
  private readonly casters = new CasterScan(this.reach);
  private readonly shares: StillShares;
  /** Full map draws left in this frame (`MAX_FULL`, refilled by `scan`). */
  private budget = MAX_FULL;
  private readonly painter: sheetTypes.Painter;

  /** `eye`: the camera of the picture, whose draw has written down what casts (`castIn`). */
  constructor(
    r: threeTypes.WebGLRenderer,
    private readonly eye?: threeTypes.Camera,
  ) {
    this.still = new StillPictures(r);
    const sm = r.shadowMap;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types ask for a Scene; the shadow pass walks any root (`paintOver`)
    this.painter = { r, draw: sm.render.bind(sm) as sheetTypes.ShadowDraw };
    this.shares = new StillShares({
      painter: this.painter,
      pictures: this.still,
      roster: new Roster(this.casters, this.movers, this.reach),
    });
    sm.render = (lights, scene, camera) => {
      // (a draw that makes no map, `holdShadowMaps`: every request waits)
      if (sm.autoUpdate || sm.needsUpdate) {
        this.render(lights, { scene, camera });
      }
    };
  }

  /**
   * After a frame is drawn (every world matrix set): which casters moved, showed or hid (`CasterScan`). Each change makes the lights it
   * reaches dirty. Returns whether any caster changed: the caller then asks every light to catch up (`catchUp`) for the next frame.
   */
  scan(root: threeTypes.Object3D, now: number): boolean {
    const { movers, shares, casters } = this;
    this.budget = MAX_FULL;
    this.reach.prune(this.still);
    const { fresh, came, lost } = casters.changes(root, movers.set, this.eye && castIn(root, this.eye)),
      changed = fresh.length > 0 || came.length > 0 || lost.length > 0;
    shares.refill();
    shares.went([...lost, ...movers.keep(casters.always)]);
    if (changed) {
      shares.went(movers.join(fresh, now));
      shares.came(came);
    } else {
      shares.settled(movers.settle(now));
    }
    return changed;
  }

  /** A light's map is owed, or its still picture is under way: a frame must draw it. A light at 0 is not owed (it waits, unlit). */
  get pending(): boolean {
    return this.reach.pending || this.shares.pending;
  }

  /**
   * Drop the still pictures (the maps were resized, or the lights are new). The next frame draws every map, whatever the budget: a light with no
   * map yet shines through everything (the drive cage of a new case stood white for its first frame).
   */
  reset(): void {
    this.shares.reset();
    this.reach.clear();
    this.budget = Infinity;
  }

  private render(lights: Light[], view: View): void {
    const due = this.pick(lights),
      lit = lights.filter((l) => l.intensity > 0 && !direct(l));
    for (const l of due) {
      if (direct(l)) {
        this.painter.draw([l], view.scene, view.camera);
      } else if (!this.still.of(l)) {
        this.drawWhole(l, view);
      }
    }
    for (const l of this.shares.step(lit, view)) {
      due.add(l);
    }
    for (const l of due) {
      this.compose(l, view);
    }
  }

  /** The lights whose maps this render draws: those that are due, the whole-scene draws within the frame's budget. */
  private pick(lights: Light[]): Set<Light> {
    const due = lights.filter((l) => this.isDue(l)),
      whole = due.filter((l) => !direct(l) && !this.still.of(l)),
      late = new Set(this.defer(whole)),
      now = new Set(due.filter((l) => !late.has(l)));
    for (const l of now) {
      const r = this.reach.get(l);
      if (r) {
        r.dirty = false;
        r.asked = false;
        r.since = Infinity;
      }
    }
    return now;
  }

  /** The budget goes to the oldest deferred lights first; the rest wait, their requests and dirty flags kept. Returns those. */
  private defer(whole: Light[]): Light[] {
    whole.sort((a, b) => this.reach.of(a).since - this.reach.of(b).since);
    const late = whole.slice(this.budget);
    this.budget -= whole.length - late.length;
    for (const l of late) {
      this.reach.defer(this.reach.of(l));
    }
    return late;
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
    if (sh.needsUpdate && !r.asked && r.since === Infinity) {
      this.shares.moved(l);
      r.asked = true;
    }
    if (l.userData[CATCH_UP] === true) {
      l.userData[CATCH_UP] = false;
      if (r.dirty) {
        sh.needsUpdate = true;
        r.asked = true;
      }
    }
    return sh.autoUpdate || (sh.needsUpdate && l.intensity > 0);
  }

  /** Draws `l`'s map without the movers, and keeps it as the light's still picture. */
  private drawWhole(l: Light, view: View): void {
    this.shares.spend();
    this.movers.without(() => {
      this.painter.draw([l], view.scene, view.camera);
    });
    const map = l.shadow?.map;
    if (map) {
      const sheet = this.still.blank(map);
      this.still.copy(map, sheet.rt);
      this.shares.whole(l, sheet, view);
    }
  }

  /** One light's map: its still picture, then the movers over it. (One that was moved keeps its map until its next picture is whole.) */
  private compose(l: Light, { scene, camera }: View): void {
    const { shadow } = l,
      still = this.still.of(l);
    if (!still || !shadow?.map) {
      return;
    }
    if (!still.moved) {
      this.still.copy(still.sheet.rt, shadow.map);
      paintOver(this.painter, { l, camera }, this.movers.shown(scene));
    }
    shadow.needsUpdate = false;
  }
}
