// A press that may lift a part or a plug, in the game's machine view (`world/press.ts`) and on Build my PC's stage (`buildstage/gestures.ts`).

/** A part this big on the screen (its larger side, or its share of the screen) is looked at, not carried: a mouse drag on it pans (a hold lifts it). */
const BIG_SIDE = 0.7,
  BIG_AREA = 0.3;

/** Does a part's box on a screen of `W` by `H` fill so much of it that a drag pans over it? */
export const fillsScreen = (
  box: { w: number; h: number } | null | undefined,
  { W, H }: { W: number; H: number },
): boolean =>
  box !== null &&
  box !== undefined &&
  (Math.max(box.w, box.h) > BIG_SIDE * Math.min(W, H) || box.w * box.h > BIG_AREA * W * H);

/** The pointer is the drag's now (its listeners are on the window): the canvas lets it go. */
export function giveUp(el: HTMLCanvasElement, e: PointerEvent): void {
  try {
    el.releasePointerCapture(e.pointerId);
  } catch {
    /* already released */
  }
}
