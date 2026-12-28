// What the player holds on the Servers page, and the drag: gear moves with two clicks (the gear, then a free unit) or in one pull.

import { signal } from '@preact/signals';
import { rackAdd, rackMove } from '@/app/commands';
import { isRackId } from '@/worker/game/site/racks';
import type * as model from './serversModel';

export const held = signal<model.Held | null>(null);
/** The place under the pointer or the focus while the player holds something. */
export const aim = signal<model.Place | null>(null);
/** The gear follows the pointer. */
export const dragging = signal(false);

export const letGo = (): void => {
  held.value = null;
  aim.value = null;
  dragging.value = false;
};

const same = (a: model.Held | null, b: model.Held): boolean =>
  a !== null && ('id' in a ? 'id' in b && a.id === b.id : 'buy' in b && a.buy === b.buy);

/** Takes something up, or puts it back with a second click. */
export function take(what: model.Held): void {
  const again = same(held.peek(), what);
  letGo();
  held.value = again ? null : what;
}

/** Puts what the player holds in this place. */
export function put({ rack, unit }: model.Place): void {
  const what = held.peek();
  if (what === null) {
    return;
  }
  if ('id' in what) {
    rackMove(what.id, rack, unit);
  } else {
    rackAdd(what.buy, rack, unit);
    held.value = null;
  }
  aim.value = null;
}

/** The unit of a rack under a point of the screen, or null. */
function unitAt(x: number, y: number): model.Place | null {
  const hit = document.elementsFromPoint(x, y).find((e) => e instanceof SVGElement && e.dataset['unit'] !== undefined);
  if (!(hit instanceof SVGElement)) {
    return null;
  }
  const { rack, unit } = hit.dataset;
  return isRackId(rack) ? { rack, unit: Number(unit) } : null;
}

/** Near the edge of a tall rack the picture scrolls along with the pull. */
function follow(y: number): void {
  const room = document.querySelector('.rk-room'),
    box = room?.getBoundingClientRect();
  if (!room || !box) {
    return;
  }
  const edge = box.height / 8;
  if (y < box.top + edge) {
    room.scrollBy(0, -edge / 3);
  } else if (y > box.bottom - edge && y < box.bottom) {
    room.scrollBy(0, edge / 3);
  }
}

/** A pull this long is a drag and not a click, in pixels. */
const PULL = 5;

/** Starts to watch a press on gear or on a card of the shelf. `place`: the place that a unit under the pointer means now, if it takes the gear. */
export function press(down: PointerEvent, what: model.Held, place: (at: model.Place) => model.Place | null): void {
  if (down.button !== 0) {
    return;
  }
  const move = (e: PointerEvent): void => {
    if (!dragging.peek() && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > PULL) {
      held.value = what;
      dragging.value = true;
    }
    if (dragging.peek()) {
      follow(e.clientY);
      const at = unitAt(e.clientX, e.clientY);
      aim.value = at && place(at);
    }
  };
  const end = (e: PointerEvent): void => {
    globalThis.removeEventListener('pointermove', move);
    globalThis.removeEventListener('pointerup', end);
    globalThis.removeEventListener('pointercancel', end);
    if (!dragging.peek()) {
      return;
    }
    const to = aim.peek();
    dragging.value = false;
    // (the click that ends a drag is not a second click on the gear)
    globalThis.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => {
      globalThis.removeEventListener('click', swallow, { capture: true });
    }, 0);
    if (to && e.type === 'pointerup') {
      put(to);
    }
  };
  globalThis.addEventListener('pointermove', move);
  globalThis.addEventListener('pointerup', end);
  globalThis.addEventListener('pointercancel', end);
}

function swallow(e: Event): void {
  e.stopPropagation();
  e.preventDefault();
}
