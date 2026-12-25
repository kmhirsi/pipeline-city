// Small drawing helpers of the monitor's screens (`painter.ts`): text that keeps to its width, filled boxes, a ground.
import { HEAD, MONO } from '@/core/render/ink';
import type { Box, Ctx } from './types';

/** The screens are laid out 1600 units wide; the height follows the panel's shape. */
export const W = 1600;
/** The margin at each side. */
export const X0 = 72,
  X1 = W - X0;

interface TextLook {
  x: number;
  /** The baseline. */
  y: number;
  size: number;
  ink: string;
  align?: CanvasTextAlign;
  /** The widest it may be: a longer text is set smaller, down to half, then cut. */
  max?: number;
  mono?: boolean;
}

/** The two faces ship with the game (`core/ui/tokens.css`), so the screens look the same on every machine. */
const fontOf = (size: number, { mono = false }: TextLook): string =>
  mono ? `500 ${size}px "Plex Mono", ${MONO}` : `600 ${size}px "Plex Cond", ${HEAD}`;

/** The size at which `text` keeps to `max` (never under half of `size`). */
function fitted(c: Ctx, text: string, t: TextLook): number {
  c.font = fontOf(t.size, t);
  const { width } = c.measureText(text);
  if (t.max === undefined || !(width > t.max)) {
    return t.size;
  }
  return Math.max(t.size / 2, (t.size * t.max) / width);
}

/** Writes `text`; returns the size it was set at. */
export function put(c: Ctx, text: string, t: TextLook): number {
  const size = fitted(c, text, t);
  c.font = fontOf(size, t);
  c.fillStyle = t.ink;
  c.textAlign = t.align ?? 'left';
  c.textBaseline = 'alphabetic';
  c.fillText(text, t.x, t.y, t.max);
  return size;
}

/** A filled box with round corners. */
export function box(c: Ctx, b: Box, { fill, r = 0 }: { fill: string; r?: number }): void {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(b.x, b.y, Math.max(0, b.w), Math.max(0, b.h), Math.min(r, b.w / 2, b.h / 2));
  c.fill();
}

/** The whole screen in one colour (a dark gradient shows its 8-bit steps as bands once the room's exposure lifts it). */
export function ground(c: Ctx, h: number, fill: string): void {
  c.fillStyle = fill;
  c.fillRect(0, 0, W, h);
}

/** A bar filled to `k` (0 to 1). */
export function meter(c: Ctx, b: Box, { k, fill, track }: { k: number; fill: string; track: string }): void {
  box(c, b, { fill: track, r: b.h / 2 });
  if (k > 0) {
    box(c, { ...b, w: Math.max(b.h, b.w * Math.min(1, k)) }, { fill, r: b.h / 2 });
  }
}
