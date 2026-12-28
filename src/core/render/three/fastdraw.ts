// The short way to draw a mesh (docs/render/three.md "The short way to draw"). For each mesh and render, three finds the program again,
// compares some thirty fields, copies the material to its uniforms and checks the vertex array, for meshes that did not change. Here three
// draws a mesh the first time, and what it did is kept (`drawmemory.ts`). As long as nothing that three looks at has changed, the next draws
// send only what differs: the program, the material's values, the mesh's matrices and the draw call. Anything else goes to three as before,
// so the graphics card gets the same picture.
// three keeps its own idea of the program, the material and the vertex array. So before three draws again it finds no program bound
// (`leave`), which makes it send all of them, and its own vertex array is bound.
import { Vector3 } from 'three';
import type * as threeTypes from 'three';
import { callDraw } from './drawcall';
import type * as callTypes from './drawcall';
import { DrawMemory } from './drawmemory';
import { SHADOW_MAPS } from './drawrecord';
import type * as recordTypes from './drawrecord';
import type { MaterialLook } from './materiallook';
import { isLit, RenderFacts } from './renderfacts';
import { contextOf, partsOf } from './threeparts';
import type * as partTypes from './threeparts';

export class FastDraw {
  private readonly gl: WebGL2RenderingContext;
  private memory: DrawMemory;
  private units: partTypes.Units | null = null;
  private render: RenderFacts | null = null;
  private serial = 0;
  /** The vertex array three believes is bound, and the one that is. */
  private believed: WebGLVertexArrayObject | null = null;
  private bound: WebGLVertexArrayObject | null = null;
  private readonly bind: (array: WebGLVertexArrayObject | null) => void;
  /** three's own state is behind. */
  private away = false;
  /** The last draw's program, material and shadow maps (null, '': unknown). */
  private cut: recordTypes.ProgramCut | null = null;
  private look: MaterialLook | null = null;
  private shadowKey = '';
  private shadowUnits = 0;
  /** The material of three's last draw: with another one three copies its fields. */
  private slowMaterial: threeTypes.Material | null = null;
  private readonly eye = new Vector3();
  /** The cameras three has drawn with: it sets one up at its first draw. */
  private readonly cameras = new WeakSet<threeTypes.Camera>();

  constructor(private readonly renderer: threeTypes.WebGLRenderer) {
    const gl = contextOf(renderer),
      render = renderer.render.bind(renderer),
      slow = renderer.renderBufferDirect.bind(renderer),
      drop = gl.deleteVertexArray.bind(gl);
    this.gl = gl;
    this.memory = new DrawMemory(gl);
    this.bind = gl.bindVertexArray.bind(gl);
    gl.bindVertexArray = (array) => {
      this.believed = array;
      this.bound = array;
      this.bind(array);
    };
    gl.deleteVertexArray = (array) => {
      if (array) {
        this.memory.drop(array);
        // (WebGL has no array bound once the bound one is gone)
        this.believed = this.believed === array ? null : this.believed;
        this.bound = this.bound === array ? null : this.bound;
      }
      drop(array);
    };
    renderer.render = (scene, camera) => {
      this.within(new RenderFacts(renderer, scene, camera), () => {
        render(scene, camera);
      });
    };
    renderer.renderBufferDirect = (...draw) => {
      const record = this.recordOf(draw);
      if (record) {
        // oxlint-disable-next-line unicorn/no-unreadable-array-destructuring -- three's own list
        const [, scene, , , object, group] = draw;
        this.send(record, { object, group, scene });
      } else {
        this.leave();
        slow(...draw);
        this.learn(draw);
      }
    };
  }

  /** Forgets all: the context is a new one. */
  reset(): void {
    this.memory = new DrawMemory(this.gl);
    this.units = null;
    this.believed = null;
    this.bound = null;
    this.away = false;
    this.forget();
  }

  /** Hears the shadow maps of each render, and the texture units, as three passes them to the uniforms. */
  readonly heard: partTypes.Listener = (_program, { seq, map }) => {
    for (const name of SHADOW_MAPS) {
      const real = map[name];
      if (real) {
        map[name] = {
          id: name,
          setValue: (gl, value, units) => {
            if (this.render && Array.isArray(value)) {
              this.render.shadows[name] = value;
            }
            real.setValue(gl, value, units);
          },
        };
      }
    }
    const [first] = seq;
    if (first && !this.units) {
      const send = first.setValue.bind(first);
      // (three also sets a uniform by its name, with no units: that call tells nothing)
      first.setValue = (gl, value, units) => {
        if (units) {
          this.units = units;
          first.setValue = send;
        }
        send(gl, value, units);
      };
    }
  };

