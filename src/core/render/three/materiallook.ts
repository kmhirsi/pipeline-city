// What a material last gave its uniforms (`fastdraw.ts`). three copies every field of a material to its uniforms at each change of material
// (`WebGLMaterials.refreshMaterialUniforms`), though nearly all of them stand from frame to frame. A `MaterialLook` holds the fields as they
// were after three's own copy: the same fields, the same uniforms. A change of the numbers a fade, a glow or the window's mirror sets is
// copied here (`take`); any other change is left to three.

import type * as threeTypes from 'three';
import { PC_LIGHT } from './pclight';
import type * as partTypes from './threeparts';

/** The fields of the materials the game draws often (basic, Lambert, standard); a kind without one leaves it out. */
interface Fields {
  opacity: number;
  alphaTest: number;
  side: threeTypes.Side;
  color?: threeTypes.Color;
  emissive?: threeTypes.Color;
  emissiveIntensity?: number;
  metalness?: number;
  roughness?: number;
  lightMapIntensity?: number;
  aoMapIntensity?: number;
  envMapIntensity?: number;
  normalScale?: threeTypes.Vector2;
  bumpScale?: number;
  displacementScale?: number;
  displacementBias?: number;
  reflectivity?: number;
  refractionRatio?: number;
  envMap?: threeTypes.Texture | null;
  envMapRotation?: threeTypes.Euler;
}

const SLOTS = [
  'map',
  'alphaMap',
  'bumpMap',
  'normalMap',
  'displacementMap',
  'emissiveMap',
  'specularMap',
  'lightMap',
  'aoMap',
  'metalnessMap',
  'roughnessMap',
];
type Slot = readonly [name: string, texture: threeTypes.Texture];

/** How many of the numbers `read` writes `take` can pass on, how many it writes of the material, and of each texture's place. */
const SOFT = 13,
  OWN = 25,
  PLACE = 7;

/** What `read` writes for a field that the kind of material has not (each place is written: the numbers are read into one shared list). */
const NO_COLOR = { r: 0, g: 0, b: 0 },
  NO_TURN = { x: 0, y: 0, z: 0 };

/** How many numbers of its own a physical material has, after the textures' places. */
const COAT = 13;

/** Writes the numbers of a physical material (cloth, lacquer). */
function readCoat(m: threeTypes.MeshPhysicalMaterial, to: Float64Array, at: number): void {
  const { sheenColor, specularColor } = m;
  to[at] = m.ior;
  to[at + 1] = m.diffuseRoughness;
  to[at + 2] = m.sheen;
  to[at + 3] = m.sheenRoughness;
  to[at + 4] = sheenColor.r;
  to[at + 5] = sheenColor.g;
  to[at + 6] = sheenColor.b;
  to[at + 7] = m.clearcoat;
  to[at + 8] = m.clearcoatRoughness;
  to[at + 9] = m.specularIntensity;
  to[at + 10] = specularColor.r;
  to[at + 11] = specularColor.g;
  to[at + 12] = specularColor.b;
}

const isCoated = (m: threeTypes.Material): m is threeTypes.MeshPhysicalMaterial => 'isMeshPhysicalMaterial' in m;

/** The fields by name, whatever the kind. */
const fieldsOf = (m: threeTypes.Material): Fields => m;

/** Writes the fields that go to the uniforms into `to`: first the `SOFT` ones, then those that stand (`OWN`), then each texture's place. */
function read(f: Fields, slots: readonly Slot[], to: Float64Array): void {
  const { color = NO_COLOR, emissive = NO_COLOR, normalScale = NO_TURN, envMapRotation: turn = NO_TURN } = f;
  to[0] = f.opacity;
  to[1] = color.r;
  to[2] = color.g;
  to[3] = color.b;
  to[4] = emissive.r;
  to[5] = emissive.g;
  to[6] = emissive.b;
  to[7] = f.emissiveIntensity ?? 0;
  to[8] = f.metalness ?? 0;
  to[9] = f.roughness ?? 0;
  to[10] = f.lightMapIntensity ?? 0;
  to[11] = f.aoMapIntensity ?? 0;
  to[12] = f.envMapIntensity ?? 0;
  to[13] = f.alphaTest;
  to[14] = f.side;
  to[15] = normalScale.x;
  to[16] = normalScale.y;
  to[17] = f.bumpScale ?? 0;
  to[18] = f.displacementScale ?? 0;
  to[19] = f.displacementBias ?? 0;
  to[20] = f.reflectivity ?? 0;
  to[21] = f.refractionRatio ?? 0;
  to[22] = turn.x;
  to[23] = turn.y;
  to[24] = turn.z;
  let at = OWN;
  for (const [, t] of slots) {
    placeOf(t, to, at);
    at += PLACE;
  }
}

/** Writes where a texture lies on its mesh. */
function placeOf({ offset, repeat, center, rotation }: threeTypes.Texture, to: Float64Array, at: number): void {
  to[at] = offset.x;
  to[at + 1] = offset.y;
  to[at + 2] = repeat.x;
  to[at + 3] = repeat.y;
  to[at + 4] = center.x;
  to[at + 5] = center.y;
  to[at + 6] = rotation;
}

/** The numbers of the material `take` looks at now. */
let now = new Float64Array(OWN);

/** A uniform of a program, with the value the material keeps for it. */
export type Sent = readonly [uniform: partTypes.Uniform, value: { value: unknown }];

