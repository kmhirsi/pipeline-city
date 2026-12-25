// A part that leaves the machine, or comes to it, fades (Build my PC, buildmode3d.ts): it goes see-through over the last moment of its way out
// instead of popping out of sight, and comes in from see-through (`solidAt` in buildmotion.ts says how solid, when). The machine shares
// materials between its parts (a stick's fade must not fade the other sticks), so the part's meshes get their own copies for the fade, and get
// their own materials back when it ends. A copy keeps its shader patches (`onBeforeCompile`), as the light bake's copies do (lightmapmix.ts), and
// follows its original's state look (`PartSkin`) and the zoom's reveal (`fadeTree`), so nothing jumps as the part seats. The part fades as one
// body, its insides unseen (`motion/ghost.ts`). The see-through variant of each program links ahead (`startPrograms` with `fades`, in the stage's
// frame), so a fade holds no frame.
import { Color } from 'three';
import type * as threeTypes from 'three';
import { Ghosts, PART_ORDER } from './motion/ghost';

type Material = threeTypes.Material;
type Object3D = threeTypes.Object3D;

type Drawn = Object3D & { material?: Material | Material[] };

/** How a material looked before a fade (`userData.base`). */
interface Base {
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
}
const isBase = (v: unknown): v is Base =>
  typeof v === 'object' &&
  v !== null &&
  'opacity' in v &&
  typeof v.opacity === 'number' &&
  'transparent' in v &&
  typeof v.transparent === 'boolean' &&
  'depthWrite' in v &&
  typeof v.depthWrite === 'boolean';

/** A material as a part's state shows it (`PartSkin.frame`). */
interface Lit {
  color: Color;
  emissive: Color;
  emissiveIntensity: number;
}
const isLit = (m: object): m is Lit =>
  'color' in m &&
  m.color instanceof Color &&
  'emissive' in m &&
  m.emissive instanceof Color &&
  'emissiveIntensity' in m;

/** A copy of a material: its own look (`own`), the look `fadeTree` reads on it (`base`), and how much of it the zoom shows (`shown`, 0..1). */
interface Copy {
  m: Material;
  was: Material;
  own: Base;
  base: Base;
  shown: number;
}

function copyOf(was: Material): Copy {
  const m = was.clone();
  // oxlint-disable-next-line typescript/unbound-method -- the copy calls the hook as its own method; a bound one would change the program key, which reads the hook's source
  m.onBeforeCompile = was.onBeforeCompile;
  // oxlint-disable-next-line typescript/unbound-method -- the same
  m.customProgramCacheKey = was.customProgramCacheKey;
  // (three's copy drops the defines: a sheet of art read its picture as linear without them, and shone)
  if (was.defines) {
    m.defines = { ...was.defines };
  }
  // (the zoom may have taken a lid half away: `fadeTree` keeps the true look in `userData.base`)
  const kept: unknown = was.userData['base'],
    own: Base = isBase(kept)
      ? { opacity: kept.opacity, transparent: kept.transparent, depthWrite: kept.depthWrite }
      : { opacity: was.opacity, transparent: was.transparent, depthWrite: was.depthWrite },
    base = { ...own };
  m.userData['base'] = base;
  return { m, was, own, base, shown: own.opacity > 0 ? was.opacity / own.opacity : 1 };
}

/** One copy drawn `a` solid: its own look, less what the zoom hides of it. */
function draw(c: Copy, a: number): void {
  const { m, was, own, base } = c;
  if (base.opacity > 0) {
    c.shown = m.opacity / base.opacity;
  }
  base.opacity = own.opacity * a;
  base.transparent = own.transparent || a < 0.999;
  m.opacity = base.opacity * c.shown;
  const clear = c.shown < 0.999,
    tr = base.transparent || clear;
  if (m.transparent !== tr) {
    m.transparent = tr;
    m.needsUpdate = true;
  }
  // (coverage draws every pixel past the cut as solid: a see-through part has none)
  const cover = was.alphaToCoverage && !clear && a >= 0.999;
  if (m.alphaToCoverage !== cover) {
    m.alphaToCoverage = cover;
    m.needsUpdate = true;
  }
  // (the cut of a sheet with holes goes down with the part, or the whole sheet would go at half the way: never to 0, which is another program)
  m.alphaTest = was.alphaTest * Math.max(0.001, own.opacity > 0 ? m.opacity / own.opacity : 1);
  m.depthWrite = clear ? false : own.depthWrite;
  if (isLit(m) && isLit(was)) {
    m.color.copy(was.color);
    m.emissive.copy(was.emissive);
    m.emissiveIntensity = was.emissiveIntensity;
  }
}

