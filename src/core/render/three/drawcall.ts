// The draw call of a mesh, as three's `renderBufferDirect` ends (`fastdraw.ts` makes it with the vertex array bound).
import type * as threeTypes from 'three';
import type { DrawRecord } from './drawrecord';
import { isInstanced } from './vertexarray';

/** What is drawn now with a record: the mesh, the part of it for one material (null: all of it) and the scene. */
export interface Drawn {
  object: threeTypes.Object3D;
  group: threeTypes.GeometryGroup | null;
  scene: threeTypes.Scene;
}

/** The GL type of an index (0: none). */
export function indexType(gl: WebGL2RenderingContext, index: threeTypes.BufferAttribute | null): number {
  if (!index) {
    return 0;
  }
  if (index.array instanceof Uint32Array) {
    return gl.UNSIGNED_INT;
  }
  return index.array instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_BYTE;
}

/** The first vertex and the number of them: the part of the geometry that is both in its range and in the group. */
export function drawnPart(
  { drawRange, index, attributes }: threeTypes.BufferGeometry,
  group: threeTypes.GeometryGroup | null,
): [start: number, count: number] {
  const all = (index ?? attributes['position'])?.count ?? Infinity,
    start = Math.max(drawRange.start, group?.start ?? 0, 0),
    end = Math.min(drawRange.start + drawRange.count, group ? group.start + group.count : Infinity, all);
  return [start, end - start];
}

/** Draws the mesh and counts it in three's `info`. */
export function callDraw(renderer: threeTypes.WebGLRenderer, record: DrawRecord, { object, group }: Drawn): void {
  const { gl, geometry, type, bytes } = record,
    [start, count] = drawnPart(geometry, group),
    many = isInstanced(object) ? object.count : null;
  if (count < 0 || count === Infinity || many === 0) {
    return;
  }
  if (many === null) {
    if (geometry.index) {
      gl.drawElements(gl.TRIANGLES, count, type, start * bytes);
    } else {
      gl.drawArrays(gl.TRIANGLES, start, count);
    }
  } else if (geometry.index) {
    gl.drawElementsInstanced(gl.TRIANGLES, count, type, start * bytes, many);
  } else {
    gl.drawArraysInstanced(gl.TRIANGLES, start, count, many);
  }
  renderer.info.update(count, gl.TRIANGLES, many ?? 1);
}
