// The picture of a far PC (docs/render/farpc.md "The picture"): each flat piece of its body is a picture of the machine's own parts, taken from straight before it, in
// one atlas: the colours, the way the surface looks with its gloss and metal, and the light it gives.
import { BufferGeometry, Color, Mesh, OrthographicCamera, Scene, Vector3, Vector4 } from 'three';
import type * as threeTypes from 'three';
import { linked, startPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { prime } from '@/core/render/three/linkwait';
import { Atlas } from './atlas';
import { cornersOf } from './corners';
import { inkOf } from './ink';
import type * as inkTypes from './ink';
import type * as madeTypes from './made';
import type * as readTypes from './read';
import { axisOf, sides, signOf } from './shape/types';
import type * as shapeTypes from './shape/types';

type Source = readTypes.Source;

/** How far a picture goes over its rectangle (texels), so that a piece has the colours past its edge. */
const RIM = 2;

/** Points the camera straight at a piece, its rectangle and `RIM` texels more in the picture. */
function aim(cam: OrthographicCamera, c: shapeTypes.Chart, facing: inkTypes.Facing): void {
  const [a, b] = sides(c.way),
    z = axisOf(c.way),
    pu = ((c.u1 - c.u0) / c.w) * RIM,
    pv = ((c.v1 - c.v0) / c.h) * RIM,
    { value: right } = facing.right,
    { value: up } = facing.up,
    back = new Vector3().setComponent(z, signOf(c.way));
  right.set(0, 0, 0).setComponent(a, 1);
  up.set(0, 0, 0).setComponent(b, 1);
  cam.left = c.u0 - pu;
  cam.right = c.u1 + pu;
  cam.bottom = c.v0 - pv;
  cam.top = c.v1 + pv;
  cam.near = 0;
  cam.far = Math.abs(c.far - c.near);
  cam.matrixWorld.makeBasis(right, up, back).setPosition(new Vector3().setComponent(z, c.near));
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  cam.updateProjectionMatrix();
}

/** What the renderer had, to put back. */
function keep(r: threeTypes.WebGLRenderer): () => void {
  const target = r.getRenderTarget(),
    color = r.getClearColor(new Color()),
    alpha = r.getClearAlpha(),
    { autoClear } = r,
    { autoUpdate, needsUpdate } = r.shadowMap,
    port = r.getViewport(new Vector4());
  return () => {
    r.setRenderTarget(target);
    r.setClearColor(color, alpha);
    r.setViewport(port);
    r.autoClear = autoClear;
    r.shadowMap.autoUpdate = autoUpdate;
    r.shadowMap.needsUpdate = needsUpdate;
  };
}

/** What the pictures are taken with: the inks as the machine is now, and what they write to. */
export interface Studio {
  inks: readonly threeTypes.ShaderMaterial[];
  facing: inkTypes.Facing;
}

/** The inks of the machine as it is now: call it while the machine shows itself running. `dims`: the materials that go dark with it. */
export function studioOf(sources: readonly Source[], dims: ReadonlySet<threeTypes.Material>): Studio {
  const facing = { right: { value: new Vector3() }, up: { value: new Vector3() } },
    made = new Map<threeTypes.Material, threeTypes.ShaderMaterial>();
  const inks = sources.map(({ material, lamp }) => {
    const ink = made.get(material) ?? inkOf(material, facing, { lamp, dim: dims.has(material) });
    made.set(material, ink);
    return ink;
  });
  return { inks, facing };
}

/** Frees the inks. */
export function freeInks({ inks }: Studio): void {
  for (const ink of new Set(inks)) {
    ink.dispose();
  }
}

/** Does one step of the pictures; the renderer is as it was after, as the game draws between two steps. */
function step<T>(r: threeTypes.WebGLRenderer, fn: () => T): T {
  const back = keep(r);
  r.shadowMap.autoUpdate = false;
  r.shadowMap.needsUpdate = false;
  try {
    return fn();
  } finally {
    back();
  }
}

const wait: madeTypes.Wait = 'wait';

/** The programs of the inks and of the atlas (`more`) link on the driver's threads: at the first picture they would hold the page. */
function* inksLinked(
  r: threeTypes.WebGLRenderer,
  { scene, mesh, cam }: Stand,
  more: readonly threeTypes.Material[],
): Generator<madeTypes.Wait | undefined> {
  const inks = [mesh.material].flat();
  mesh.material = [...new Map(inks.map((x) => [x.side, x])).values(), ...more];
  const programs = startPrograms(r, scene, { cam });
  mesh.material = inks;
  yield* linkedSteps(programs);
}

/** The corners go to the card a list at a time: all in the first picture would hold the page. (On the raw pictures: a draw on the canvas would link one more program.) */
function* sentSteps(r: threeTypes.WebGLRenderer, { scene, mesh, cam }: Stand, atlas: Atlas): Generator<undefined> {
  const { geometry, material } = mesh,
    probe = new BufferGeometry();
  probe.setDrawRange(0, 3);
  [mesh.material = material] = [material].flat();
  mesh.geometry = probe;
  for (const list of Object.values(geometry.attributes)) {
    probe.setAttribute('position', list);
    step(r, () => {
      atlas.clear(r);
      r.render(scene, cam);
    });
    yield;
  }
  mesh.geometry = geometry;
  mesh.material = material;
}

/** Waits for programs to link, then makes their first use. */
export function* linkedSteps(programs: compileTypes.Program[]): Generator<madeTypes.Wait | undefined> {
  while (!linked(programs)) {
    yield wait;
  }
  const left = [...programs];
  while (!prime(left, 1)) {
    yield;
  }
}

/** The machine's corners before the camera. */
interface Stand {
  scene: Scene;
  mesh: threeTypes.Mesh;
  cam: OrthographicCamera;
}

/** What the pictures are taken of, and their size (texels). */
interface Sitting {
  sources: readonly Source[];
  shape: shapeTypes.ShapeOut;
  studio: Studio;
  side: number;
  /** How many times as wide the raw pictures are. */
  fine: number;
}

/** Takes the pictures, one piece a step, and gives the finished atlas. A run that is dropped frees what it holds (`return`). */
export function* paintSteps(
  r: threeTypes.WebGLRenderer,
  { sources, shape, studio, side, fine }: Sitting,
): Generator<madeTypes.Wait | undefined, Atlas> {
  const g = yield* cornersOf(sources, shape),
    atlas = new Atlas(side, fine),
    scene = new Scene(),
    cam = new OrthographicCamera(),
    mesh = new Mesh(g, [...studio.inks]),
    ends = atlas.finish(r);
  let whole = false;
  mesh.frustumCulled = false;
  scene.matrixWorldAutoUpdate = false;
  cam.matrixWorldAutoUpdate = false;
  scene.add(mesh);
  try {
    yield* inksLinked(r, { scene, mesh, cam }, atlas.filters);
    yield* sentSteps(r, { scene, mesh, cam }, atlas);
    step(r, () => {
      atlas.clear(r);
    });
    for (const c of shape.charts) {
      g.clearGroups();
      for (const s of c.shots) {
        g.addGroup(s.start, s.count, s.part);
      }
      aim(cam, c, studio.facing);
      step(r, () => {
        atlas.open(r, c, RIM);
        r.render(scene, cam);
      });
      yield;
    }
    while (step(r, () => ends.next()).done !== true) {
      yield;
    }
    whole = true;
    return atlas;
  } finally {
    ends.return();
    g.dispose();
    freeInks(studio);
    if (!whole) {
      atlas.dispose();
    }
  }
}
