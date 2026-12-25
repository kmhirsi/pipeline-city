// A pill must not stop the player's hand: a drag that starts on it, and the wheel over it, go to the 3D world under it.

/** How far (client px) the pointer moves before a press is a drag. */
const DRAG_PX = 5;

/** The world's canvas under a point. */
const canvasAt = (x: number, y: number): Element | undefined =>
  document.elementsFromPoint(x, y).find((e) => e instanceof HTMLCanvasElement);

/** The canvas takes the pointer as if the press had been on it. */
function handOver(press: PointerEvent): void {
  canvasAt(press.clientX, press.clientY)?.dispatchEvent(new PointerEvent('pointerdown', press));
}

function onDown(press: PointerEvent): void {
  const end = new AbortController();
  const stop = (): void => {
    end.abort();
  };
  const move = (e: PointerEvent): void => {
    if (e.pointerId === press.pointerId && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > DRAG_PX) {
      stop();
      handOver(press);
    }
  };
  const { signal } = end;
  globalThis.addEventListener('pointermove', move, { signal });
  globalThis.addEventListener('pointerup', stop, { signal });
  globalThis.addEventListener('pointercancel', stop, { signal });
}

function onWheel(e: WheelEvent): void {
  e.preventDefault();
  canvasAt(e.clientX, e.clientY)?.dispatchEvent(new WheelEvent('wheel', e));
}

/** Starts on a pill; returns the stop. */
export function letThrough(el: HTMLElement): () => void {
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('wheel', onWheel);
  };
}
