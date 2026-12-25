// The text monitor's body in 3D (`display0`): a plain terminal, another product than the graphics monitor (`monitor3d.ts`), on the same plan and
// with its cables at the same seats. A 478 x 320 mm shell of bone plastic with a 16:10 screen (446 x 279 mm) set 9 mm deep in a wide bezel; a
// tall chin with the maker's name and big keys; the back one deep, round housing with vents; a round neck on an oval foot.
import {
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Path,
  PlaneGeometry,
  Shape,
  Vector2,
} from 'three';
import type * as threeTypes from 'three';
import { drawLockup } from '@/core/render/brands';
import { extrude, paint, place, rectBox, SEG, softBox } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { noStandIn } from '@/core/render/three/lightmapmix';
import { mat } from '@/core/render/three/materials';
import { MONITOR_K, TEXT_D } from '@/features/board/render/layout/layout';
import { monitorPlan, monitorSeats, ports } from './monitor3d';
import type * as planTypes from './monitor3d';
import { vents } from './monitorback';
import { BONE, FOOT_T, MM, PAD, ratingLabel, roundRect, smooth, step } from './monitorparts';
import { contactShadow } from './monitorstand';

type Rect = geometryTypes.RectLike;

/** The screen: 446 mm wide, 16:10; the bezel over it. */
const SCREEN_W = 446 * MM,
  SCREEN_H = SCREEN_W / 1.6,
  TOP = 14 * MM,
  SIDE = 16 * MM;
/** The bezel's face stands this far out of the panel's back (its screen 9 mm behind it), and its rounded edge. */
const FACE = 390,
  EDGE = 3 * MM;

/** A rect `w` x `h` on the monitor's rect `m`, on the same middle and bottom edge (the cables leave both monitors at the same places). */
const onBottom = (m: Rect, w: number, h: number): Rect => ({ x: m.x + (m.w - w) / 2, y: m.y + m.h - h, w, h });

/** The text monitor's own place on the monitor's rect `m`, which is the bigger graphics monitor's: its plan stands on it. */
const textPlace = (m: Rect): Rect => onBottom(m, TEXT_D.w * MONITOR_K, TEXT_D.h * MONITOR_K);

/** The shell's outline on the monitor's rect `m`. */
export const textPanel = (m: Rect): Rect => onBottom(m, SCREEN_W + 2 * SIDE, textPlace(m).h);

/** The picture's rect on the monitor's rect `m`. */
export const textScreen = (m: Rect): Rect => ({
  x: m.x + (m.w - SCREEN_W) / 2,
  y: textPlace(m).y + TOP,
  w: SCREEN_W,
  h: SCREEN_H,
});

/** The middle of the chin. */
const chinMid = (m: Rect): number => (textScreen(m).y + SCREEN_H + m.y + m.h) / 2;

/** The middle of the power light in the chin (layout x and y), and the depth of the face it is in. */
export const textLed = (m: Rect, z0: number): { x: number; y: number; z: number } => {
  const p = textPanel(m);
  return { x: p.x + p.w - 27 * MM, y: chinMid(m), z: z0 + FACE };
};

interface Mats {
  shell: threeTypes.MeshStandardMaterial;
  dark: threeTypes.Material;
  rubber: threeTypes.Material;
}

/** The bezel: the shell's front as a frame round the screen, its edges rounded in and out, and the black glass behind it. */
function bezel(R: Group, { m, z0 }: { m: Rect; z0: number }, { shell }: Mats): void {
  const p = textPanel(m),
    s = textScreen(m),
    gap = 1.2 * MM,
    frame = new Shape(),
    hole = new Path();
  roundRect(frame, [p.x + EDGE, -(p.y + p.h) + EDGE, p.x + p.w - EDGE, -p.y - EDGE], 11 * MM);
  roundRect(hole, [s.x - gap - EDGE, -(s.y + s.h) - gap - EDGE, s.x + s.w + gap + EDGE, -s.y + gap + EDGE], 7 * MM);
  frame.holes.push(hole);
  const g = extrude(frame, {
    depth: FACE - 2 * EDGE,
    bevelEnabled: true,
    bevelThickness: EDGE,
    bevelSize: EDGE,
    bevelSegments: SEG.monitorBevel / 2,
    curveSegments: SEG.curveRound,
  });
  const o = new Mesh(smooth(g), shell);
  o.position.z = z0 + EDGE;
  R.add(place(o));
  const pane = { x: s.x - 3 * MM, y: s.y - 3 * MM, w: s.w + 6 * MM, h: s.h + 6 * MM };
  R.add(rectBox(pane, z0 + 176, z0 + 181, new MeshBasicMaterial({ color: 0x05_06_08 })));
}

