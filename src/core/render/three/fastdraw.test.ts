import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Texture,
} from 'three';
import type * as threeTypes from 'three';
import { describe, expect, it, vi } from 'vitest';
import { drawnPart } from './drawcall';
import { isPlainDraw } from './drawrecord';
import { FastDraw } from './fastdraw';
import { MaterialLook } from './materiallook';
import { contextOf } from './threeparts';
import type * as partTypes from './threeparts';

const triangle = (): BufferGeometry =>
  new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3));

type Drawn = [camera: unknown, scene: unknown, geometry: BufferGeometry, material: threeTypes.Material];

const isMesh = (o: threeTypes.Object3D): o is Mesh<BufferGeometry, MeshBasicMaterial> => o instanceof Mesh;

/** A stand-in for three's renderer that notes who draws: `three` for its own way, `short` for the draw calls of ours. */
function fakeRenderer() {
  const log: string[] = [],
    arrays = new Map<unknown, object>(),
    parts = new Map<threeTypes.Material, partTypes.MaterialParts>(),
    uniform = (id: string): partTypes.Uniform => ({
      id,
      setValue: () => {
        log.push(`set ${id}`);
      },
    }),
    seq = [uniform('opacity')],
    program: partTypes.Program = {
      program: {},
      getUniforms: () => ({ seq, map: { modelMatrix: uniform('modelMatrix') } }),
      getAttributes: () => ({ position: { location: 0 } }),
    },
    gl = {
      TRIANGLES: 4,
      bindVertexArray: (_array: object | null) => {
        log.push('bind');
      },
      deleteVertexArray: () => 0,
      drawArrays: () => {
        log.push('short');
      },
    },
    units = { resetTextureUnits: () => 0, getTextureUnits: () => 0, setTextureUnits: () => 0 },
    renderer = {
      getContext: () => gl,
      getRenderTarget: () => ({}),
      clippingPlanes: [],
      localClippingEnabled: false,
      info: { update: () => 0 },
      properties: { get: (m: threeTypes.Material) => parts.get(m) },
      state: {
        useProgram: (p: unknown) => {
          log.push(p === null ? 'no program' : 'program');
        },
        setMaterial: () => 0,
      },
      render(scene: Scene, camera: threeTypes.Camera) {
        for (const o of scene.children) {
          if (isMesh(o)) {
            this.renderBufferDirect(camera, scene, o.geometry, o.material, o, null);
          }
        }
      },
      renderBufferDirect(...draw: unknown[]) {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/no-unreadable-array-destructuring -- as `render` above gives them
        const [, , geometry, material] = draw as Drawn;
        log.push('three');
        if (!parts.has(material)) {
          parts.set(material, { currentProgram: program, uniforms: { opacity: { value: 1 } } });
        }
        const array = arrays.get(geometry) ?? {};
        arrays.set(geometry, array);
        gl.bindVertexArray(array);
        for (const u of seq) {
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the uniforms here take any
          u.setValue(gl as unknown as WebGL2RenderingContext, 1, units);
        }
      },
    };
  return {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the parts the code reads
    renderer: renderer as unknown as threeTypes.WebGLRenderer,
    log,
    program,
    uniforms: { seq, map: {} },
    /** three drops the vertex array of the last mesh. */
    deleteLast: (context: object) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the context above
      (context as WebGL2RenderingContext).deleteVertexArray([...arrays.values()].at(-1) ?? null);
    },
  };
}

/** A scene of three meshes, and what a frame of it does. */
function stage() {
  const fake = fakeRenderer(),
    fast = new FastDraw(fake.renderer),
    scene = new Scene(),
    camera = new PerspectiveCamera(),
    material = new MeshBasicMaterial(),
    meshes = [0, 1, 2].map(() => new Mesh(triangle(), material));
  fast.heard(fake.program, fake.uniforms);
  scene.add(...meshes);
  const frame = (): string[] => {
    fake.log.length = 0;
    fake.renderer.render(scene, camera);
    return [...fake.log];
  };
  const ways = (): string[] => frame().filter((l) => l === 'three' || l === 'short');
  return { ...fake, fast, scene, material, meshes, frame, ways };
}

