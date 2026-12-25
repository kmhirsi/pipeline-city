// The light bar of a memory stick (ramcover3d.ts): a dark cap that closes the spreader, and on it a narrower frosted bar that glows with the fans.
// One mesh and one material: a small picture says where it glows, dark for the cap, on the bar softer to its edges and its ends.
import { BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import type * as threeTypes from 'three';
import { shareTex, softBox } from '@/core/render/three/geometry';
import { glowMat, light } from './fans3d';
import type * as fans3dTypes from './fans3d';

/** The bar's glow beside a fan's ring (1.6): low enough to keep its colour. */
const BAR_LIGHT = 0.2;

const W = 16,
  H = 64;
let picture: DataTexture | null = null;

/** The glow's picture: its left half is dark, its right half is the bar from side to side. Up it, the bar from end to end. */
function glowPicture(): DataTexture {
  if (picture) {
    return picture;
  }
  const px = new Uint8Array(W * H * 4).fill(255);
  for (let i = 0; i < W * H; i++) {
    const u = i % W,
      v = (Math.floor(i / W) + 0.5) / H,
      across = Math.sin((Math.PI * (u - W / 2 + 0.5)) / (W / 2)),
      glow = u < W / 2 ? 0 : (0.12 + 0.88 * across) * (0.2 + 0.8 * Math.sin(Math.PI * v));
    px.fill(Math.round(255 * glow), 4 * i, 4 * i + 3);
  }
  picture = new DataTexture(px, W, H);
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  shareTex(picture); // (every stick shows it, so a stick that leaves does not free it)
  return picture;
}

/** Puts a box `w` wide and `h` long on the picture: its dark half (`lit` false) or the bar's, less a margin, so the two do not mix. */
function onPicture(m: threeTypes.Mesh, { w, h }: { w: number; h: number }, lit: boolean): threeTypes.Mesh {
  const at = m.geometry.getAttribute('position'),
    uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    uv.set([lit ? 0.78 + (0.36 * at.getX(i)) / w : 0.1, 0.5 + at.getY(i) / h], 2 * i);
  }
  m.geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return m;
}

/** Where a bar stands: the stick's middle `cx`, the spreader's half width, its north end and length in the layout, the plates' top and the bar's. */
export interface BarAt {
  cx: number;
  wide: number;
  y: number;
  h: number;
  z0: number;
  z1: number;
}

/** A bar: its boxes, to be fused into one mesh, their one material (unlit, both read as dark acrylic) and what makes it glow with the fans. */
export interface Bar {
  parts: threeTypes.Mesh[];
  m: threeTypes.Material;
  spin: fans3dTypes.Spin;
}

/** The cap and the bar at `at`. */
export function barParts({ cx, wide, y, h, z0, z1 }: BarAt): Bar {
  const m = glowMat(0xff_ff_ff, 0x17_18_1d),
    seat = z0 + (z1 - z0) * 0.4,
    half = 0.42 * wide;
  m.emissiveMap = glowPicture();
  m.roughness = 0.6;
  const under = { x: cx - wide + 6, y, w: 2 * wide - 12, h },
    over = { x: cx - half, y: y + 40, w: 2 * half, h: h - 80 };
  const cap = softBox(under, z0, seat, m, 6),
    bar = softBox(over, seat - 2, z1, m, 10);
  const parts = [onPicture(cap, under, false), onPicture(bar, over, true)];
  return { parts, m, spin: light(m, undefined, BAR_LIGHT) };
}
