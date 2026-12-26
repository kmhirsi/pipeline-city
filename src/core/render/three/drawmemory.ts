// What three did for each mesh it drew, kept for the next draws (`fastdraw.ts`): a record for each mesh and material, over one look for each
// material, one cut for each program and one note for each vertex array.
import type * as threeTypes from 'three';
import { indexType } from './drawcall';
import { isPlainDraw, ProgramCut } from './drawrecord';
import type * as recordTypes from './drawrecord';
import { MaterialLook } from './materiallook';
import type * as partTypes from './threeparts';
import { VertexArray } from './vertexarray';
import type * as arrayTypes from './vertexarray';

/** How many materials of one mesh are kept (a mesh of many groups, a mesh that changes its look). */
const KEPT = 6;

/** A draw three just did: with what it keeps for the material, and with the vertex array it bound. */
interface Done extends arrayTypes.Shape {
  material: threeTypes.Material;
  parts: partTypes.MaterialParts;
  bound: WebGLVertexArrayObject;
  /** three copied the material's fields to the uniforms for it (it does so at each change of material). */
  copied: boolean;
}

export class DrawMemory {
  private readonly records = new WeakMap<threeTypes.Object3D, recordTypes.DrawRecord[]>();
  private readonly cuts = new WeakMap<partTypes.Program, ProgramCut>();
  private readonly looks = new WeakMap<threeTypes.Material, MaterialLook>();
  private readonly arrays = new WeakMap<WebGLVertexArrayObject, VertexArray>();

  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** How `object` was drawn with `material`. */
  of(object: threeTypes.Object3D, material: threeTypes.Material): recordTypes.DrawRecord | undefined {
    return this.records.get(object)?.find((r) => r.material === material);
  }

  /** The vertex array is gone. */
  drop(array: WebGLVertexArrayObject): void {
    const known = this.arrays.get(array);
    if (known) {
      known.stale = true;
      this.arrays.delete(array);
    }
  }

  /** three drew `object` with this vertex array: what it held before may be gone. */
  rebound(array: WebGLVertexArrayObject, geometry: threeTypes.BufferGeometry, object: threeTypes.Object3D): void {
    if (this.arrays.get(array)?.holds(geometry, object) === false) {
      this.drop(array);
    }
  }

  /** Keeps a draw of three's, if it is of a kind that is known here. */
  keep(done: Done): void {
    const { material, geometry, object, bound, parts } = done,
      program = parts.currentProgram,
      look = this.lookOf(done);
    if (!look || !program?.program || !isPlainDraw(done, material)) {
      return;
    }
    const cut = this.cutOf(program);
    if (!cut.known) {
      return;
    }
    let array = this.arrays.get(bound);
    if (!array) {
      this.arrays.set(bound, (array = new VertexArray(bound, program, done)));
    }
    const { gl } = this,
      { index } = geometry,
      record: recordTypes.DrawRecord = {
        gl,
        material,
        version: material.version,
        geometry,
        look,
        cut,
        program: program.program,
        array,
        type: indexType(gl, index),
        bytes: index?.array.BYTES_PER_ELEMENT ?? 0,
      },
      others = this.records.get(object)?.filter((r) => r.material !== material) ?? [];
    this.records.set(object, [record, ...others].slice(0, KEPT));
  }

  private cutOf(program: partTypes.Program): ProgramCut {
    let cut = this.cuts.get(program);
    if (!cut) {
      this.cuts.set(program, (cut = new ProgramCut(program)));
    }
    return cut;
  }

  /** The material's look (null: three did not copy the fields, so what the uniforms hold is not known). */
  private lookOf({ material, parts, copied }: Done): MaterialLook | null {
    const old = this.looks.get(material);
    if (old?.of(parts) === true && old.take(material)) {
      return old;
    }
    if (!copied) {
      return null;
    }
    if (old) {
      old.current = false;
    }
    const look = new MaterialLook(material, parts);
    this.looks.set(material, look);
    return look;
  }
}