const SHORT = ['short', 'short', 'short'];

describe('the short way to draw', () => {
  it('lets three draw each mesh first, and none after that', () => {
    const { ways } = stage();
    expect(ways()).toStrictEqual(['three', 'three', 'three']);
    expect(ways()).toStrictEqual(SHORT);
    expect(ways()).toStrictEqual(SHORT);
  });

  it('leaves three no program and its own vertex array, so that it sends all again', () => {
    const { frame, meshes } = stage();
    frame();
    meshes[0]?.geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); // (three draws this one)
    expect(frame().slice(-2)).toStrictEqual(['no program', 'bind']);
  });

  it('gives a mesh back to three when its geometry, its material or the way it is drawn changes', () => {
    const { ways, meshes, material } = stage(),
      [, second] = meshes;
    ways();
    second?.geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    expect(ways()).toStrictEqual(['short', 'three', 'short']);
    expect(ways()).toStrictEqual(SHORT);
    material.needsUpdate = true;
    expect(ways()).toStrictEqual(['three', 'three', 'three']);
    expect(ways()).toStrictEqual(SHORT);
    material.opacity = 0.5;
    expect(ways()).toStrictEqual(SHORT);
  });

  it('gives a mesh with a changed index back to three, which sends it as it draws', () => {
    const { ways, meshes } = stage(),
      index = new BufferAttribute(new Uint16Array([0, 1, 2]), 1);
    meshes[2]?.geometry.setIndex(index);
    ways();
    index.needsUpdate = true;
    expect(ways()).toStrictEqual(['short', 'short', 'three']);
  });

  it('forgets a vertex array that three deletes', () => {
    const { ways, renderer, deleteLast } = stage();
    ways();
    deleteLast(renderer.getContext());
    expect(ways()).toStrictEqual(['short', 'short', 'three']);
  });

  it('keeps the texture units when a program made before is first set by name, with no units', () => {
    const { ways, fast, renderer, program } = stage(),
      late: partTypes.Uniform = { id: 'late', setValue: vi.fn<partTypes.Uniform['setValue']>() };
    fast.heard(program, { seq: [late], map: {} });
    ways();
    late.setValue(contextOf(renderer), 1);
    expect(ways()).toStrictEqual(SHORT);
  });

  it('forgets all with the context', () => {
    const { ways, fast, program, uniforms } = stage();
    ways();
    ways();
    fast.reset();
    fast.heard(program, uniforms);
    expect(ways()).toStrictEqual(['three', 'three', 'three']);
  });
});

const lookOf = (m: threeTypes.Material, uniforms: partTypes.MaterialParts['uniforms']): MaterialLook =>
  new MaterialLook(m, { uniforms });