  private forget(): void {
    this.cut = null;
    this.look = null;
    this.shadowKey = '';
  }

  /** three draws next: it finds no program, so it sends every value again, and its own vertex array. */
  private leave(): void {
    if (this.away) {
      this.away = false;
      this.slowMaterial = null;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's state takes null: no program
      this.renderer.state.useProgram(null as unknown as WebGLProgram);
      if (this.bound !== this.believed) {
        this.bound = this.believed;
        this.bind(this.believed);
      }
    }
    this.forget();
  }

  /** Runs a render, which may be one inside another. */
  private within(render: RenderFacts, run: () => void): void {
    const { render: outer } = this;
    this.leave();
    this.slowMaterial = null;
    this.render = render;
    this.otherValues();
    try {
      run();
    } finally {
      this.leave();
      this.slowMaterial = null;
      this.render = outer;
      this.otherValues();
    }
  }

  /** The programs hold the values of another camera now. */
  private otherValues(): void {
    if (this.render) {
      this.serial += 1;
      this.render.serial = this.serial;
    }
  }

  /** The record of this draw if three would draw it as it was drawn before. */
  private recordOf(draw: recordTypes.Draw): recordTypes.DrawRecord | null {
    const { render } = this,
      [camera, , geometry, material, object] = draw;
    if (render?.usual !== true || render.camera !== camera || !this.cameras.has(camera) || !this.units) {
      return null;
    }
    const record = this.memory.of(object, material);
    if (!record) {
      return null;
    }
    const { look, cut } = record;
    return record.version === material.version &&
      record.geometry === geometry &&
      record.array.holds(geometry, object) &&
      look.current &&
      cut.program.program === record.program &&
      look.parts.currentProgram === cut.program &&
      (this.look === look ? look.same(material) : render.suits(record) && look.take(material))
      ? record
      : null;
  }

  /** Keeps what three just did for `draw`. */
  private learn([camera, , geometry, material, object]: recordTypes.Draw): void {
    const { render, believed, slowMaterial } = this;
    if (believed) {
      this.memory.rebound(believed, geometry, object);
    }
    if (render?.usual !== true) {
      return;
    }
    this.slowMaterial = material;
    if (render.camera !== camera) {
      this.otherValues();
      return;
    }
    this.cameras.add(camera);
    const parts = partsOf(this.renderer, material);
    render.learn(material, parts);
    if (believed) {
      this.memory.keep({ geometry, object, material, parts, bound: believed, copied: slowMaterial !== material });
    }
  }

  /** Draws `draw` as `record` tells. */
  private send(record: recordTypes.DrawRecord, drawn: callTypes.Drawn): void {
    const { gl, renderer, units, render } = this,
      { look, cut, material } = record,
      { array } = record.array,
      { object, scene } = drawn;
    if (!units || !render) {
      return;
    }
    this.away = true;
    if (this.cut !== cut) {
      this.cut = cut;
      this.look = null;
      renderer.state.useProgram(record.program);
      if (cut.render !== render.serial) {
        cut.render = render.serial;
        cut.sendCamera(gl, render.camera, this.eye);
        look.sendLights(gl, units);
      }
    }
    renderer.state.setMaterial(material, object.matrixWorld.determinantAffine() < 0, 0);
    if (this.look !== look) {
      this.look = look;
      this.sendShadows(cut, isLit(look.parts), units);
      look.send(gl, units, scene.environmentIntensity);
    }
    look.parts.receiveShadow = object.receiveShadow;
    cut.sendObject(gl, object);
    if (this.bound !== array) {
      this.bound = array;
      this.bind(array);
    }
    callDraw(renderer, record, drawn);
  }

  /** The shadow maps on the first texture units. They stay there from one material to the next if both take the same ones. */
  private sendShadows(cut: recordTypes.ProgramCut, lit: boolean, units: partTypes.Units): void {
    if (lit && this.shadowKey !== '' && this.shadowKey === cut.shadowKey) {
      units.setTextureUnits(this.shadowUnits);
      return;
    }
    units.resetTextureUnits();
    this.shadowKey = '';
    if (lit) {
      for (const [name, uniform] of cut.shadows) {
        uniform.setValue(this.gl, this.render?.shadows[name], units);
      }
      this.shadowKey = cut.shadowKey;
      this.shadowUnits = units.getTextureUnits();
    }
  }
}
