// The lights in uniform buffers (docs/render/three.md "The lights' blocks"). three keeps every light in each program's own uniforms, as
// view space places: when the camera moves, each program takes each field of each light again (a room frame sent 3,300 `uniform3f`), and the
// shadow matrices go up again with each material. Here each array of lights is a std140 block, one buffer for all the programs: it is
// filled once a render, and only if a value changed. The shaders read the same names, so the picture is the same.
// Use: make every `WebGLRenderer` with `litRenderer` (`litrenderer.ts`): the chunks are patched for all of them, and a renderer without the buffers draws no light.
import { ShaderChunk } from 'three';
import type * as threeTypes from 'three';
import { contextOf } from './threeparts';
import type * as partTypes from './threeparts';

/** A field of a light in its block: where it starts and how many floats it takes. */
interface Field {
  name: string;
  at: number;
  size: number;
}

/** An array of lights in a block: the fields of one (none: a matrix each), the floats from one to the next, and the block's binding point. */
export interface LightBlock {
  fields: readonly Field[];
  stride: number;
  point: number;
}

const FLOATS: Readonly<Record<string, number>> = { float: 1, vec2: 2, vec3: 3, vec4: 4 };
/** The floats a value of `size` starts on a multiple of, by std140. */
const alignOf = (size: number): number => (size > 2 ? 4 : size);
const roundUp = (n: number, to: number): number => Math.ceil(n / to) * to;

/** The std140 places of a GLSL struct's fields (the text between its braces). Throws on a type that is no float or vector. */
export function std140(body: string): Pick<LightBlock, 'fields' | 'stride'> {
  const fields: Field[] = [];
  let end = 0;
  for (const m of body.matchAll(/(?<type>\w+)\s+(?<name>\w+)\s*;/gu)) {
    const { type = '', name = '' } = m.groups ?? {},
      size = FLOATS[type];
    if (size === undefined) {
      throw new Error(`light blocks: ${name} is a ${type}`);
    }
    const at = roundUp(end, alignOf(size));
    fields.push({ name, at, size });
    end = at + size;
  }
  return { fields, stride: roundUp(end, 4) };
}

/** Each light array of the patched chunks, by its uniform's name. */
export const LIGHT_BLOCKS = new Map<string, LightBlock>();
const BLOCK = 'Block_';

const STRUCT = /struct (?<type>\w+) \{(?<body>[^}]*)\};/gu,
  ARRAY = /uniform (?<type>\w+) (?<name>\w+)\[ (?<count>\w+) \];/gu;

/** The chunk with its arrays of lights and of shadow matrices in blocks; the layouts go in `LIGHT_BLOCKS`. */
export function inBlocks(chunk: string): string {
  const structs = new Map<string, Pick<LightBlock, 'fields' | 'stride'>>([['mat4', { fields: [], stride: 16 }]]);
  for (const { groups } of chunk.matchAll(STRUCT)) {
    structs.set(groups?.['type'] ?? '', std140(groups?.['body'] ?? ''));
  }
  let out = chunk;
  for (const { 0: line, groups } of chunk.matchAll(ARRAY)) {
    const { type = '', name = '', count = '' } = groups ?? {},
      layout = structs.get(type);
    if (layout) {
      out = out.replace(line, `layout( std140 ) uniform ${BLOCK}${name} { ${type} ${name}[ ${count} ]; };`);
      // (point 0 is each program's default, so no block has it)
      LIGHT_BLOCKS.set(name, { ...layout, point: LIGHT_BLOCKS.get(name)?.point ?? LIGHT_BLOCKS.size + 1 });
    }
  }
  return out;
}

ShaderChunk.lights_pars_begin = inBlocks(ShaderChunk.lights_pars_begin);
ShaderChunk.shadowmap_pars_fragment = inBlocks(ShaderChunk.shadowmap_pars_fragment);
ShaderChunk.shadowmap_pars_vertex = inBlocks(ShaderChunk.shadowmap_pars_vertex);
for (const name of [
  'directionalLights',
  'pointLights',
  'spotLights',
  'rectAreaLights',
  'hemisphereLights',
  'directionalLightShadows',
  'pointLightShadows',
  'spotLightShadows',
  'directionalShadowMatrix',
  'pointShadowMatrix',
  'spotLightMatrix',
]) {
  if (!LIGHT_BLOCKS.has(name)) {
    throw new Error(`light blocks: three has no uniform array ${name} to patch`);
  }
}

/** One light as three keeps it for the shaders (each field a number, a vector or a colour), or a matrix. */
type Light = Record<string, unknown> | threeTypes.Matrix4;

