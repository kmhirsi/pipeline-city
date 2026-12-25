// The parts of three's WebGLRenderer that its types leave out and that the frame's cuts use (`lightblocks.ts`, `fastdraw.ts`): what it keeps
// for a material, and its programs with their uniforms. Read against three 0.187 (`threeparts.test.ts` holds the number): on a new three, read
// `WebGLRenderer.setProgram`, `WebGLUniforms`, `WebGLMaterials`, `WebGLBindingStates` and `WebGLTextures` again first.
import type * as threeTypes from 'three';

/** Three's texture units (`WebGLTextures`). A material's samplers take the units one after the other, the shadow maps first. */
export interface Units {
  resetTextureUnits: () => void;
  getTextureUnits: () => number;
  setTextureUnits: (n: number) => void;
}

/** One uniform of a program, or an array of them: `setValue` sends a value if it is not the one the program has. */
export interface Uniform {
  id: string | number;
  setValue: (gl: WebGL2RenderingContext, value: unknown, units?: Units) => void;
}

/** A program's uniforms (`WebGLUniforms`): the ones three sends for a material, in order, and all of them by name. */
export interface Uniforms {
  seq: Uniform[];
  map: Partial<Record<string, Uniform>>;
}

/** A program as three keeps it. `program` is gone once no material uses it. */
export interface Program {
  program: WebGLProgram | undefined;
  getUniforms: () => Uniforms;
  getAttributes: () => Record<string, { location: number }>;
}

/** What three keeps for a material it has drawn: its program, the values of its uniforms, and what they were made for. */
export interface MaterialParts {
  currentProgram?: Program;
  uniforms: Record<string, { value: unknown } | undefined>;
  needsLights?: boolean;
  lightsStateVersion?: number;
  envMap?: threeTypes.Texture | null;
  receiveShadow?: boolean;
}

/** What three keeps for `m`. */
export const partsOf = (r: threeTypes.WebGLRenderer, m: threeTypes.Material): MaterialParts =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types call it unknown
  r.properties.get(m) as MaterialParts;

/** The renderer's WebGL2 context. */
export function contextOf(r: threeTypes.WebGLRenderer): WebGL2RenderingContext {
  const gl = r.getContext();
  if (!('bindVertexArray' in gl)) {
    throw new TypeError('no WebGL2 context');
  }
  return gl;
}

/** Hears of a program's uniforms once, at their first use, before three reads them. */
export type Listener = (program: Program, uniforms: Uniforms) => void;

/** Tells `heard` of each program `r` makes from now on. The list is a new one after a lost context: call it again then. */
export function onPrograms(r: threeTypes.WebGLRenderer, heard: Listener): void {
  const { programs } = r.info;
  if (!programs) {
    throw new Error('the renderer has no list of its programs');
  }
  // (three adds each program here as it makes it)
  programs.push = (...made) => {
    for (const p of made) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types leave its uniforms open
      const own = p as unknown as Program,
        read = own.getUniforms.bind(own);
      own.getUniforms = () => {
        const all = read();
        own.getUniforms = read;
        heard(own, all);
        return all;
      };
    }
    return Array.prototype.push.apply(programs, made);
  };
}
