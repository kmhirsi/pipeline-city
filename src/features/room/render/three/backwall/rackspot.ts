// What the full rack brings to the back wall: the wooden backing panel behind it, the rubber mat under it, its own outlet beside it, and the conduit that comes
// along the wall from the breaker panel.
import { Group } from 'three';
import { softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { board } from '../furniture/shapes';
import { oak } from '../furniture/textures';
import { VENEER, VENEER_GRAIN } from '../palette';
import { FLOOR_Y, SKIRTING } from '../roomplan';
import { conduit } from './conduit';
import { MAT, PANEL, along } from './plan';

/** The backing panel: three boards of the room's black-brown wood, from the skirting to the wall's lamp. */
function backing(g: Group): void {
  const wood = mat(0xff_ff_ff, { map: oak(VENEER, VENEER_GRAIN), roughness: 0.6 }),
    x = along(PANEL.x, PANEL.w),
    foot = FLOOR_Y - SKIRTING.h,
    w = PANEL.w / 3;
  for (let k = 0; k < 3; k++) {
    g.add(board({ x: x + k * w + 25, y: PANEL.top, w: w - 50, h: foot - PANEL.top }, [0, PANEL.d], wood));
  }
}

/** What the full rack brings on the wall, in the wall's frame. */
export function rackBoard(): Group {
  const g = new Group();
  g.name = 'rack board';
  backing(g);
  g.add(conduit());
  return g;
}

/** The mat it stands on, in the same frame (it lies before the wall). */
export function rackMat(): Group {
  const g = new Group(),
    rubber = mat(0x1d_1e_22, { roughness: 0.95 });
  g.name = 'rack mat';
  g.add(softBox({ x: along(PANEL.x, PANEL.w), y: FLOOR_Y - MAT.h, w: PANEL.w, h: MAT.h }, 200, 25_400, rubber, 60));
  return g;
}
