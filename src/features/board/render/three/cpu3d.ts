/* oxlint-disable import/max-dependencies -- one model: its 2D art, its geometry and its materials */
// The processor in 3D (docs/render/board.md "CPU"): one model for the case, Build my PC and the gallery. The package stands on its socket: the
// substrate wears the 2D package art (`cpuArt`: the pad rows, the capacitor ring, the die's far floorplan) and its capacitors stand up where the
// art draws them; the die is a block of silicon whose top wears the die view's floorplan with every name, in its own frame drawn at `CPU_S`.
// The heat spreader over it is satin nickel, laser-etched with the part's name; it fades away over the die view's band (`lod`) and the die shows,
// as the 2D lid does. The first two tiers wear a plain flat lid, the later ones a stepped one: a flange glued to the substrate, a plateau on it.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { drawLockup } from '@/core/render/brands';
import type * as brandsTypes from '@/core/render/brands';
import { dieShow } from '@/core/render/lod/lod';
import type { Theme } from '@/core/render/theme';
import { fadeTree } from '@/core/render/three/artlod';
import { instanced, softBox } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { CERAMIC, mat } from '@/core/render/three/materials';
import { getSpec } from '@/features/board/sim/specs';
import type * as specsTypes from '@/features/board/sim/specs';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { DIE, PKG } from '../layout/layout';
import { cpuArt, cpuCaps } from '../devices';
import { LV_PART } from './artset3d';
import type * as artset3dTypes from './artset3d';
import { decal, outlinePts, shapeOf, slab, tex } from './casekit3d';
import { lidInk, lidLook } from './cpulook';
import type * as cpulookTypes from './cpulook';
import { LIVE_Z, dieArt, silicon } from './die3d';
import { mendMat } from './mend3d';

type CpuSpec = specsTypes.CpuSpec;

/** The package's depths off the board: the substrate's top, the die's top, the lid's flange and its top (the cooler's plate rests there, cooler3d.ts). */
export const CPU_Z = {
  base: BOARD_Z + 70,
  sub: BOARD_Z + 118,
  die: BOARD_Z + 134,
  flange: BOARD_Z + 152,
  top: BOARD_Z + 260,
} as const;

export interface Cpu3D {
  root: Group;
  /** The heat spreader with its etching: it fades as the die view comes in (`lod`). */
  lid: Group;
  /** The materials that follow the part's state (`PartSkin`). */
  skin: MeshStandardMaterial[];
  /** The lit seam of a second-hand one (`mend3d.ts`). */
  seam: MeshStandardMaterial | null;
  /** The die's face and the depth over it, in its frame, where the live die runs (`Chips3D.face`). */
  die: { root: Object3D; z: number };
  /** A point over the die's middle: where the zoom that drives `lod` is read. */
  centre: Object3D;
  /** The zoom seen over the die (screen pixels per unit): the lid fades over the die view's band and the die's face shows. */
  lod: (zoom: number) => void;
}

const grow = (r: geometryTypes.RectLike, e: number): geometryTypes.RectLike => ({
  x: r.x - e,
  y: r.y - e,
  w: r.w + 2 * e,
  h: r.h + 2 * e,
});

/** A small hash of a part's id: its lot number and its matrix code stay the same from build to build. */
function hash(s: string): number {
  let h = 2_166_136_261;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ (s.codePointAt(i) ?? 0), 16_777_619);
  }
  return h >>> 0;
}

/** A cell of the matrix code of side `n`: its solid L on the left and the bottom, its clock marks on the top and the right, else the bit of `r`. */
function matrixOn(at: { i: number; j: number; n: number }, r: number): boolean {
  const { i, j, n } = at;
  if (i === 0 || j === n - 1) {
    return true;
  }
  if (j === 0) {
    return i % 2 === 0;
  }
  return i === n - 1 ? j % 2 === 1 : (r >>> 16) % 2 === 0;
}

/** Who etches its name on the lid. */
const makerOf = (spec: CpuSpec): brandsTypes.BrandId => spec.maker ?? 'axiom';
/** The part as it left its maker: a second-hand one is still the old maker's. */
function asNew(spec: CpuSpec): CpuSpec {
  const own = spec.used && getSpec(spec.used.of);
  return own?.kind === 'cpu' ? own : spec;
}

