// The blank screen's faint light (`screen.ts`): a soft falloff painted once, with a grain so the 8-bit picture shows no rings.
import { Texture } from 'pixi.js';

/** The light's colour, its strength in the middle, and the picture's size (px; it is stretched over the screen). */
const RGB = [0x1a, 0x2a, 0x4a] as const,
  ALPHA = 0.3,
  SIZE = [640, 360] as const;

/** A number in 0..1 that looks random, fixed for the pixel `i` and the channel `c`. */
function grain(i: number, c: number): number {
  const v = Math.sin(i * 12.9898 + c * 78.233) * 43_758.5453;
  return v - Math.floor(v);
}

/** The light's alpha (0..255) at the pixel `i`: full in the middle of the ellipse that fills the picture, none at its edge. */
function level(i: number): number {
  const [w, h] = SIZE,
    rho = Math.hypot((((i % w) + 0.5) / w) * 2 - 1, ((Math.floor(i / w) + 0.5) / h) * 2 - 1),
    t = Math.min(1, Math.max(0, (rho - 0.15) / 0.85));
  return 255 * ALPHA * (1 - t * t * (3 - 2 * t));
}

/** The light's picture. The grain rounds each pixel's alpha and its colours up or down, so a slow slope has no steps. */
function paint(): HTMLCanvasElement {
  const [w, h] = SIZE,
    cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  if (!c) {
    return cv;
  }
  const img = c.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const a = level(i),
      alpha = Math.floor(a + grain(i, 3));
    // (the picture is kept with its colours times its alpha: round those, then divide the alpha out again)
    for (const [k, v] of RGB.entries()) {
      const lit = Math.floor((v * a) / 255 + grain(i, k));
      img.data[i * 4 + k] = Math.min(255, Math.round((lit * 255) / Math.max(1, alpha)));
    }
    img.data[i * 4 + 3] = alpha;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

let made: Texture | null = null;

/** The light's texture: one for every screen, painted at the first call and kept. */
export function glowTexture(): Texture {
  made ??= Texture.from(paint());
  return made;
}
