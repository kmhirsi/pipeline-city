// The monitor's screen as a canvas (docs/render/live.md "The monitor's screen"): the model of `screenmodel.ts` drawn by the paint files, at the
// size the graphics settings ask for. The canvas is drawn again, and its texture sent to the GPU again, only when what it says changed: an idle
// machine costs nothing.
import { W } from './kit';
import { paintCard } from './paintcard';
import { paintDesk } from './paintdesk';
import { paintText } from './painttext';
import type { ScreenModel } from './screenmodel';
import type { MonitorKind, ScreenImage } from './types';

/** The height of each monitor's screen in the 1600 wide layout (16:10 and 16:9). */
const SCREEN_H: Record<MonitorKind, number> = { text: 1000, graphics: 900 };

/** Counts the fonts that arrived: a screen drawn before its font is drawn again. */
let fonts = 0,
  listens = false;
export const fontsLoaded = (): number => fonts;
function watchFonts(): void {
  if (listens || typeof document === 'undefined' || !('fonts' in document)) {
    return;
  }
  listens = true;
  document.fonts.addEventListener('loadingdone', () => {
    fonts += 1;
  });
}

/** Draws `m` over the whole of `canvas`. */
function paintModel(canvas: HTMLCanvasElement, m: ScreenModel, kind: MonitorKind): boolean {
  const c = canvas.getContext('2d');
  if (!c) {
    return false;
  }
  const k = canvas.width / W;
  c.setTransform(k, 0, 0, k, 0, 0);
  if (m.kind !== 'os') {
    paintCard(c, m, { h: SCREEN_H[kind], mono: kind === 'text' });
  } else if (kind === 'text') {
    paintText(c, m);
  } else {
    paintDesk(c, m);
  }
  return true;
}

export class ScreenPainter {
  private canvas: HTMLCanvasElement | null = null;
  private sig = '';
  private rev = 0;

  constructor() {
    watchFonts();
  }

  /** The picture of `m`, `px` wide: drawn again only when the model, the monitor, the size or the fonts changed. */
  show(m: ScreenModel, kind: MonitorKind, px: number): ScreenImage | null {
    if (typeof document === 'undefined') {
      return null;
    }
    const h = Math.round((px * SCREEN_H[kind]) / W);
    // (a canvas of another size is another texture)
    if (this.canvas?.width !== px || this.canvas.height !== h) {
      this.canvas = Object.assign(document.createElement('canvas'), { width: px, height: h });
      this.sig = '';
    }
    const sig = `${kind}|${fonts}|${JSON.stringify(m)}`;
    if (sig !== this.sig && paintModel(this.canvas, m, kind)) {
      this.sig = sig;
      this.rev += 1;
    }
    return { kind, canvas: this.canvas, w: px, h, rev: this.rev };
  }
}
