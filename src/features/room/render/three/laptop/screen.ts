// The laptop's picture (`laptop.ts`): a quiet wallpaper while nobody sits at it, the home screen with its four tiles and their figures
// once the camera is there. A
// canvas drawn when the picture changes, never by the frame.
import { drawMark } from '@/core/render/brands';
import { rawSrgb } from '@/core/render/three/artlod';
import { byDetail } from '@/core/render/three/detail';
import { anisotropy } from '@/core/render/three/geometry';
import type { BusinessSnap } from '@/features/business/sim/snapTypes';
import { homeTiles } from '@/features/business/ui/tiles';
import type * as tileTypes from '@/features/business/ui/tiles';
import type * as threeTypes from 'three';
import { TILE_ICONS } from './icons';

/** What the screen shows. */
export type LaptopPage = 'idle' | 'home';
/** The shop the home screen tells of; nothing before level 4. */
export interface Shop {
  business: BusinessSnap | null | undefined;
  /** Read only while the home screen shows. */
  servers: () => tileTypes.Fleet | null;
}

/** The picture's size in its own units: 16:10. */
const PAGE = { w: 1536, h: 960 } as const;
/** The pixels to a unit: few while it is a few hundred pixels wide in the room, more than the window has once the camera is there. */
const sharp = (page: LaptopPage): number => (page === 'home' ? byDetail(1.5, 1) : 0.5);

type Ctx = CanvasRenderingContext2D;

const GROUND = '#090c17',
  INK = '#e2eaff',
  MUTE = '#a6b4da',
  ACCENT = '#3be3ff',
  TILE = '#121829',
  EDGE = '#34406a';
const COND = '"Plex Cond", system-ui, sans-serif',
  SANS = '"Plex Sans", system-ui, sans-serif';

/** The wallpaper's bands, from the violet of the game's mark to its cyan, on their way across like the traces of a board. */
const BANDS = ['#2a1f5c', '#38297a', '#4a3a9c', '#3a4fa6', '#27699f', '#1b7f97'] as const;

/** Six broad traces that run in from the west, turn up at 45 degrees and leave by the top; `k`: how strong they are. */
function wallpaper(c: Ctx, k: number): void {
  c.fillStyle = GROUND;
  c.fillRect(0, 0, PAGE.w, PAGE.h);
  c.save();
  c.globalAlpha = k;
  c.lineWidth = 46;
  c.lineJoin = 'round';
  for (const [i, ink] of BANDS.entries()) {
    const y = 560 + i * 74,
      x = 500 + i * 118;
    c.strokeStyle = ink;
    c.beginPath();
    c.moveTo(-40, y);
    c.lineTo(x, y);
    c.lineTo(x + y + 40, -40);
    c.stroke();
  }
  c.restore();
}

/** A box with its north west and south east corners cut, as the game's plates. */
function plate(c: Ctx, [x, y, w, h]: readonly [number, number, number, number], cut: number): void {
  c.beginPath();
  c.moveTo(x + cut, y);
  c.lineTo(x + w, y);
  c.lineTo(x + w, y + h - cut);
  c.lineTo(x + w - cut, y + h);
  c.lineTo(x, y + h);
  c.lineTo(x, y + cut);
  c.closePath();
}

const TILE_AT = { x: 96, y: 330, w: 315, h: 452, gap: 28, pad: 30 } as const;

function tile(c: Ctx, t: tileTypes.HomeTile, i: number): void {
  const { y, w, h, gap, pad } = TILE_AT,
    x = TILE_AT.x + i * (w + gap),
    left = x + pad;
  plate(c, [x, y, w, h], 34);
  c.fillStyle = TILE;
  c.fill();
  c.strokeStyle = EDGE;
  c.lineWidth = 3;
  c.stroke();
  c.save();
  c.translate(left, y + 44);
  c.strokeStyle = t.open ? ACCENT : MUTE;
  c.fillStyle = c.strokeStyle;
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  TILE_ICONS[t.app](c);
  c.restore();
  c.fillStyle = t.open ? INK : MUTE;
  c.font = `600 62px ${COND}`;
  c.fillText(t.name, left, y + 256, w - 2 * pad);
  c.fillStyle = t.open ? ACCENT : MUTE;
  c.font = `600 58px ${COND}`;
  c.fillText(t.figure, left, y + 348, w - 2 * pad);
  c.fillStyle = MUTE;
  c.font = `500 34px ${SANS}`;
  c.fillText(t.line, left, y + 400, w - 2 * pad);
}

function home(c: Ctx, tiles: readonly tileTypes.HomeTile[]): void {
  wallpaper(c, 0.22);
  drawMark(c, 'pipeline', { x: 96, y: 118, h: 112, ink: INK });
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = INK;
  c.font = `600 88px ${COND}`;
  c.fillText('Your business', 222, 204);
  for (const [i, t] of tiles.entries()) {
    tile(c, t, i);
  }
}

function idle(c: Ctx): void {
  wallpaper(c, 0.3);
}

/** The picture on a canvas of its own, and its texture. Null without a canvas. */
export class LaptopScreen {
  readonly map: threeTypes.Texture | null;
  private readonly c: Ctx | null;
  private page: LaptopPage | null = null;
  /** The words of the tiles on it. */
  private says = '';

  constructor() {
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
    this.c = canvas?.getContext('2d') ?? null;
    this.map = canvas && this.c ? rawSrgb(canvas) : null;
    if (this.map) {
      this.map.anisotropy = anisotropy();
    }
    this.show('idle');
  }

  /** Shows `page` (the home screen with the shop's figures): the canvas is drawn, and sent to the GPU, only when that changes it. True: it changed. */
  show(page: LaptopPage, shop?: Shop): boolean {
    const tiles = page === 'home' ? homeTiles(shop?.business, shop?.servers() ?? null) : [];
    const says = tiles.map((t) => `${t.figure} ${t.line}`).join('|');
    if ((page === this.page && says === this.says) || !this.c || !this.map) {
      return false;
    }
    if (page !== this.page) {
      this.page = page;
      this.resize(this.c, sharp(page));
    }
    this.says = says;
    if (page === 'home') {
      home(this.c, tiles);
    } else {
      idle(this.c);
    }
    this.map.needsUpdate = true;
    return true;
  }

  /** `k` pixels to a unit. A texture on the GPU keeps its size: another size needs another one. */
  private resize(c: Ctx, k: number): void {
    c.canvas.width = PAGE.w * k;
    c.canvas.height = PAGE.h * k;
    c.scale(k, k);
    this.map?.dispose();
  }
}
