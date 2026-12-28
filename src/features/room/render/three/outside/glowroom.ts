// The room with its lights off, for the window's glass (`mirror.ts`): only what glows gives light, and all else draws black. What does not glow
// takes a plain black material (a tenth of the shading, and its draws sort together). The room is listed once a picture (`roomOf`), and drawn as
// that flat list (`drawLot`), whole or a lot at a time.
import {
  BackSide,
  DoubleSide,
  InstancedMesh,
  Light,
  MeshPhysicalMaterial,
  NormalBlending,
  SkinnedMesh,
  Sphere,
} from 'three';
import type * as threeTypes from 'three';
import { isMesh } from './parts';

/** The brightest a glow is in the picture: the window's quad lifts what passes its threshold, and a lamp's own brightness would show as a white blot. */
const GLOW_CAP = 0.08;

/** The name of a glowing material that the glass does not show: the shelves' strips of LEDs (`furniture/strips.ts`), the picture light's bar (`furniture/walls.ts`). */
export const NO_GLASS = 'no-glass';

/** Opaque and drawn the usual way: no see-through, cut-out or special depth. */
const solid = (s: threeTypes.MeshStandardMaterial): boolean =>
  !s.transparent &&
  s.alphaTest === 0 &&
  !s.alphaHash &&
  !s.alphaToCoverage &&
  s.blending === NormalBlending &&
  s.visible &&
  s.colorWrite &&
  s.depthWrite &&
  s.depthTest &&
  !(s instanceof MeshPhysicalMaterial && s.transmission !== 0);

/** Its shape and its depth are its geometry's: nothing moves, cuts or turns them. */
const plainShape = (o: threeTypes.Mesh, s: threeTypes.MeshStandardMaterial): boolean =>
  s.side !== BackSide &&
  s.shadowSide === null &&
  !s.polygonOffset &&
  !s.wireframe &&
  (s.clippingPlanes?.length ?? 0) === 0 &&
  !s.displacementMap &&
  !(o instanceof SkinnedMesh) &&
  !o.geometry.morphAttributes.position;

/**
 * Lit by nothing, does this mesh draw just what a plain opaque black does: no glow, no see-through or cut-out shape, no change to its shape or
 * its depth?
 */
function hidesOnly(o: threeTypes.Mesh, s: threeTypes.MeshStandardMaterial): boolean {
  return (
    (s.emissiveIntensity === 0 || (s.emissive.r === 0 && s.emissive.g === 0 && s.emissive.b === 0)) &&
    solid(s) &&
    plainShape(o, s)
  );
}

/** The kinds of mesh a black must suit, each with a program of its own: plain, instanced, instanced with its colours. */
export const KINDS = 3;
const kindOf = (o: threeTypes.Mesh): number => {
  if (!(o instanceof InstancedMesh)) {
    return 0;
  }
  return o.instanceColor ? 2 : 1;
};

/** The black that stands in for mesh `o` and its material `m`: `blacks` holds one for each kind, front sided and then double sided. */
function blackFor(
  blacks: readonly threeTypes.Material[],
  o: threeTypes.Mesh,
  m: threeTypes.Material,
): threeTypes.Material {
  const black = blacks[(m.side === DoubleSide ? KINDS : 0) + kindOf(o)];
  if (!black) {
    throw new Error('no black for this kind of mesh');
  }
  return black;
}

type Drawn = threeTypes.Object3D & Pick<threeTypes.Mesh, 'material'>;
/** Any object that draws with materials (a mesh, a line, points, a sprite). */
const isDrawn = (o: threeTypes.Object3D): o is Drawn => 'material' in o && Boolean(o.material);

/** Lit by the room's environment: a standard material (or a physical one). */
const isStandard = (m: threeTypes.Material): m is threeTypes.MeshStandardMaterial =>
  'envMapIntensity' in m && m.envMapIntensity !== undefined;

/** Seen through: it draws after all that is not. */
const isClear = (m: threeTypes.Material): boolean =>
  m.transparent || (m instanceof MeshPhysicalMaterial && m.transmission > 0);

/** A thing of the room, and its black if it only hides what is behind it. */
interface Thing {
  o: Drawn;
  black: threeTypes.Material | null;
}

/** A room's lights, and what it draws, in lots. */
export interface Room {
  scene: threeTypes.Scene;
  lights: threeTypes.Light[];
  lots: Thing[][];
}

/** `n` lots of about the same work: the see-through things (each about two solid ones to draw) are all in the last, which gets fewer solid ones. */
export function deal<T>(solids: readonly T[], clear: readonly T[], n: number): T[][] {
  const each = Math.ceil((solids.length + 2 * clear.length) / n);
  return Array.from({ length: n }, (_, i) =>
    i < n - 1 ? solids.slice(i * each, (i + 1) * each) : [...solids.slice(i * each), ...clear],
  );
}

/** A black thing smaller than this from the eye (its radius over its distance) hides nothing that shows: the picture is small, blurred and faint. */
const SPECK = 0.012;
const _ball = new Sphere();
/** Is `o` such a speck to `eye`? (A machine has hundreds of them: screws, sockets, small parts.) */
function speck(o: threeTypes.Object3D, eye: threeTypes.Vector3): boolean {
  if (!isMesh(o) || o instanceof InstancedMesh || !o.geometry.boundingSphere) {
    return false;
  }
  _ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
  return _ball.radius < SPECK * _ball.center.distanceTo(eye);
}

