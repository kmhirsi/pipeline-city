// The two monitors whole (`propMonitor.ts` shows one of them): the body, the picture, the glass, the LED; and the bias light they share.
import { BoxGeometry, Group, Mesh, Path, RectAreaLight, Shape } from 'three';
import type * as threeTypes from 'three';
import { extrude, SEG } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mergeWithin } from '@/core/render/three/merge';
import { seeThrough } from '@/core/render/three/pick';
import type { MonitorKind } from '../desk/screen/types';
import { glassRect, monitorBody, monitorPlan } from './monitor3d';
import type * as planTypes from './monitor3d';
import { MM, roundRect } from './monitorparts';
import { terminalBody, textLed, textScreen } from './monitorterm';
import { NEON_WASH } from './palette';
import { glassPane } from './propPicture';

/** Where the monitor stands: the desk top's height (2D y down) and the depth of its back; `only`: build this monitor alone (a showcase). */
export interface MonitorMount {
  deskY: number;
  z0: number;
  only?: MonitorKind;
}

/** What both monitors share: the power light's material and the picture's. */
export interface MonitorLook {
  lit: threeTypes.Material;
  picture: threeTypes.Material;
}

/** A monitor whole: its body in a few draws, its picture in the rect `screen` (its front at `z0` + 184) and the glass over it. */
function whole(
  body: threeTypes.Group,
  { screen, glass, z0 }: { screen: geometryTypes.RectLike; glass: geometryTypes.RectLike; z0: number },
  look: MonitorLook,
): threeTypes.Group {
  const g = new Group();
  // (its baked occlusion: the column into the back, the foot on the desk; `vertexao.ts` casts it for the monitor that shows at the build)
  g.userData['ao'] = 40 * MM;
  mergeWithin(body); // (the housing, bracket and stand in a few draws, every tier)
  const face = new Mesh(new BoxGeometry(screen.w, screen.h, 4), look.picture);
  face.position.set(screen.x + screen.w / 2, -(screen.y + screen.h / 2), z0 + 182);
  g.add(body, face, glassPane(glass, z0));
  return g;
}

/** The graphics monitor (`monitor3d.ts`), its power light in the chin and the line of light on its back. */
export function graphicsMonitor(
  [m, screen]: readonly [geometryTypes.RectLike, geometryTypes.RectLike],
  mount: MonitorMount,
  look: MonitorLook,
): threeTypes.Group {
  const { z0 } = mount,
    g = whole(monitorBody(m, screen, mount), { screen, glass: glassRect(m, screen), z0 }, look);
  g.add(powerLed({ x: m.x + m.w - 330, y: m.y + m.h - 145, z: z0 + 182 }, look.lit));
  g.add(backRing(monitorPlan(m, mount.deskY, z0), look.lit));
  return g;
}

/** The text monitor (`monitorterm.ts`) and its power light. */
export function textMonitor(m: geometryTypes.RectLike, mount: MonitorMount, look: MonitorLook): threeTypes.Group {
  const screen = textScreen(m),
    g = whole(terminalBody(m, mount), { screen, glass: screen, z0: mount.z0 }, look);
  g.add(powerLed(textLed(m, mount.z0), look.lit));
  return g;
}

/** A line of light on the back's housing, round the boss the stand screws to. */
function backRing({ boss, hump }: planTypes.MonitorPlan, lit: threeTypes.Material): threeTypes.Object3D {
  const { x, y, w, h } = boss.r,
    out = 190,
    ring = new Shape(),
    hole = new Path();
  roundRect(ring, [x - out, -(y + h) - out, x + w + out, -y + out], 760);
  roundRect(hole, [x - out + 46, -(y + h) - out + 46, x + w + out - 46, -y + out - 46], 714);
  ring.holes.push(hole);
  const o = new Mesh(extrude(ring, { depth: 12, bevelEnabled: false, curveSegments: SEG.caseCurve }), lit);
  o.position.z = hump.z0 - 10;
  return seeThrough(o);
}

/** The bias light behind the back, facing the wall. */
export function biasLight(m: geometryTypes.RectLike, z0: number): RectAreaLight {
  const bias = new RectAreaLight(NEON_WASH, 0, m.w - 400, m.h - 400);
  // (behind the housing's hump and its mount boss, not inside them: the game's area light casts no shadow, but the light bake's does, and a
  // strip shut in the housing gave the wall no baked light)
  bias.position.set(m.x + m.w / 2, -(m.y + m.h / 2), z0 - 40 * MM);
  return bias;
}

/** The power light: a 5 mm light pipe in the chin's east end, a hair proud of it. */
function powerLed(at: { x: number; y: number; z: number }, lit: threeTypes.Material): threeTypes.Object3D {
  const pipe = new Shape();
  roundRect(pipe, [-58, -13, 58, 13], 13);
  const led = new Mesh(extrude(pipe, { depth: 4, bevelEnabled: false, curveSegments: SEG.caseCurve }), lit);
  led.position.set(at.x, -at.y, at.z);
  return seeThrough(led);
}
