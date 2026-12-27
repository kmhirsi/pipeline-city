// A lit display of the rack's gear: a small canvas that is painted again only when what it says changes (the battery supply's front, a power strip's amperes).
import { Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture } from 'three';
import { FONT, mm } from './parts';

/** Where a display stands: its middle (mm), its size (mm), whether it looks to the rear, the pixels a mm. */
interface PanelSpot {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  back?: boolean;
  px?: number;
}
type Ink = CanvasRenderingContext2D;

const GROUND = '#04121a';

export class LitPanel {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** None in a test: Node has no canvas. */
  private readonly canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  private readonly map: Texture;
  private said = '-';

  constructor(private readonly spot: PanelSpot) {
    const { x, y, z, w, h, back = false, px = 10 } = spot;
    this.map = new Texture(this.canvas);
    if (this.canvas) {
      this.canvas.width = w * px;
      this.canvas.height = h * px;
      this.map.needsUpdate = true;
    }
    this.map.colorSpace = SRGBColorSpace;
    this.map.anisotropy = 4;
    this.mesh = new Mesh(new PlaneGeometry(mm(w), mm(h)), new MeshBasicMaterial({ map: this.map }));
    this.mesh.name = 'lit panel';
    this.mesh.position.set(mm(x), mm(y), mm(z));
    this.mesh.rotation.y = back ? Math.PI : 0;
  }

  /** Paints it when `key` is new: `paint` draws in mm, its origin at the upper left. An empty key: the display is off. */
  say(key: string, paint: (c: Ink) => void): void {
    if (key === this.said) {
      return;
    }
    this.said = key;
    const c = this.canvas?.getContext('2d'),
      { w, h, px = 10 } = this.spot;
    if (!c) {
      return;
    }
    c.setTransform(px, 0, 0, px, 0, 0);
    c.fillStyle = key === '' ? '#030507' : GROUND;
    c.fillRect(0, 0, w, h);
    if (key !== '') {
      c.textBaseline = 'middle';
      paint(c);
    }
    this.map.needsUpdate = true;
  }

  dispose(): void {
    this.map.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** A word on a display: `size` mm tall. */
export function word(
  c: Ink,
  text: string,
  { x, y, size, color, align = 'left' }: { x: number; y: number; size: number; color: string; align?: CanvasTextAlign },
): void {
  c.fillStyle = color;
  c.textAlign = align;
  c.font = `700 ${size}px ${FONT}`;
  c.fillText(text, x, y);
}
/** A bar on a display, `share` of it full, in ten steps. */
export function bar(
  c: Ink,
  share: number,
  { x, y, w, h, color }: { x: number; y: number; w: number; h: number; color: string },
): void {
  const n = 10,
    step = w / n;
  for (let k = 0; k < n; k++) {
    c.fillStyle = k < Math.round(share * n) ? color : '#12303d';
    c.fillRect(x + k * step, y, step - 0.6, h);
  }
}
