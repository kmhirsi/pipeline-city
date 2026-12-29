// The still pictures follow the still casters, a share a frame (shadows.ts). A view change hides some 300 casters and shows as many, and a whole
// map is 700 to 1400 draws: with six lights, that was six slow frames for each such change. A caster that comes into view is drawn into the
// picture that is there. One that goes, or starts to move, asks for a new picture, which is drawn beside the last one over a few frames, one
// light after the other; the map keeps the last one until then.
import type * as threeTypes from 'three';
import { standOf } from './shadowbounds';
import type * as boundsTypes from './shadowbounds';
import { meshesIn } from './shadowroster';
import type * as rosterTypes from './shadowroster';
import { costFor, finish, paint } from './shadowsheet';
import type * as sheetTypes from './shadowsheet';
import type * as stillTypes from './shadowstill';

type Light = boundsTypes.Light;
type Mesh = threeTypes.Mesh;
type Paint = sheetTypes.Paint;
type Sheet = sheetTypes.Sheet;

/** The draws of still casters that a frame has room for. */
const SHARE = 240;
/** A picture under way for a light that is out is given up after so many frames. */
const WAIT = 60;

/** The next picture of a light, under way. */
interface Job {
  l: Light;
  sheet: Sheet;
  /** The casters to draw, and how many of them are. */
  list: Mesh[];
  at: number;
  /** The matrix of its map. */
  matrix: threeTypes.Matrix4;
  /** The frames that it has waited for its light. */
  waited: number;
}

/** What the pictures are made of. */
interface Parts {
  painter: sheetTypes.Painter;
  pictures: stillTypes.StillPictures;
  roster: rosterTypes.Roster;
}

/** What a frame's shadow maps are drawn for. */
interface View {
  scene: threeTypes.Object3D;
  camera: threeTypes.Camera;
}

export class StillShares {
  private job: Job | null = null;
  /** The draws left in this frame. */
  private left = SHARE;

  constructor(private readonly p: Parts) {}

  /** A light's picture is not of what stands now: a frame must draw it on. */
  get pending(): boolean {
    for (const [, s] of this.p.pictures.all) {
      if (s.lit && (s.todo.size > 0 || s.sheet.wrong || s.moved)) {
        return true;
      }
    }
    return false;
  }

  /** A new frame. */
  refill(): void {
    this.left = SHARE;
    for (const [, s] of this.p.pictures.all) {
      s.lit = s.used;
      s.used = false;
    }
    if (this.job && ++this.job.waited > WAIT) {
      this.drop();
    }
  }

  /** This frame has drawn a whole map: nothing more. */
  spend(): void {
    this.left = 0;
  }

  /** The still casters `meshes` came into view. (`owed`: they were movers, and stand still now: the maps show them already.) */
  came(meshes: readonly Mesh[], into: 'todo' | 'owed' = 'todo'): void {
    const still = this.p.roster.still(meshes);
    if (still.length === 0) {
      return;
    }
    for (const [l, s] of this.p.pictures.all) {
      for (const m of this.p.roster.inView(l, s.moved, still)) {
        s[into].add(m);
        if (this.job?.l === l) {
          this.job.list.push(m);
        }
      }
    }
  }

  /** The casters in and under `roots` stood still and do not any more: they moved, or they are gone. */
  went(roots: readonly threeTypes.Object3D[]): void {
    const gone = meshesIn(roots);
    for (const [, { sheet, todo, owed }] of this.p.pictures.all) {
      for (const m of gone) {
        todo.delete(m);
        owed.delete(m);
        sheet.wrong = sheet.holds.delete(m) || sheet.wrong;
      }
    }
    if (this.job) {
      const { sheet } = this.job;
      for (const m of gone) {
        sheet.wrong = sheet.holds.delete(m) || sheet.wrong;
      }
    }
  }

  /** The movers `roots` stand still now. */
  settled(roots: readonly threeTypes.Object3D[]): void {
    this.came(this.p.roster.known(meshesIn(roots)), 'owed');
  }

  /** `l` was moved: the picture is of another place. */
  moved(l: Light): void {
    const s = this.p.pictures.of(l);
    if (s) {
      s.moved = true;
      s.stand = standOf(l);
      if (this.job?.l === l) {
        this.drop();
      }
    }
  }

