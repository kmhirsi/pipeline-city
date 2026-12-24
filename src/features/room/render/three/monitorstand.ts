// The monitor's stand (`monitor3d.ts`): a brushed aluminium column with a cable hole, on a thin chamfered foot plate with a boss under the column.
import { Mesh, MeshBasicMaterial, Path, PlaneGeometry, ShaderChunk, Shape } from 'three';
import type * as threeTypes from 'three';
import { extrude, paint, place, rectBox, SEG } from '@/core/render/three/geometry';
import { STAND_IN_DECAY } from '@/core/render/three/lightmapmix';
import { seeThrough } from '@/core/render/three/pick';
import type { MonitorPlan } from './monitor3d';
import type { MonitorMats } from './monitorback';
import { FOOT_T, MM, PAD, roundRect, slab, smooth } from './monitorparts';

/** What the stand is built from: the plan and the desk top. */
interface Stand {
  p: MonitorPlan;
  deskY: number;
}

/** The foot's plate is 7 mm thick, its edges cut 1.2 mm; the boss under the column fills the rest of the foot's height. */
const PLATE_T = 7 * MM,
  CUT = 1.2 * MM;
/** The plate's front edge stays this far behind the plan's: the foot stands behind the desk's felt mat, not on its edge. */
const SHY = 10 * MM;
/** The brushed grain: one tile of it to this many units. */
const GRAIN = 900;

/** Brushed aluminium's grain, painted: fine streaks along the brush, each a little lighter or darker (a tile repeats every `GRAIN` units). */
export function brushed(): threeTypes.Texture | null {
  return paint({ w: 256, h: 256, repeat: [1 / GRAIN, 1 / GRAIN] }, (c, w, h) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    let seed = 7;
    for (let y = 0; y < h; y++) {
      seed = (seed * 16_807) % 2_147_483_647;
      c.fillStyle = `rgba(0,0,0,${((seed / 2_147_483_647) * 0.16).toFixed(3)})`;
      c.fillRect(0, y, w, 1);
    }
  });
}

/**
 * The column in one piece: a 70 x 30 mm aluminium blade brushed along its length, its edges rounded, the cable hole through it (28 x 51 mm),
 * the slider's track down its front.
 */
export function stem(R: threeTypes.Group, { p, deskY }: Stand, { alu, dark }: MonitorMats): void {
  const c = p.column,
    cx = p.vesa.x,
    foot = deskY - PAD - FOOT_T,
    hy0 = foot - 112.3 * MM,
    hy1 = foot - 61.5 * MM,
    cz1 = c.z1 - 5.9 * MM,
    S = 6 * MM,
    hw = 14 * MM;
  // (down into the foot's plate: the boss hides its rounded end)
  const bottom = deskY - PAD - 2 * MM;
  const col = new Shape();
  roundRect(col, [c.r.x + S, -bottom + S, c.r.x + c.r.w - S, -c.r.y - S], 4 * MM);
  const hole = new Path();
  roundRect(hole, [cx - hw - S, -hy1 - S, cx + hw + S, -hy0 + S], hw + S);
  col.holes.push(hole);
  const cg = extrude(col, {
    depth: cz1 - c.z0 - 2 * S,
    bevelEnabled: true,
    bevelThickness: S,
    bevelSize: S,
    bevelSegments: SEG.monitorBevel / 2,
    curveSegments: SEG.curveRound,
  });
  const column = new Mesh(smooth(cg), lengthwise(alu));
  column.position.z = c.z0 + S;
  R.add(place(column));
  const ty = p.vesa.y + 30 * MM;
  R.add(rectBox({ x: cx - 3.2 * MM, y: ty, w: 6.4 * MM, h: hy0 - 16 * MM - ty }, cz1 - 4, cz1 + 3, dark));
}

/** The stand's finish with its grain turned a quarter: the column is brushed along its length, the foot across its width. */
function lengthwise(alu: threeTypes.MeshStandardMaterial): threeTypes.Material {
  const m = alu.clone();
  if (alu.map) {
    m.map = alu.map.clone();
    m.map.rotation = Math.PI / 2;
  }
  return m;
}