describe('what a material gave its uniforms', () => {
  it('passes on a fade and a glow as three does', () => {
    const m = new MeshStandardMaterial({ emissive: 0xff_ff_ff }),
      uniforms = { opacity: { value: 1 }, emissive: { value: m.emissive.clone() } },
      look = lookOf(m, uniforms);
    expect(look.take(m)).toBe(true);
    m.opacity = 0.5;
    m.emissiveIntensity = 3;
    expect(look.take(m)).toBe(true);
    expect(uniforms.opacity.value).toBe(0.5);
    expect(uniforms.emissive.value.r).toBe(3);
  });

  it('sends what all materials share with the lights, once for a program, and not with each material', () => {
    const sent: string[] = [],
      seq = ['opacity', 'uPcBox', 'uPcLight', 'pointLights'].map((id) => ({
        id,
        setValue: () => {
          sent.push(id);
        },
      })),
      uniforms = Object.fromEntries(seq.map(({ id }) => [id, { value: 1 }])),
      currentProgram: partTypes.Program = {
        program: {},
        getUniforms: () => ({ seq, map: {} }),
        getAttributes: () => ({}),
      },
      look = new MaterialLook(new MeshStandardMaterial(), { uniforms, currentProgram }),
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the uniforms here take any
      gl = {} as unknown as WebGL2RenderingContext,
      units = { resetTextureUnits: () => 0, getTextureUnits: () => 0, setTextureUnits: () => 0 };
    look.send(gl, units, 1);
    expect(sent).toStrictEqual(['opacity']);
    look.sendLights(gl, units);
    expect(sent).toStrictEqual(['opacity', 'uPcBox', 'uPcLight', 'pointLights']);
  });

  it('takes a kind with fewer fields after one with more', () => {
    const lit = new MeshStandardMaterial({ emissive: 0xff_ff_ff }),
      flat = new MeshBasicMaterial({ color: 0 }),
      looks = [lookOf(lit, {}), lookOf(flat, {})];
    expect(looks[0]?.take(lit)).toBe(true);
    expect(looks[1]?.take(flat)).toBe(true);
  });

  it('leaves another sheen or coat of a physical material to three', () => {
    const m = new MeshPhysicalMaterial({ sheen: 1, clearcoat: 1, map: new Texture() }),
      look = lookOf(m, {});
    expect(look.take(m)).toBe(true);
    m.sheenColor.g = 0.5;
    expect(look.take(m)).toBe(false);
    m.sheenColor.g = 0;
    expect(look.take(m)).toBe(true);
    m.clearcoat = 0.5;
    expect(look.take(m)).toBe(false);
  });

  it('leaves a new texture, a moved one and another side to three', () => {
    const map = new Texture(),
      m = new MeshStandardMaterial({ map }),
      look = lookOf(m, {});
    map.offset.x = 0.5;
    expect(look.take(m)).toBe(false);
    map.offset.x = 0;
    expect(look.take(m)).toBe(true);
    m.side = 2;
    expect(look.take(m)).toBe(false);
    m.side = 0;
    m.map = new Texture();
    expect(look.take(m)).toBe(false);
  });

  it('leaves a shader of the game to three when it asks for its uniforms again', () => {
    const m = new ShaderMaterial(),
      look = lookOf(m, {});
    expect(look.take(m)).toBe(true);
    m.uniformsNeedUpdate = true;
    expect(look.take(m)).toBe(false);
  });
});

describe('the draws that can go the short way', () => {
  it('are the plain meshes in the known materials', () => {
    const geometry = triangle(),
      object = new Mesh(geometry);
    expect(isPlainDraw({ geometry, object }, new MeshStandardMaterial())).toBe(true);
    expect(isPlainDraw({ geometry, object }, new ShaderMaterial())).toBe(true);
    expect(isPlainDraw({ geometry, object: new InstancedMesh(geometry, undefined, 2) }, new MeshBasicMaterial())).toBe(
      true,
    );
    expect(isPlainDraw({ geometry, object }, new MeshPhysicalMaterial({ sheen: 1 }))).toBe(true);
    expect(isPlainDraw({ geometry, object }, new MeshPhysicalMaterial({ transmission: 1 }))).toBe(false);
    const coated = new MeshPhysicalMaterial({ clearcoatMap: new Texture() });
    expect(isPlainDraw({ geometry, object }, coated)).toBe(false);
    expect(isPlainDraw({ geometry, object }, new MeshBasicMaterial({ wireframe: true }))).toBe(false);
    expect(isPlainDraw({ geometry, object: new Group() }, new MeshBasicMaterial())).toBe(false);
  });

  it('take the part of the geometry that three takes', () => {
    const geometry = triangle();
    expect(drawnPart(geometry, null)).toStrictEqual([0, 3]);
    geometry.setDrawRange(1, 1);
    expect(drawnPart(geometry, null)).toStrictEqual([1, 1]);
    geometry.setDrawRange(0, Infinity);
    expect(drawnPart(geometry, { start: 2, count: 9 })).toStrictEqual([2, 1]);
  });
});