/** What `scene` draws now, dealt to `n` lots; what is seen through is in the last one. `eye`: the black specks from there are left out. */
export function roomOf(
  scene: threeTypes.Scene,
  blacks: readonly threeTypes.Material[],
  { n = 1, eye = null }: { n?: number; eye?: threeTypes.Vector3 | null } = {},
): Room {
  const lights: threeTypes.Light[] = [],
    solids: Thing[] = [],
    clear: Thing[] = [];
  scene.traverseVisible((o) => {
    if (o instanceof Light) {
      lights.push(o);
    } else if (isDrawn(o)) {
      const m = o.material,
        black = !Array.isArray(m) && isMesh(o) && isStandard(m) && hidesOnly(o, m) ? blackFor(blacks, o, m) : null;
      if (!black || !eye || !speck(o, eye)) {
        ([m].flat().some((s) => isClear(s)) ? clear : solids).push({ o, black });
      }
    }
  });
  return { scene, lights, lots: deal(solids, clear, n) };
}

/** A glow's strength in the picture: its own, or less, so that its brightest channel is `GLOW_CAP`. */
function glowIn({ r, g, b }: threeTypes.Color, k: number): number {
  const top = Math.max(r, g, b) * k;
  return top > GLOW_CAP ? (k * GLOW_CAP) / top : k;
}

/** Leaves a material its glow alone, held to the picture's strength, and gives what undoes it. */
function dim(s: threeTypes.MeshStandardMaterial): () => void {
  const { envMapIntensity, lightMapIntensity, emissiveIntensity } = s;
  s.envMapIntensity = 0;
  s.lightMapIntensity = 0;
  // (a thin strip or bar of LEDs is left out, `NO_GLASS`: over the sky its picture is a pale bar with no body, not a lamp)
  s.emissiveIntensity = s.name === NO_GLASS ? 0 : glowIn(s.emissive, s.emissiveIntensity);
  return () => {
    Object.assign(s, { envMapIntensity, lightMapIntensity, emissiveIntensity });
  };
}

/**
 * Turns off all that lights these things (the room's lights, its light maps, its environment), holds each glow to `GLOW_CAP`, and gives back
 * what turns it all on again. The glass, far darker than the room it mirrors, shows only what glows, faintly: the lamps, the screen, the LEDs.
 * Lit, the room's surfaces would come through the window's lift as flat pale shapes (a chrome hook, the chair's back, a lamp's pool on the
 * wall). Only uniforms change, so no shader compiles again. A mesh that only hides what is behind it takes its black meanwhile.
 */
export function glowOnly({ scene, lights }: Room, things: readonly Thing[]): () => void {
  const undo: (() => void)[] = [],
    seen = new Set<threeTypes.Material>(),
    env = scene.environmentIntensity;
  for (const l of lights) {
    const { intensity } = l;
    l.intensity = 0;
    undo.push(() => {
      l.intensity = intensity;
    });
  }
  for (const { o, black } of things) {
    const m = o.material;
    if (black) {
      o.material = black;
      undo.push(() => {
        o.material = m;
      });
      continue;
    }
    for (const s of [m].flat()) {
      if (!seen.has(s) && isStandard(s)) {
        seen.add(s);
        undo.push(dim(s));
      }
    }
  }
  scene.environmentIntensity = 0;
  return () => {
    for (const f of undo) {
      f();
    }
    scene.environmentIntensity = env;
  };
}

/** Does `o` still stand in the scene, with nothing over it hidden? */
function stands(o: threeTypes.Object3D, scene: threeTypes.Scene): boolean {
  let at: threeTypes.Object3D | null = o;
  while (at && at !== scene && at.visible) {
    at = at.parent;
  }
  return at === scene;
}

/** The lights that `scene` draws with now. */
function lightsOf(scene: threeTypes.Scene): threeTypes.Light[] {
  const out: threeTypes.Light[] = [];
  scene.traverseVisible((o) => {
    if (o instanceof Light) {
      out.push(o);
    }
  });
  return out;
}

const NONE: threeTypes.Object3D[] = [];

/**
 * Runs `draw` with only this lot of the room in its scene, its lights off: a flat list, so three does not walk the whole room. The places in the
 * world are the last frame's. (The lights stay in it, at 0: their count is in the programs' keys.)
 */
export function drawLot(room: Room, lot: number, draw: () => void): void {
  // (a new machine came between two lots: its lights in place of the old one's. With two lights less every lit program linked again, in this draw: 2 to 6 s)
  if (room.lights.some((l) => !stands(l, room.scene))) {
    room.lights = lightsOf(room.scene);
  }
  const { scene, lights } = room,
    { children, matrixWorldAutoUpdate } = scene,
    things = (room.lots[lot] ?? []).filter(({ o }) => stands(o, scene)),
    list = [...lights, ...things.map(({ o }) => o)],
    own = list.map((o) => o.children),
    lit = glowOnly(room, things);
  for (const o of list) {
    o.children = NONE;
  }
  scene.children = list;
  scene.matrixWorldAutoUpdate = false;
  draw();
  scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
  scene.children = children;
  for (const [i, o] of list.entries()) {
    o.children = own[i] ?? NONE;
  }
  lit();
}
