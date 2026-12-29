// One still depth picture of a light (`shadowstill.ts`), as the shadow cache fills it (`shadowshares.ts`): casters are drawn into it some at a
// time. Depth is the least of what is drawn, so the order does not matter and a caster drawn twice changes nothing; but none can be taken out.
import { Group, Sphere } from 'three';
import type * as threeTypes from 'three';
import { boundsOf, isPoint, layersOf, rangeOf } from './shadowbounds';
import type * as boundsTypes from './shadowbounds';

type Light = boundsTypes.Light;
type Mesh = threeTypes.Mesh;

/** Three's shadow pass (`WebGLShadowMap.render`): draws the map of each of `lights` that is asked for, with the casters under `root`. */
export type ShadowDraw = (lights: Light[], root: threeTypes.Object3D, camera: threeTypes.Camera) => void;

/** What draws the pictures. */
export interface Painter {
  r: threeTypes.WebGLRenderer;
  draw: ShadowDraw;
}

export interface Sheet {
  rt: threeTypes.WebGLRenderTarget;
  /** The still casters drawn in it. */
  holds: Set<threeTypes.Object3D>;
  /** Those of them that no camera drew then: a part or its stand-in, whichever is not shown (`partlod.ts`). */
  unseen: Set<Mesh>;
  /** It holds a caster that is gone, or that moved: only a new picture takes it out. */
  wrong: boolean;
  /** Nothing is drawn in it: its first draw clears it. */
  blank: boolean;
}

/** A picture of `l` to draw in, and the camera of the view (its layers are the map's, where the light names none). */
export interface Paint {
  l: Light;
  sheet: Sheet;
  camera: threeTypes.Camera;
}

export const sheetOf = (rt: threeTypes.WebGLRenderTarget): Sheet => ({
  rt,
  holds: new Set(),
  unseen: new Set(),
  wrong: false,
  blank: true,
});

const top = new Group();
const noClear = (): void => {
  // what is in the picture stays
};
const NONE: threeTypes.Object3D[] = [];

/** Draws `roots` and what is under them into `l`'s map, over what is in it. */
export function paintOver(
  { r, draw }: Painter,
  { l, camera }: Omit<Paint, 'sheet'>,
  roots: threeTypes.Object3D[],
): void {
  const { shadow } = l;
  if (!shadow || roots.length === 0) {
    return;
  }
  // oxlint-disable-next-line typescript/unbound-method -- three makes `clear` per renderer, with no `this`; it is only put back
  const { clear } = r;
  top.children = roots;
  shadow.needsUpdate = true;
  r.clear = noClear;
  try {
    draw([l], top, camera);
  } finally {
    r.clear = clear;
    top.children = [];
  }
}

/** Runs `draw` with each of `meshes` alone: what is under it may move, or be drawn in its own turn. */
function alone(meshes: readonly Mesh[], draw: () => void): void {
  const parents = meshes.filter((m) => m.children.length > 0).map((m) => ({ m, children: m.children }));
  for (const { m } of parents) {
    m.children = NONE;
  }
  try {
    draw();
  } finally {
    for (const { m, children } of parents) {
      m.children = children;
    }
  }
}

/** Draws `meshes` into `sheet`, a picture of `l`. */
function drawInto(p: Painter, { l, sheet, camera }: Paint, meshes: Mesh[]): void {
  const { shadow } = l;
  if (!shadow || (meshes.length === 0 && !sheet.blank)) {
    return;
  }
  const { map, needsUpdate } = shadow;
  shadow.map = sheet.rt;
  alone(meshes, () => {
    if (sheet.blank) {
      top.children = meshes;
      shadow.needsUpdate = true;
      p.draw([l], top, camera);
      top.children = [];
    } else {
      paintOver(p, { l, camera }, meshes);
    }
  });
  sheet.blank = false;
  shadow.map = map;
  shadow.needsUpdate = needsUpdate;
}

/** Draws the still casters `meshes` into the picture. */
export function paint(p: Painter, at: Paint, meshes: readonly Mesh[]): void {
  const { l, sheet, camera } = at,
    named = layersOf(l) !== -1,
    seen: Mesh[] = [];
  for (const m of meshes) {
    sheet.holds.add(m);
    if (named || m.layers.test(camera.layers)) {
      seen.push(m);
    } else {
      sheet.unseen.add(m);
    }
  }
  drawInto(p, at, seen);
}

/** The picture is whole: what was not shown at its turn and is now (a part and its stand-in changed places meanwhile) goes in. */
export function finish(p: Painter, at: Paint): void {
  const { sheet, camera } = at,
    late = [...sheet.unseen].filter((m) => m.layers.test(camera.layers));
  sheet.unseen.clear();
  drawInto(p, at, late);
}

/** What a caster costs a light's map: a point light's cube draws it on each face that it stands on. */
export const costFor = (l: Light): number => (isPoint(l) ? 2 : 1);

const _range = new Sphere(),
  _bounds = new Sphere();

/** How `inViewOf` asks: the light, whether it has moved since its map's last draw, and a caster's bounds, where they are known. */
interface Asked {
  l: Light;
  moved: boolean;
  boundsAt: (m: Mesh) => threeTypes.Sphere | undefined;
}

/** Of `meshes`, those that `l`'s map can show. */
export function inViewOf({ l, moved, boundsAt }: Asked, meshes: Iterable<Mesh>): Mesh[] {
  const layers = layersOf(l),
    // (a sun and a spot keep the frustum of their last draw; a point light's is of one face)
    frustum = moved || isPoint(l) ? undefined : l.shadow?.getFrustum();
  rangeOf(l, _range);
  return [...meshes].filter((m) => {
    if ((m.layers.mask & layers) === 0) {
      return false;
    }
    const at = boundsAt(m) ?? boundsOf(m, _bounds);
    return _range.intersectsSphere(at) && (frustum?.intersectsSphere(at) ?? true);
  });
}
