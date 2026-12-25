// The screen of a machine, from its snapshots (`BoardLive3D.screen`): the painter (`painter.ts`) with the memory its model needs. It works out a
// new model at most three times a second while the state stays the same, and at once when the state changes.
import type { Snapshot } from '@/worker/protocol';
import { fontsLoaded, ScreenPainter } from './painter';
import { isGraphics, newMemo, screenModel } from './screenmodel';
import type { ScreenImage } from './types';

/** The least gap between two drawings of the same state (ms). */
const STEP_MS = 300;

/** What must show at once when it changes: the state, not the numbers in it. */
const stateOf = (s: Snapshot): string =>
  [s.phase, s.powered, s.monitorLive, s.monitorPowered, s.postFailed, s.plugged?.id, s.keyActivity, s.display].join(
    '|',
  );

export class ScreenFeed {
  private readonly painter = new ScreenPainter();
  private memo = newMemo();
  private at = -Infinity;
  private state = '';
  private seen: { s: Snapshot; px: number; fonts: number } | null = null;
  private image: ScreenImage | null = null;

  /** The screen for `s`, `px` wide, at the time `now` (ms); null without a monitor. */
  frame(s: Snapshot, px: number, now: number): ScreenImage | null {
    const { seen } = this,
      fonts = fontsLoaded();
    if (seen?.s === s && seen.px === px && seen.fonts === fonts) {
      return this.image;
    }
    const state = stateOf(s);
    if (state === this.state && seen?.px === px && now - this.at < STEP_MS) {
      return this.image; // (due at a later frame: `seen` still names the older snapshot)
    }
    const m = screenModel(s, this.memo);
    this.image = m && this.painter.show(m, isGraphics(s) ? 'graphics' : 'text', px);
    this.seen = { s, px, fonts };
    this.state = state;
    this.at = now;
    return this.image;
  }

  /** Forgets the machine (it is gone, or another one took its place). */
  clear(): void {
    this.memo = newMemo();
    this.seen = null;
    this.state = '';
    this.image = null;
  }
}