/** The lights' uniforms, which three sends once a program and render (but the area lights' textures and a spot light's), and the PCs' light (`pclight.ts`). */
const LIGHTS = new Set<string | number>([
  'ambientLightColor',
  'lightProbe',
  'sunLights',
  'sunLightShadows',
  'sunShadowMatrix',
  'sunShadowCascade',
  'directionalLights',
  'directionalLightShadows',
  'directionalShadowMatrix',
  'spotLights',
  'spotLightShadows',
  'spotLightMatrix',
  'pointLights',
  'pointLightShadows',
  'pointShadowMatrix',
  'hemisphereLights',
  'rectAreaLights',
  ...PC_LIGHT,
]);

const set = (u: { value: unknown } | undefined, v: number | undefined): void => {
  if (u && v !== undefined) {
    u.value = v;
  }
};

const copy = (u: { value: unknown } | undefined, c: threeTypes.Color | undefined, k = 1): void => {
  if (u && c) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's own colour of this uniform
    (u.value as threeTypes.Color).copy(c).multiplyScalar(k);
  }
};

export class MaterialLook {
  /** The environment it asks for (null: the scene's). */
  readonly env: threeTypes.Texture | null;
  /** No later look of the same material took its place. */
  current = true;
  private readonly program: partTypes.Program | undefined;
  /** The program's uniforms, in three's order (the samplers take their units by it): the lights', and the rest. */
  private readonly lights: Sent[] = [];
  private readonly rest: Sent[] = [];
  private readonly slots: readonly Slot[];
  private readonly was: Float64Array;
  /** Where the physical material's numbers start in `was`. */
  private readonly coat: number;
  private readonly uniforms: partTypes.MaterialParts['uniforms'];
  /** The game's own shader: its fields go to no uniform. */
  private readonly own: boolean;
  /** The strength of the scene's environment, where the material has none of its own. */
  private readonly surround: { value: unknown } | undefined;

  /** Right after three drew with `m`, whose uniforms are its fields then. */
  constructor(
    m: threeTypes.Material,
    readonly parts: partTypes.MaterialParts,
  ) {
    const f = fieldsOf(m);
    this.program = parts.currentProgram;
    this.uniforms = parts.uniforms;
    this.own = 'isShaderMaterial' in m;
    this.env = f.envMap ?? null;
    this.surround = parts.needsLights === true && !this.env ? parts.uniforms['envMapIntensity'] : undefined;
    this.slots = SLOTS.flatMap((name) => {
      const t: unknown = Reflect.get(m, name);
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the slots hold textures
      return typeof t === 'object' && t !== null ? [[name, t as threeTypes.Texture] as const] : [];
    });
    this.coat = OWN + this.slots.length * PLACE;
    this.was = new Float64Array(this.coat + (isCoated(m) ? COAT : 0));
    read(f, this.slots, this.was);
    if (isCoated(m)) {
      readCoat(m, this.was, this.coat);
    }
    for (const uniform of this.program?.getUniforms().seq ?? []) {
      const value = parts.uniforms[uniform.id];
      if (value) {
        (LIGHTS.has(uniform.id) ? this.lights : this.rest).push([uniform, value]);
      }
    }
  }

  /** Still for this material as three keeps it? */
  of(parts: partTypes.MaterialParts): boolean {
    return this.parts === parts && this.uniforms === parts.uniforms && this.program === parts.currentProgram;
  }

  /** Between two draws with this look three asks for no more. */
  same(m: threeTypes.Material): boolean {
    return !this.own || Reflect.get(m, 'uniformsNeedUpdate') !== true;
  }

  /** The material as it is now goes to its uniforms. False: it changed in a way that only three passes on. */
  take(m: threeTypes.Material): boolean {
    if (this.own) {
      return this.uniforms === this.parts.uniforms && this.same(m);
    }
    const f = fieldsOf(m),
      { was, slots } = this;
    if (this.uniforms !== this.parts.uniforms || (f.envMap ?? null) !== this.env) {
      return false;
    }
    for (const [name, t] of slots) {
      // (a matrix set by hand has no numbers to compare)
      if (Reflect.get(m, name) !== t || !t.matrixAutoUpdate) {
        return false;
      }
    }
    if (now.length < was.length) {
      now = new Float64Array(was.length);
    }
    read(f, slots, now);
    if (isCoated(m)) {
      readCoat(m, now, this.coat);
    }
    for (let i = SOFT; i < was.length; i++) {
      if (now[i] !== was[i]) {
        return false;
      }
    }
    for (let i = 0; i < SOFT; i++) {
      if (now[i] !== was[i]) {
        this.pass(f);
        was.set(now.subarray(0, SOFT));
        break;
      }
    }
    return true;
  }

  /** The values of the lights to the program. */
  sendLights(gl: WebGL2RenderingContext, units: partTypes.Units): void {
    for (const [uniform, held] of this.lights) {
      uniform.setValue(gl, held.value, units);
    }
  }

  /** The material's own values to the program; `surround` is the strength of the scene's environment. */
  send(gl: WebGL2RenderingContext, units: partTypes.Units, surround: number): void {
    set(this.surround, surround);
    for (const [uniform, held] of this.rest) {
      uniform.setValue(gl, held.value, units);
    }
  }

  /** The `SOFT` fields to the uniforms, as `WebGLMaterials` copies them. */
  private pass(f: Fields): void {
    const { uniforms: u } = this;
    set(u['opacity'], f.opacity);
    copy(u['diffuse'], f.color);
    copy(u['emissive'], f.emissive, f.emissiveIntensity);
    set(u['metalness'], f.metalness);
    set(u['roughness'], f.roughness);
    if (this.slots.some(([name]) => name === 'lightMap')) {
      set(u['lightMapIntensity'], f.lightMapIntensity);
    }
    if (this.slots.some(([name]) => name === 'aoMap')) {
      set(u['aoMapIntensity'], f.aoMapIntensity);
    }
    if (this.env) {
      set(u['envMapIntensity'], f.envMapIntensity);
    }
  }
}