// three's direct lights without the window's stand-in spot (`STAND_IN_DECAY`), as a mesh with a light map leaves it out
const SPOT_INFO = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const NO_WINDOW_SPOT = ShaderChunk.lights_fragment_begin.replace(
  SPOT_INFO,
  `${SPOT_INFO}\n\t\tif ( abs( spotLight.decay - ${STAND_IN_DECAY.toFixed(3)} ) < 0.001 ) directLight.color = vec3( 0.0 );`,
);

/**
 * The foot's finish: the stand's, without the window's stand-in spot. The plate's flat satin top mirrors that one spot to the desk's views (a
 * glare many times its diffuse light), and the spot's wide soft shadow edge, which three filters with five noise-turned taps, shows in the glare
 * as a dither over the plate, with the column's shadow a dark square in it. The room's probe gives the plate the window's soft light, the lamps
 * their own; a key of its own keeps the material and its program apart from the column's.
 */
function footFinish(alu: threeTypes.Material): threeTypes.Material {
  const finish = alu.clone();
  finish.onBeforeCompile = (sh: threeTypes.WebGLProgramParametersWithUniforms) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', NO_WINDOW_SPOT);
  };
  finish.customProgramCacheKey = () => 'noWindowSpot';
  return finish;
}

/** The soft dark patch the foot leaves on the desk: its outline, blurred. */
function contactShadow(w: number, d: number): threeTypes.Mesh {
  const pad = 0.16,
    map = paint({ w: 128, h: 128 }, (c, cw, ch) => {
      // (the outline is drawn off the canvas; only its blurred shadow lands on it)
      c.shadowColor = '#000000';
      c.shadowBlur = cw * pad * 0.8;
      c.shadowOffsetX = cw * 2;
      c.beginPath();
      roundRect(c, [cw * (pad - 2), ch * pad, cw * (-1 - pad), ch * (1 - pad)], cw * 0.12);
      c.fill();
    });
  const k = 1 / (1 - 2 * pad),
    g = new PlaneGeometry(w * k, d * k);
  g.rotateX(-Math.PI / 2);
  const shade = new MeshBasicMaterial({ map, color: 0x00_00_00, transparent: true, opacity: 0.55, depthWrite: false });
  return seeThrough(new Mesh(g, shade));
}

/**
 * The foot: a thin plate with its edges cut (the cut catches the light), a rolled boss the column stands in, a rubber sheet under it down to
 * the desk (no gap), and its soft shadow on the desk.
 */
export function base(R: threeTypes.Group, { p, deskY }: Stand, { alu, rubber }: MonitorMats): void {
  const f = p.foot,
    cx = p.vesa.x,
    c = p.column,
    depth = f.z1 - f.z0 - SHY,
    zc = f.z0 + depth / 2,
    finish = footFinish(alu);
  const pg = slab({ w: f.r.w, h: depth, d: PLATE_T - 2 * CUT }, { t: CUT, s: CUT, rad: 28 * MM, seg: SEG.bevelFlat });
  pg.rotateX(Math.PI / 2);
  const plate = new Mesh(pg, finish);
  plate.position.set(cx, -(deskY - PAD - PLATE_T) - CUT, zc);
  // the boss: from the foot's top 5 mm down into the plate, its top edge rolled
  const roll = 4 * MM,
    bg = slab({ w: 96 * MM, h: 52 * MM, d: FOOT_T - PLATE_T + 5 * MM - 2 * roll }, { t: roll, s: roll, rad: 15 * MM });
  bg.rotateX(Math.PI / 2);
  const boss = new Mesh(bg, finish);
  boss.position.set(cx, -(deskY - PAD - FOOT_T) - roll, (c.z0 + c.z1 - 5.9 * MM) / 2);
  // the rubber sheet, in from the plate's edge
  const rg = slab(
    { w: f.r.w - 8 * MM, h: depth - 8 * MM, d: PAD - 2 },
    { t: 1, s: 1, rad: 24 * MM, seg: SEG.bevelFlat },
  );
  rg.rotateX(Math.PI / 2);
  const sheet = new Mesh(rg, rubber);
  sheet.position.set(cx, -(deskY - PAD) - 1, zc);
  const shadow = contactShadow(f.r.w, depth);
  shadow.position.set(cx, -deskY + 3, zc);
  R.add(place(plate), place(boss), place(sheet), shadow);
}
