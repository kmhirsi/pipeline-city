// What the monitor shows with no live picture of its own (`propMonitor.ts`): standby, or the machine's text.
import { firmwareModel } from '../desk/screen/firmware';
import { ScreenPainter } from '../desk/screen/painter';
import type { ScreenImage } from '../desk/screen/types';

export interface Screen {
  live: boolean;
  text: string;
}

/** The picture's width where no graphics setting says it (the first frames). */
const PLAIN_PX = 1280;

/** Draws the plain picture, once for each state. */
export class PlainScreen {
  private readonly painter = new ScreenPainter();
  image(s: Screen): ScreenImage | null {
    return this.painter.show(s.live ? firmwareModel(s.text, null) : { kind: 'standby', waiting: false }, PLAIN_PX);
  }
}