const hasXyz = (v: object): v is { x: number; y: number; z?: number } => 'x' in v && 'y' in v;
const hasRgb = (v: object): v is { r: number; g: number; b: number } => 'r' in v && 'g' in v && 'b' in v;

/** Writes the field value `v` at `at`. Returns whether it changed. */
function write(to: Float32Array, at: number, v: unknown): boolean {
  let [a, b, c] = [0, 0, 0],
    n = 3;
  if (typeof v === 'number') {
    a = v;
    n = 1;
  } else if (typeof v !== 'object' || v === null) {
    throw new TypeError('light blocks: a light has a field that is no number and no vector');
  } else if (hasRgb(v)) {
    ({ r: a, g: b, b: c } = v);
  } else if (hasXyz(v)) {
    ({ x: a, y: b, z: c = 0 } = v);
    n = v.z === undefined ? 2 : 3;
  }
  let changed = to[at] !== Math.fround(a);
  to[at] = a;
  if (n > 1) {
    changed ||= to[at + 1] !== Math.fround(b);
    to[at + 1] = b;
  }
  if (n > 2) {
    changed ||= to[at + 2] !== Math.fround(c);
    to[at + 2] = c;
  }
  return changed;
}

const isMatrix = (l: Light): l is threeTypes.Matrix4 => 'isMatrix4' in l;

/** Writes the lights into `to`, as `block` lays them out. Returns whether a value changed. */
export function fillBlock(block: LightBlock, lights: readonly Light[], to: Float32Array): boolean {
  let changed = false;
  for (const [i, light] of lights.entries()) {
    const at = i * block.stride;
    if (isMatrix(light)) {
      const { elements } = light;
      for (let k = 0; k < 16; k++) {
        const v = Math.fround(elements[k] ?? 0);
        changed ||= to[at + k] !== v;
        to[at + k] = v;
      }
      continue;
    }
    for (const f of block.fields) {
      changed = write(to, at + f.at, light[f.name]) || changed;
    }
  }
  return changed;
}

/** The buffer of one block. It stands in each program for the uniforms three would have set there (`WebGLUniforms.upload` calls `setValue`). */
class BlockBuffer implements partTypes.Uniform {
  private data = new Float32Array(0);
  private readonly buffer: WebGLBuffer;
  /** The render and the lights it was last filled for. */
  private frame = -1;
  private lights: unknown = null;

  constructor(
    readonly id: string,
    private readonly block: LightBlock,
    private readonly on: { gl: WebGL2RenderingContext; render: { frame: number } },
  ) {
    this.buffer = on.gl.createBuffer();
  }

  setValue(_gl: unknown, value: unknown): void {
    const { gl, render } = this.on,
      { frame } = render;
    if (frame === this.frame && value === this.lights) {
      return; // (another program of this render: the lights are the same)
    }
    this.frame = frame;
    this.lights = value;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's own array of this block's lights
    const lights = value as readonly Light[];
    const { block } = this,
      size = Math.max(1, lights.length) * block.stride,
      grown = size > this.data.length;
    if (grown) {
      this.data = new Float32Array(size);
    }
    if (!fillBlock(block, lights, this.data) && !grown) {
      return;
    }
    if (grown) {
      gl.bindBufferBase(gl.UNIFORM_BUFFER, block.point, this.buffer);
      gl.bufferData(gl.UNIFORM_BUFFER, this.data, gl.DYNAMIC_DRAW);
    } else {
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.buffer);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.data);
    }
  }
}

/** The buffers of the blocks on `renderer`'s context: gives what puts them in a program, at the binding points of its blocks. */
export function blockBuffers(renderer: threeTypes.WebGLRenderer): partTypes.Listener {
  const gl = contextOf(renderer),
    { render } = renderer.info,
    buffers = new Map<string, BlockBuffer>();
  const bufferOf = (id: string, block: LightBlock): BlockBuffer => {
    let b = buffers.get(id);
    if (!b) {
      buffers.set(id, (b = new BlockBuffer(id, block, { gl, render })));
    }
    return b;
  };
  return ({ program }, uniforms) => {
    if (!program) {
      return;
    }
    uniforms.seq = uniforms.seq.map((u) => {
      const id = String(u.id),
        block = LIGHT_BLOCKS.get(id),
        index = block ? gl.getUniformBlockIndex(program, BLOCK + id) : gl.INVALID_INDEX;
      if (!block || index === gl.INVALID_INDEX) {
        return u;
      }
      gl.uniformBlockBinding(program, index, block.point);
      return bufferOf(id, block);
    });
  };
}