/**
 * The lid's laser etching for a `w` x `h` face: the maker, the model, its cores and threads, a lot line and a matrix code, and the pin 1 mark at
 * the bottom left corner (where the substrate's gold triangle is). Dark on clear: it lies over the nickel.
 */
function etching(spec: CpuSpec, w: number, h: number): threeTypes.Texture | null {
  const W = 1024,
    H = Math.round((W * h) / w);
  return tex(`cpu-etch-${spec.id}-${W}x${H}`, W, H, (c) => {
    c.clearRect(0, 0, W, H);
    const ink = lidInk(spec),
      m = W * 0.07,
      [name = ''] = spec.name.split(' ('),
      model = name.toUpperCase(),
      cores = spec.cores ?? 1,
      n = hash(spec.id);
    drawLockup(c, makerOf(spec), { x: m, y: m + W * 0.05, h: W * 0.1, ink, acc: null });
    c.fillStyle = ink;
    c.textBaseline = 'alphabetic';
    c.font = `600 ${Math.round(W * 0.062)}px sans-serif`;
    c.fillText(model, m, m + W * 0.17);
    c.font = `500 ${Math.round(W * 0.036)}px monospace`;
    c.fillText(
      `${cores}C / ${cores * (spec.threads ?? 1)}T   TIER ${spec.tier}   ${spec.id.toUpperCase()}`,
      m,
      m + W * 0.235,
    );
    c.fillText(`L${n.toString(16).toUpperCase().padStart(8, '0')}   PIPELINE CITY`, m + W * 0.06, H - m);
    // pin 1
    c.beginPath();
    c.moveTo(m * 0.55, H - m * 0.55);
    c.lineTo(m * 0.55 + W * 0.04, H - m * 0.55);
    c.lineTo(m * 0.55, H - m * 0.55 - W * 0.04);
    c.fill();
    // the matrix code: its solid L on the left and the bottom, its clock marks on the top and the right, the cells from the id
    const N = 14,
      s = Math.round(W * 0.011),
      x0 = W - m - N * s,
      y0 = H - m - N * s;
    let r = n || 1;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        r = (Math.imul(r, 1_103_515_245) + 12_345) >>> 0;
        if (matrixOn({ i, j, n: N }, r)) {
          c.fillRect(x0 + i * s, y0 + j * s, s, s);
        }
      }
    }
  });
}

/** The substrate's capacitors where the art draws them: a ceramic body between two tinned ends. */
function capacitors(g: Group): void {
  const body: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [],
    ends: typeof body = [];
  for (const c of cpuCaps()) {
    const along = c.w > c.h,
      cx = c.x + c.w / 2,
      cy = c.y + c.h / 2,
      L = Math.max(c.w, c.h),
      W = Math.min(c.w, c.h);
    body.push({ x: cx, y: -cy, z: CPU_Z.sub + 5, sx: along ? L - 8 : W, sy: along ? W : L - 8, sz: 10 });
    for (const k of [-1, 1]) {
      const o = k * (L / 2 - 2.5);
      ends.push({
        x: cx + (along ? o : 0),
        y: -(cy + (along ? 0 : o)),
        z: CPU_Z.sub + 5.5,
        sx: along ? 5 : W,
        sy: along ? W : 5,
        sz: 11,
      });
    }
  }
  const cube = new BoxGeometry(1, 1, 1);
  g.add(
    instanced(cube, mat(CERAMIC, { roughness: 0.6 }), body),
    instanced(cube, mat(0xb9_ba_bf, { metalness: 0.8, roughness: 0.35 }), ends),
  );
}

/** The four small blocks beside the plateau of a chip with four small cores, two at its north edge and two at its south. */
function studs(lid: Group, rim: geometryTypes.RectLike, m: MeshStandardMaterial): void {
  const w = rim.w * 0.36,
    h = 92;
  for (const x of [rim.x + 46, rim.x + rim.w - 46 - w]) {
    for (const y of [rim.y + 26, rim.y + rim.h - 26 - h]) {
      lid.add(softBox({ x, y, w, h }, CPU_Z.flange - 2, CPU_Z.top, m, 14));
    }
  }
}