export class PartFade {
  private readonly meshes: {
    o: Drawn;
    was: Material | Material[];
    order: number;
    casts: boolean;
    ghost: boolean;
  }[] = [];
  private readonly copies: Copy[] = [];
  private readonly copyFor = new Map<Material, Copy>();
  private readonly ghosts = new Ghosts();
  /** What the fade has of the part: its meshes, and its groups (it hears of what comes under them). */
  private readonly known = new Set<Object3D>();
  private solid = 1;
  private clear = false;
  private ended = false;

  /** `castsFrom`: how solid the part is when its shadow comes and goes. */
  constructor(
    objs: readonly Object3D[],
    private readonly castsFrom = 0.5,
  ) {
    for (const root of objs) {
      this.adopt(root);
    }
  }

  /** Something comes under a group of the part: a new CPU's art bakes a frame or two after the part shows (`ArtSurface`), and stood solid in it. */
  private readonly came = ({ child }: { child: Object3D }): void => {
    this.adopt(child);
    this.stand();
    this.set(this.solid);
  };

  /** The part's own copy of a material: one for all the meshes that draw with it. */
  private own(was: Material): Material {
    let c = this.copyFor.get(was);
    if (!c) {
      c = copyOf(was);
      this.copyFor.set(was, c);
      this.copies.push(c);
    }
    return c.m;
  }

  /** The meshes under `root` come under the fade. */
  private adopt(root: Object3D): void {
    root.traverse((x) => {
      if (this.known.has(x)) {
        return;
      }
      this.known.add(x);
      const o = x as Drawn,
        was = o.material;
      if (!was) {
        // (the ghosts come under meshes, so none is taken for a mesh of the part)
        o.addEventListener('childadded', this.came);
        return;
      }
      this.meshes.push({ o, was, order: o.renderOrder, casts: o.castShadow, ghost: false });
      o.material = Array.isArray(was) ? was.map((m) => this.own(m)) : this.own(was);
    });
  }

  /** How solid the part is drawn: 1 as it was, 0 not at all. */
  set(a: number): void {
    if (this.ended) {
      return;
    }
    const k = Math.max(0, Math.min(1, a));
    this.solid = k;
    this.bodied(k < 0.999);
    this.shaded(k >= this.castsFrom);
    for (const c of this.copies) {
      draw(c, k);
    }
  }

  /** The shadow goes halfway through the fade: one that stayed to the end would go all at once after the part. */
  private shaded(on: boolean): void {
    for (const x of this.meshes) {
      x.o.castShadow = on && x.casts;
    }
  }

  /** While the part is see-through its depth draws first (`Ghosts`), and the part after what stands behind it. */
  private bodied(clear: boolean): void {
    if (clear !== this.clear) {
      this.clear = clear;
      this.stand();
    }
  }

  /** The ghosts and the drawing order of the meshes, as the part is now. */
  private stand(): void {
    for (const x of this.meshes) {
      if (this.clear && !x.ghost) {
        x.ghost = true;
        this.ghosts.add(x.o, x.was);
      }
      x.o.renderOrder = this.clear ? x.order + PART_ORDER : x.order;
    }
    this.ghosts.show(this.clear);
  }

  /** The meshes get their own materials back and the copies go (once). Hide a part that faded out before this: it would show solid again. */
  end(): void {
    if (this.ended) {
      return;
    }
    this.bodied(false);
    this.shaded(true);
    this.ended = true;
    for (const x of this.known) {
      x.removeEventListener('childadded', this.came);
    }
    this.ghosts.end();
    for (const x of this.meshes) {
      x.o.material = x.was;
    }
    for (const c of this.copies) {
      c.m.dispose();
    }
  }

  /** The meshes under the fade. */
  get size(): number {
    return this.meshes.length;
  }
}
