// The laptop's sheets that no merge takes (`laptop.ts`): its shade on the desk, and the lit picture with the glass over it.
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { paint } from '@/core/render/three/geometry';
import { seeThrough } from '@/core/render/three/pick';
import { pictureMaterial, screenGlass } from '../propPicture';
import { MM } from '../propUnits';
import { BODY, LEAN, LID, PANEL, onLid } from './plan';
import { stack } from './rings';

/** How far the shade reaches past the body (mm), and its sheet's pixels. */
const SHADE = { past: 26, w: 96, h: 72 } as const;

/** Its shade where it stands: the desk's light bake does not know it, and Low draws no shadow maps. */
export function shade(): threeTypes.Object3D {
  const map = paint({ w: SHADE.w, h: SHADE.h }, (c, w, h) => {
    const steps = 12,
      reach = (SHADE.past * 2 * w) / (BODY.w + 2 * SHADE.past);
    c.fillStyle = 'rgba(0,0,0,0.085)';
    for (let i = 0; i < steps; i++) {
      const k = (reach * (i + 0.5)) / steps;
      c.beginPath();
      c.roundRect(k, k, w - 2 * k, h - 2 * k, reach - k * 0.7);
      c.fill();
    }
  });
  const m = new Mesh(
    new PlaneGeometry((BODY.w + 2 * SHADE.past) * MM, (BODY.d + 2 * SHADE.past) * MM),
    new MeshBasicMaterial({ map, color: 0x00_00_00, transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 6;
  return seeThrough(m);
}

/** The lit panel and the glass over the whole lid, in the lid's own frame. */
export function panel(map: threeTypes.Texture | null): Group {
  const g = new Group(),
    picture = new Mesh(new PlaneGeometry(PANEL.w * MM, PANEL.h * MM), pictureMaterial(map)),
    size = { w: LID.w - 2 * LID.rim, d: LID.h - 2 * LID.rim, r: LID.r - LID.rim },
    glass = new Mesh(
      stack(size, [{ y: 0 }], { seg: 6 })
        .rotateX(Math.PI / 2)
        .scale(MM, MM, MM),
      screenGlass(),
    );
  glass.geometry.computeVertexNormals();
  picture.position.set(0, (PANEL.up + PANEL.h / 2) * MM, (LID.front + 0.36) * MM);
  glass.position.set(0, (LID.foot + LID.h / 2) * MM, (LID.front + 0.52) * MM);
  g.add(picture, seeThrough(glass));
  const [x, y, z] = onLid(0, 0, 0);
  g.position.set(x * MM, y * MM, z * MM);
  g.rotation.x = -LEAN;
  return g;
}