/** The face of the lid that carries the etching: its rectangle by the lid's form. */
function plateau(form: cpulookTypes.LidLook['form'], rim: geometryTypes.RectLike): geometryTypes.RectLike {
  if (form === 'studded') {
    return { ...grow(DIE, -24), y: rim.y + 150, h: rim.h - 300 };
  }
  return { flat: grow(rim, -20), stepped: grow(DIE, -24), tall: grow(DIE, -58) }[form];
}

/** The lid (`cpulook.ts`), a black bead of sealant where it meets the substrate. Returns its metals (`PartSkin`). */
function spreader(lid: Group, spec: CpuSpec): MeshStandardMaterial[] {
  const look = lidLook(spec),
    rim = grow(DIE, 26),
    top = plateau(look.form, rim);
  const bead = shapeOf(outlinePts(grow(rim, 3), 32));
  lid.add(slab(bead, CPU_Z.sub, CPU_Z.sub + 5, mat(0x05_06_08, { roughness: 0.7 })));
  if (look.form === 'flat') {
    lid.add(softBox(rim, CPU_Z.sub + 2, CPU_Z.top, look.top, 22));
  } else {
    const flange = shapeOf(outlinePts(rim, 30));
    lid.add(slab(flange, CPU_Z.sub + 2, CPU_Z.flange, look.flange, 5));
    lid.add(softBox(top, CPU_Z.flange - 2, CPU_Z.top, look.top, 18));
  }
  if (look.form === 'studded') {
    studs(lid, rim, look.top);
  }
  const etch = etching(spec, top.w - 60, top.h - 60);
  if (etch) {
    const e = new Mesh(
      new PlaneGeometry(top.w - 60, top.h - 60),
      new MeshStandardMaterial({
        map: etch,
        transparent: true,
        depthWrite: false,
        metalness: 0.5,
        roughness: 0.55,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    e.position.set(top.x + top.w / 2, -(top.y + top.h / 2), CPU_Z.top + 0.5);
    lid.add(e);
  }
  return [...new Set([look.top, look.flange])];
}

/** The mended crack over the lid of a second-hand one. */
function mendLid(lid: Group, spec: CpuSpec): MeshStandardMaterial {
  const r = grow(plateau(lidLook(spec).form, grow(DIE, 26)), -10),
    m = mendMat({ key: 'cpu', w: r.w, h: r.h, tag: { x: 0.72, y: 0.47, h: 0.13 } });
  lid.add(decal(r, CPU_Z.top + 1, m));
  return m;
}

/** The processor `sold`, its faces from `art`. */
export function cpuModel(art: artset3dTypes.ArtSet, T: Theme, sold: CpuSpec): Cpu3D {
  const spec = asNew(sold);
  const g = new Group(),
    lid = new Group();
  // the substrate: the package's rounded rect (as the art's), its top the package art
  const sub = mat(0x0d_16_36, { roughness: 0.6 }),
    outline = shapeOf(outlinePts(PKG, 70));
  g.add(slab(outline, CPU_Z.base, CPU_Z.sub, sub, 3));
  const packageArt = art.baker(() => cpuArt(T, spec).root);
  art.surface(g, packageArt.bake, PKG, CPU_Z.sub, LV_PART);
  capacitors(g);
  const face = silicon(g, { art, bake: dieArt(art, T, spec).bake }, [CPU_Z.sub, CPU_Z.die]).root;
  const metals = spreader(lid, spec),
    seam = spec === sold ? null : mendLid(lid, spec);
  g.add(lid);
  const centre = new Object3D();
  centre.position.set(DIE.x + DIE.w / 2, -(DIE.y + DIE.h / 2), CPU_Z.top);
  g.add(centre);
  return {
    root: g,
    lid,
    skin: metals,
    seam,
    centre,
    die: { root: face, z: LIVE_Z },
    lod: (zoom) => {
      const a = dieShow(zoom, DIE.w);
      fadeTree(lid, 1 - a);
      face.visible = a > 0.01;
    },
  };
}
