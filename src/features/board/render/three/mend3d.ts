// What tsugi leaves on a part that it sells second-hand (docs/brands/tsugi.md): the crack that was mended, its seam lit green while the machine runs, and a small tag. The
// part itself is the old maker's. The seam has no light from `DIM_AT` on (`machine/frame.ts`).
import { Group, Mesh, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { BRANDS, drawLockup } from '@/core/render/brands';
import type { RectLike } from '@/core/render/three/geometry';
import { decal, tex } from './casekit3d';
import * as card from './cardspec3d';
import type * as cardtypes from './cardtypes3d';
import { placeCard } from './cardpcb3d';
import { light } from './fans3d';
import type * as fans3dTypes from './fans3d';
import { MM } from './pcbkit3d';
import { decalMat } from './pcbmask3d';

type Ctx = CanvasRenderingContext2D;

/** The seam's colour: verdigris, tsugi's own. */
const SEAM = 0x7f_b8_a4;
const GLOW = 1.5;
/** The seam without light. */
const UNLIT = '#3f5a52';

/** The cracks over a face, in shares of its width and height: one from edge to edge, one that leaves it. */
const CRACKS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.24, -0.02],
    [0.3, 0.2],
    [0.23, 0.42],
    [0.36, 0.66],
    [0.31, 1.02],
  ],
  [
    [0.23, 0.42],
    [0.11, 0.52],
    [-0.02, 0.45],
  ],
  [
    [0.36, 0.66],
    [0.45, 0.74],
    [0.49, 0.88],
  ],
];

function strokeCracks(c: Ctx, at: { w: number; h: number; line: number; color: string }): void {
  const { w, h, line, color } = at;
  c.strokeStyle = color;
  c.lineWidth = line;
  c.lineJoin = 'miter';
  c.beginPath();
  for (const crack of CRACKS) {
    for (const [k, [x, y]] of crack.entries()) {
      if (k === 0) {
        c.moveTo(x * w, y * h);
      } else {
        c.lineTo(x * w, y * h);
      }
    }
  }
  c.stroke();
}

/** The tag: tsugi's plate with its lockup, `r` in the sheet's pixels. */
function drawTag(c: Ctx, r: RectLike): void {
  const { colors } = BRANDS.tsugi;
  c.fillStyle = colors.plate;
  c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = colors.accent;
  c.lineWidth = r.h * 0.05;
  c.strokeRect(r.x, r.y, r.w, r.h);
  drawLockup(c, 'tsugi', { x: r.x + r.w / 2, y: r.y + r.h / 2, h: r.h * 0.56, ink: '#e6ece9', align: 'center' });
}

/** A face that is mended: its size, a key for its sheets, and where the tag is (its middle in shares of the face, its height as a share of the face's). */
export interface Mended {
  key: string;
  w: number;
  h: number;
  tag: { x: number; y: number; h: number };
}

/** The sheet over a mended face: clear but for the seam and the tag. Its light is the seam's alone. */
export function mendMat({ key, w, h, tag }: Mended): threeTypes.MeshStandardMaterial {
  const W = 1024,
    H = Math.round((W * h) / w),
    line = Math.min(W, H) * 0.017,
    th = H * tag.h,
    tw = th * 3.1;
  const sheet = tex(`mend-${key}`, W, H, (c) => {
      c.clearRect(0, 0, W, H);
      strokeCracks(c, { w: W, h: H, line: line * 2.2, color: '#0d1211' });
      strokeCracks(c, { w: W, h: H, line, color: UNLIT });
      drawTag(c, { x: W * tag.x - tw / 2, y: H * tag.y - th / 2, w: tw, h: th });
    }),
    glow = tex(`mend-glow-${key}`, W, H, (c) => {
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      strokeCracks(c, { w: W, h: H, line, color: '#fff' });
    }),
    m = decalMat(sheet, { rough: 0.75, metal: 0, cut: true });
  m.polygonOffsetFactor = -6;
  m.polygonOffsetUnits = -6;
  m.emissive.setHex(SEAM);
  m.emissiveMap = glow;
  m.emissiveIntensity = GLOW;
  return m;
}

/** The seam as a light of the machine: it is on while the part in `slot` has life left. */
export const seamLight = (m: threeTypes.MeshStandardMaterial, slot: string): fans3dTypes.Spin => ({
  ...light(m, SEAM, GLOW),
  seam: slot,
});

/** A second-hand graphics card: mended on its backplate, and on its top edge, which faces the glass. Returns the two seams. */
export function mendCard(c: cardtypes.Card3D, slot: cardtypes.CardSlot): threeTypes.MeshStandardMaterial[] {
  const { f } = placeCard(slot),
    lift = c.dies.length > 0 ? card.LIFT : 0,
    top = card.HINGE_Z + lift + card.BACK_T;
  const back = { x: f.x0 + 60, y: f.y0 + 40, w: f.xe - f.x0 - 100, h: f.end - f.y0 - 70 },
    backM = mendMat({ key: 'card-back', w: back.w, h: back.h, tag: { x: 0.475, y: 0.87, h: 0.12 } });
  c.fades.add(decal(back, top + 1, backM));
  // the top edge: the cooler's own, between its name and the power lead
  const ct = card.coolerT('gpu', slot.visual),
    edge = { w: 36 * MM, h: ct * 0.5 },
    edgeM = mendMat({ key: 'card-edge', ...edge, tag: { x: 0.74, y: 0.5, h: 0.62 } }),
    o = new Mesh(new PlaneGeometry(edge.w, edge.h).rotateX(Math.PI / 2), edgeM);
  o.position.set(f.x0 + 88 * MM, -(f.end + 8), card.HINGE_Z - card.PCB_T - ct / 2);
  const holder = new Group();
  holder.add(o);
  c.fades.add(holder);
  return [backM, edgeM];
}