  /** The next share for `lights`, those that are lit. Returns the ones whose pictures changed. */
  step(lights: readonly Light[], view: View): Set<Light> {
    const changed = new Set<Light>();
    for (const l of lights) {
      const s = this.p.pictures.of(l);
      if (s) {
        s.used = true;
        if (s.stand !== standOf(l)) {
          this.moved(l);
        }
        if (this.add(l, s, view)) {
          changed.add(l);
        }
      }
    }
    const done = this.left > 0 ? this.redraw(lights, view) : undefined;
    if (done) {
      changed.add(done);
    }
    return changed;
  }

  /** `sheet` is `l`'s picture, drawn whole now: it holds the still casters that `l` sees. */
  whole(l: Light, sheet: Sheet, { scene }: View): void {
    sheet.blank = false;
    for (const m of this.p.roster.wanted(l, false, scene)) {
      sheet.holds.add(m);
    }
    this.p.pictures.set(l, sheet);
  }

  /** No light has a picture any more. */
  reset(): void {
    this.drop();
    this.p.pictures.clear();
  }

  private drop(): void {
    if (this.job) {
      this.p.pictures.spare(this.job.sheet);
      this.job = null;
    }
  }

  /** Of `meshes`, those this frame has room for. */
  private room(l: Light, meshes: Iterable<Mesh>): Mesh[] {
    const out: Mesh[] = [],
      cost = costFor(l);
    for (const m of meshes) {
      if (this.left <= 0) {
        break;
      }
      this.left -= cost;
      out.push(m);
    }
    return out;
  }

  /** Draws what came into view into `l`'s picture. (One that is wrong is made again, with all of it.) */
  private add(l: Light, s: stillTypes.Still, { scene, camera }: View): boolean {
    if (s.moved) {
      return false;
    }
    const now = s.sheet.wrong ? [] : this.room(l, s.todo),
      at: Paint = { l, sheet: s.sheet, camera },
      all = [...s.owed, ...now];
    s.owed.clear();
    for (const m of now) {
      s.todo.delete(m);
    }
    if (all.length === 0) {
      return false;
    }
    paint(this.p.painter, at, this.p.roster.standing(all, scene));
    if (s.todo.size === 0) {
      finish(this.p.painter, at);
    }
    return now.length > 0;
  }

  /** The light whose picture is out of date the longest. */
  private next(lights: readonly Light[], scene: threeTypes.Object3D): Job | null {
    const { pictures, roster } = this.p,
      [first] = lights
        .flatMap((l) => {
          const s = pictures.of(l);
          return s && (s.sheet.wrong || s.moved) ? [{ l, s }] : [];
        })
        .toSorted((a, b) => a.s.at - b.s.at);
    if (!first) {
      return null;
    }
    const { l, s } = first,
      { shadow } = l;
    if (!shadow?.map) {
      return null;
    }
    return {
      l,
      sheet: pictures.blank(shadow.map),
      list: roster.wanted(l, s.moved, scene),
      at: 0,
      matrix: shadow.matrix.clone(),
      waited: 0,
    };
  }

  /** Draws the next picture on. Returns its light once it is whole. */
  private redraw(lights: readonly Light[], { scene, camera }: View): Light | undefined {
    const { painter, pictures, roster } = this.p;
    if (this.job && !pictures.of(this.job.l)) {
      this.drop();
    }
    this.job ??= this.next(lights, scene);
    const { job } = this;
    const shadow = job?.l.shadow;
    if (!job || !shadow || !lights.includes(job.l)) {
      return undefined;
    }
    const { l, sheet } = job,
      at: Paint = { l, sheet, camera },
      shown = shadow.matrix.clone(),
      now = this.room(l, job.list.slice(job.at));
    job.at += now.length;
    job.waited = 0;
    paint(painter, at, roster.standing(now, scene));
    if (job.at < job.list.length) {
      // (the map stays the one of where the light stood, until the next picture is whole)
      job.matrix.copy(shadow.matrix);
      shadow.matrix.copy(shown);
      return undefined;
    }
    finish(painter, at);
    if (now.length === 0) {
      shadow.matrix.copy(job.matrix);
    }
    this.job = null;
    pictures.set(l, sheet);
    return l;
  }
}
