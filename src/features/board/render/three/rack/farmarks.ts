// The marks of a rack from afar (docs/render/rack.md, "From afar"): a label, a badge or a vent's picture is one flat square with its own picture, so each is a
// draw. Too small to read from where the far shapes draw, they are off every camera's layer there. The servers' lights are one set there (`farlights.ts`).
import type * as threeTypes from 'three';
import { isInstancedMesh, isMesh } from '@/core/render/three/nodes';
import { FarLights } from './farlights';
import { LIGHTS } from './lamps';
import { UNDRAWN } from '@/core/render/three/pick';

/** A mark is no larger than this, corner to corner: 18 cm. */
const MARK = 4200;
function isMark(o: threeTypes.Object3D): boolean {
  if (!isMesh(o) || (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) !== 6) {
    return false;
  }
  o.geometry.computeBoundingSphere();
  return (o.geometry.boundingSphere?.radius ?? 0) * 2 < MARK;
}

export class FarMarks {
  marks: readonly threeTypes.Object3D[] = [];
  private readonly lights: FarLights;
  private far = false;

  /** `own`: marks that are too long for the rule (`MARK`). */
  constructor(
    private readonly root: threeTypes.Object3D,
    private readonly own: readonly threeTypes.Object3D[] = [],
  ) {
    this.lights = new FarLights(root);
  }

  /** Read them again: a device came, went or opened. */
  build(): void {
    const { root, far } = this,
      marks: threeTypes.Object3D[] = [...this.own],
      lights: threeTypes.InstancedMesh[] = [];
    this.show(false);
    this.lights.build([]);
    root.traverseVisible((o) => {
      if (isMark(o)) {
        marks.push(o);
      } else if (isMesh(o) && isInstancedMesh(o) && o.name === LIGHTS) {
        lights.push(o);
      }
    });
    this.marks = marks;
    this.lights.build(lights);
    this.show(far);
  }

  /** From afar (true) they do not draw. */
  show(far: boolean): void {
    this.far = far;
    for (const o of this.marks) {
      o.layers.set(far ? UNDRAWN : 0);
    }
    this.lights.show(far);
  }

  /** From afar the lights show what the servers wrote since the last picture. */
  follow(): void {
    this.lights.follow();
  }
}
