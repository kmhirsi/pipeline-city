// The art on the wall over the bed (`print`) and its picture light (`pictureLight`).
import { Color, Group, Mesh, PlaneGeometry, RectAreaLight } from 'three';
import { paint, rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { kelvin } from '../palette';
import { rnd } from './seed';
import type { MeshStandardMaterial, Texture } from './types';

/** Paper on a board: it wins over the board from any distance (an eye at a chip keeps little depth precision for the far wall). */
export const PRINTED = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 } as const;

/**
 * A framed print: a thin black frame, an ink-wash scene on warm paper (misty ridges, a small vermilion sun, a red seal). `wide`: the one over the bed;
 * `tall`: the back wall's, other hills under a high sun.
 */
export function print(
  r: { x: number; y: number; w: number; h: number },
  z: number,
  shape: 'wide' | 'tall' = 'wide',
): Group {
  const g = new Group();
  g.add(softBox(r, z, z + 380, mat(0x13_15_18, { roughness: 0.45 }), 30));
  const art = shape === 'wide' ? inkWash({ w: 512, h: 360, turn: 0 }) : inkWash({ w: 400, h: 530, turn: 2.6 });
  const face = new Mesh(
    new PlaneGeometry(r.w - 500, r.h - 500),
    mat(0xff_ff_ff, { map: art, ...PRINTED, roughness: 0.85 }),
  );
  face.position.set(r.x + r.w / 2, -(r.y + r.h / 2), z + 392);
  g.add(face);
  return g;
}

/** The print's ink-wash scene on warm paper: misty ridges, a small vermilion sun, a red seal. `turn` moves the peaks: another place. */
function inkWash({ turn, ...size }: { w: number; h: number; turn: number }): Texture | null {
  return paint(size, (c, w, h) => {
    c.fillStyle = '#bdb5a3';
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 500; k++) {
      c.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.05})`;
      c.fillRect(rnd() * w, rnd() * h, 1, 3 + rnd() * 8);
    }
    c.fillStyle = '#b8432c';
    c.beginPath();
    c.arc(w * (turn > 0 ? 0.36 : 0.7), h * 0.27, Math.min(w, h) * 0.065, 0, Math.PI * 2);
    c.fill();
    // the ridges, far to near: each darker, its peaks sharp, its foot fading into mist
    for (const [tone, base, amp, f, ph] of [
      ['118,114,106', 0.5, 0.2, 1.7, 0.4],
      ['82,80,76', 0.66, 0.17, 2.3, 2.1],
      ['40,39,38', 0.82, 0.13, 1.3, 4.2],
    ] as const) {
      const fog = c.createLinearGradient(0, h * (base - amp), 0, h * (base + 0.2));
      fog.addColorStop(0, `rgba(${tone},0.95)`);
      fog.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = fog;
      c.beginPath();
      c.moveTo(0, h);
      for (let i = 0; i <= 96; i++) {
        const u = i / 96,
          peak =
            0.6 * Math.abs(Math.sin(u * Math.PI * f + ph + turn)) +
            0.3 * Math.abs(Math.sin(u * Math.PI * f * 2.7 + ph * 1.7 + turn)) +
            0.1 * Math.sin(u * 47 + ph);
        c.lineTo(u * w, h * (base - amp * peak));
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#a8352a';
    c.fillRect(w * 0.08, h * 0.8, 12, 16);
  });
}

/**
 * A picture light over a framed print (`r` the frame, `z` the wall): a slim black bar on a short arm from a wall plate over the frame, a warm
 * slot under it; its area light (3000 K) shines down and back onto the print.
 */
export function pictureLight(
  r: { x: number; y: number; w: number; h: number },
  z: number,
): { root: Group; glow: MeshStandardMaterial; light: RectAreaLight } {
  const g = new Group(),
    black = mat(0x1d_1e_22, { metalness: 0.4, roughness: 0.4 }),
    cx = r.x + r.w / 2,
    len = r.w * 0.6,
    by = r.y - 900,
    bz = z + 2600;
  // the wall plate, the arm out from it and down to the bar, the bar (`by` its underside)
  g.add(softBox({ x: cx - 900, y: by - 1300, w: 1800, h: 900 }, z, z + 120, black, 30));
  g.add(
    rectBox({ x: cx - 90, y: by - 940, w: 180, h: 180 }, z + 120, bz, black),
    rectBox({ x: cx - 90, y: by - 940, w: 180, h: 500 }, bz - 90, bz + 90, black),
  );
  g.add(softBox({ x: cx - len / 2, y: by - 450, w: len, h: 450 }, bz - 260, bz + 260, black, 60));
  const glow = mat(0x13_15_18, { roughness: 0.6, emissive: new Color(kelvin(3000)), emissiveIntensity: 0 });
  g.add(rectBox({ x: cx - len / 2 + 200, y: by, w: len - 400, h: 70 }, bz - 150, bz + 150, glow));
  // (tilted back toward the wall, onto the print's middle)
  const light = new RectAreaLight(kelvin(3000), 0, len - 400, 300);
  light.position.set(cx, -by - 80, bz);
  light.rotation.x = -Math.PI / 2 + 0.45;
  g.add(light);
  return { root: g, glow, light };
}
