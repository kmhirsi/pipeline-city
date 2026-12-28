// Keeps a box of the Status overlay at a thing of the world. It writes the box's transform and nothing else, only when the camera or the free area
// moved, so a still view costs nothing and no component draws again.
import { effect } from '@preact/signals';
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { cornerCard, viewInset } from '@/app/hover';
import { cameraRev, highlight } from '@/app/interaction';
import { snapshot } from '@/app/store';
import * as place from '@/core/ui/place';
import { anchorOf } from '../../render/board';
import * as places from './statusPlace';

/** Where the box goes; null: nowhere, it hides. Keep the function the same between renders: a new one starts over. */
export type Place = (size: places.Size, room: places.Room) => places.Point | null;

/** What a box goes under when it would touch it: the messages at the top, then the guide's card. */
const OVER = '.hud-lane, .card.tut';

const GAP_REM = 0.8;
const MARGIN_REM = 0.5;

/** The world rect of an object on screen now, or null. */
export function shownRect(id: string): place.Rect | null {
  const a = anchorOf(id);
  return a?.visible === true ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
}

/** Where the boxes of the Status overlay are now: the Performance overlay keeps its own clear of them. */
export const placedBoxes = new Map<HTMLElement, place.Rect>();

/** Where the overlay's box with this class is now, or null. */
export const placedBox = (cls: string): place.Rect | null =>
  [...placedBoxes].find(([el]) => el.classList.contains(cls))?.[1] ?? null;

/** The guide's card in the corner of the screen, or null. */
export const guideBox = (): place.Rect | null => cornerCard.peek();

/** The area no panel covers, with a margin at the edges. */
export function roomNow(rem: number): places.Room {
  const inset = viewInset.peek(),
    m = rem * MARGIN_REM;
  return {
    free: {
      x: inset.left + m,
      y: inset.top,
      w: window.innerWidth - inset.left - inset.right - 2 * m,
      h: window.innerHeight - inset.top - inset.bottom - m,
    },
    gap: rem * GAP_REM,
  };
}

/** The box would cover what the tutorial points at. */
const coversTarget = (box: place.Rect): boolean =>
  highlight.peek().some((id) => {
    const target = shownRect(id);
    return target !== null && place.overlaps(box, target);
  });

// oxlint-disable-next-line unicorn/prefer-number-coercion -- the size ends in "px", which `Number` reads as NaN
export const remNow = (): number => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

export const rectOf = (el: Element): place.Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/** Moves the element to its transform `at`, and hides it for an empty one. */
function write(el: HTMLElement, at: string, box: place.Rect | null): void {
  if (box && at !== '') {
    placedBoxes.set(el, box);
    el.style.transform = at;
  } else {
    placedBoxes.delete(el);
  }
  el.classList.toggle('placed', at !== '');
}

/** Runs `update` when the view, the free area or the tutorial's target changed. Returns the stop. */
const onMove = (update: () => void): (() => void) =>
  effect(() => {
    // Read the signals so that the effect runs again when one of them changes.
    const watched = [cameraRev.value, viewInset.value, cornerCard.value, highlight.value];
    if (watched.length > 0) {
      update();
    }
  });

/** Runs it with the game's beat: the guide's card comes and goes, and the world renames the heap a frame after the key that names it changed. */
const onBeat = (measure: () => void): (() => void) =>
  effect(() => {
    if (snapshot.value !== null) {
      measure();
    }
  });

/** The place under all that the box would touch; the same place when it would leave the free area. */
function under(to: places.Point, size: places.Size, { over, free, gap }: places.Room & { over: place.Rect[] }) {
  let at = to;
  for (const m of over) {
    at = places.belowMessages(at, size, { ...m, gap: gap / 2 });
  }
  return at.y + size.h <= free.y + free.h ? at : to;
}

/** Starts to follow; returns the stop. */
function follow(el: HTMLElement, where: Place): () => void {
  let size: places.Size = { w: el.offsetWidth, h: el.offsetHeight },
    rem = remNow(),
    last = '',
    over: place.Rect[] = [];
  const lane = document.querySelector('.hud-lane');
  const update = (): void => {
    const room = roomNow(rem),
      to = where(size, room),
      p = to && under(to, size, { ...room, over }),
      at =
        p !== null && !coversTarget({ ...p, ...size }) ? `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)` : '';
    if (at === last) {
      return;
    }
    last = at;
    write(el, at, p && { ...p, ...size });
  };
  // (the size is read when it changes only: reading it on every frame would lay the page out on every frame)
  const measure = (): void => {
    size = { w: el.offsetWidth, h: el.offsetHeight };
    const box = placedBoxes.get(el);
    if (box) {
      placedBoxes.set(el, { ...box, ...size });
    }
    rem = remNow();
    over = [...document.querySelectorAll(OVER)].map((x) => rectOf(x));
    update();
  };
  const ro = new ResizeObserver(measure);
  ro.observe(el);
  if (lane) {
    ro.observe(lane);
  }
  window.addEventListener('resize', measure);
  const stop = onMove(update),
    beat = onBeat(measure);
  return () => {
    ro.disconnect();
    placedBoxes.delete(el);
    stop();
    beat();
    window.removeEventListener('resize', measure);
  };
}

/** Follows for as long as the box is on the page. The box needs the class `st-at` (`status.css`): it stays hidden until it has a place. */
export function useFollow(box: RefObject<HTMLElement | null>, where: Place): void {
  useEffect(() => (box.current ? follow(box.current, where) : undefined), [box, where]);
}
