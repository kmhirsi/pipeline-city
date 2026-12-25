// The part of the game's screen that is free for the Performance overlay.
import { signal } from '@preact/signals';
import { viewInset } from '@/app/hover';
import { clearance } from '@/core/ui/kit/clearance';
import type { Rect } from '@/core/ui/place';
import { remNow, roomNow } from '../status/useFollow';

/** A message this wide (share of the screen) leaves no room beside it: the area starts below it. */
const WIDE = 0.7;

/** Goes up when a panel changed its size: the boxes find their places again. */
export const freeRev = signal(0);

interface Seen {
  el: Element | null;
  rect: DOMRect | null;
}
// (the view ladder: on a phone it stands over the bottom bar, with the overlay switches beside it)
const tools: Seen = { el: null, rect: null },
  messages: Seen = { el: null, rect: null };
let rem = 0,
  inset = viewInset.peek(),
  observer: ResizeObserver | null = null;

function read(): void {
  inset = viewInset.peek();
  rem = remNow();
  tools.rect = tools.el?.getBoundingClientRect() ?? null;
  messages.rect = messages.el?.getBoundingClientRect() ?? null;
}

/** Finds the panels, and measures them only when one or the window changed its size, just after the browser laid the page out: a read at any other time would lay it out once more. */
function watch(): void {
  if (tools.el?.isConnected === true && messages.el?.isConnected === true) {
    // (a panel that opened may have moved the ladder; the page was measured for the inset just now)
    if (inset !== viewInset.peek()) {
      read();
    }
    return;
  }
  const found = [document.querySelector('.hud-view'), document.querySelector('.hud-lane')] as const;
  if (observer && found[0] === tools.el && found[1] === messages.el) {
    return;
  }
  [tools.el, messages.el] = found;
  observer?.disconnect();
  observer = new ResizeObserver(() => {
    read();
    freeRev.value++;
  });
  for (const el of [document.documentElement, ...found]) {
    if (el) {
      observer.observe(el);
    }
  }
  read();
}

/** The area that no panel, view ladder or wide message covers. */
export function freeNow(): Rect {
  watch();
  const { free } = roomNow(rem),
    wide = messages.rect && messages.rect.width > innerWidth * WIDE ? messages.rect : null,
    stage = { left: 0, top: free.y, right: innerWidth, bottom: free.y + free.h },
    c = clearance(stage, [tools.rect, wide], rem / 2);
  return { x: free.x, y: free.y + c.top, w: free.w, h: free.h - c.top - c.bottom };
}

/** The messages at the top of the screen, which a pill may not cover. */
export function messagesNow(): Rect[] {
  watch();
  const m = messages.rect;
  return m && m.width > 0 && m.height > 0 ? [{ x: m.x, y: m.y, w: m.width, h: m.height }] : [];
}