/** The chin's maker's name at the west, its four keys and the round power key at the east. */
function chin(R: Group, { m, z0 }: { m: Rect; z0: number }, { dark }: Mats): void {
  const p = textPanel(m),
    y = chinMid(m),
    zf = z0 + FACE;
  const name = paint({ w: 512, h: 64 }, (c, _w, h) => {
    drawLockup(c, 'hikari', { x: 4, y: h / 2, h: h * 0.8, ink: '#3c3f46', acc: null });
  });
  const logo = new Mesh(
    new PlaneGeometry(2240, 280),
    mat(0xff_ff_ff, { map: name, transparent: true, roughness: 0.6 }),
  );
  logo.position.set(p.x + 18 * MM + 1120, -y, zf + 3);
  R.add(logo);
  for (let k = 0; k < 4; k++) {
    const key = { x: p.x + p.w - (128 - k * 21) * MM, y: y - 4 * MM, w: 16 * MM, h: 8 * MM };
    R.add(softBox(key, zf - 30, zf + 1.6 * MM, dark, 1.4 * MM));
  }
}

/** The back: the shell's shoulder off the bezel, one deep round housing on it, its vents and its label. */
function back(R: Group, plan: planTypes.MonitorPlan, { shell, dark }: Mats): void {
  const p = textPanel(plan.panel.r),
    { z0 } = plan.panel,
    h = plan.hump.r,
    deep = { ...plan, hump: { r: h, z0: z0 - 33 * MM, z1: z0 } };
  // (their front rolls end behind the black glass at z0 + 176)
  R.add(step(p, { zf: z0 + 30, d: 4 * MM, t: 6 * MM, s: 20 * MM, rad: 14 * MM }, shell));
  R.add(step(h, { zf: z0 - 10.5 * MM, d: 4.5 * MM, t: 18 * MM, s: 26 * MM, rad: 46 * MM }, shell));
  R.add(vents(deep, dark));
  const label = new Mesh(
    new PlaneGeometry(80 * MM, 45.5 * MM),
    ratingLabel({ model: 'HK21-T    21" text monitor', panel: '1600 x 1000  60 Hz', serial: 'HK21T2604417' }),
  );
  label.rotation.y = Math.PI;
  label.position.set(h.x + 75 * MM, -(h.y + h.h - 60 * MM), z0 - 33 * MM - 2);
  R.add(label);
}

/** The stand: a block on the housing's back, a round neck down from it, an oval foot with a rolled edge on a rubber sheet. */
function stand(R: Group, { plan, deskY }: { plan: planTypes.MonitorPlan; deskY: number }, m: Mats): void {
  const c = plan.column,
    f = plan.foot,
    { x } = plan.vesa,
    zc = (c.z0 + c.z1) / 2,
    top = plan.vesa.y - 24 * MM,
    floor = deskY - PAD;
  R.add(
    softBox(
      { x: x - 36 * MM, y: top, w: 72 * MM, h: 62 * MM },
      c.z0 + 1.5 * MM,
      plan.panel.z0 - 31 * MM,
      m.shell,
      9 * MM,
    ),
  );
  const neck = new Mesh(new CylinderGeometry(15 * MM, 17 * MM, floor - top - 30 * MM, SEG.drum), m.shell);
  neck.position.set(x, -(floor + top + 30 * MM) / 2, zc);
  R.add(place(neck));
  const half = f.r.w / 2,
    at = (r: number, y: number): Vector2 => new Vector2(half - r * MM, y * MM),
    profile = [new Vector2(0, 0), at(1.5, 0), at(0.4, 1.2), at(0, 3), at(0.6, 5), at(3, 7), at(9, 8.4), at(30, 10.5)],
    dish = new LatheGeometry([...profile, at(90, FOOT_T / MM), new Vector2(0, FOOT_T)], SEG.drum * 2);
  dish.scale(1, 1, (f.z1 - f.z0) / f.r.w);
  // (its flat top would mirror the window's stand-in spot to the desk's views: `monitorstand.ts` `footFinish`)
  const foot = new Mesh(dish, noStandIn(m.shell.clone()));
  foot.position.set(x, -floor, (f.z0 + f.z1) / 2);
  const pad = new CylinderGeometry(half - 5 * MM, half - 5 * MM, PAD, SEG.drum * 2);
  pad.scale(1, 1, (f.z1 - f.z0) / f.r.w);
  const sheet = new Mesh(pad, m.rubber);
  sheet.position.set(x, -(deskY - PAD / 2), (f.z0 + f.z1) / 2);
  const shadow = contactShadow(f.r.w, f.z1 - f.z0);
  shadow.position.set(x, -deskY + 3, (f.z0 + f.z1) / 2);
  R.add(place(foot), place(sheet), shadow);
}

/** The body: everything but the picture, its glass and the power light. */
export function terminalBody(m: Rect, { deskY, z0 }: { deskY: number; z0: number }): Group {
  const R = new Group(),
    plan = monitorPlan(textPlace(m), deskY, z0),
    mats: Mats = {
      shell: mat(BONE, { roughness: 0.6 }),
      dark: mat(0x2a_2d_32, { roughness: 0.6 }),
      rubber: mat(0x05_06_08, { roughness: 0.92 }),
    };
  bezel(R, { m, z0 }, mats);
  chin(R, { m, z0 }, mats);
  back(R, plan, mats);
  stand(R, { plan, deskY }, mats);
  ports(R, monitorSeats(m, z0), mats);
  return R;
}
