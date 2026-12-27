// One box of the overlay on the page: its element, its size and the place it has.
import type { Line } from './leader';
import type { Spot } from './perfPlace';

export interface Held {
  el: HTMLElement;
  w: number;
  h: number;
  spot: Spot | null;
}

const SLIDE_MS = 200;

/** The box moves to another side of its part: it slides there. */
function slide(el: HTMLElement, from: Spot, to: Spot): void {
  if (!globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.animate([{ translate: `${from.x - to.x}px ${from.y - to.y}px` }, { translate: '0 0' }], {
      duration: SLIDE_MS,
      easing: 'ease-out',
    });
  }
}

/** Lays the line of a tag from the tag to its part; null hides it. */
function putLine({ el }: Held, line: Line | null): void {
  if (line) {
    el.style.transform = `translate(${Math.round(line.x)}px, ${Math.round(line.y)}px) rotate(${line.turn.toFixed(3)}rad) scaleX(${Math.round(line.length)})`;
  }
  el.classList.toggle('placed', line !== null);
}

/** Writes a box's place, and nothing when it is the same; null hides it. */
function put(held: Held, place: Spot | null): void {
  const { el, spot } = held,
    to = place && { slot: place.slot, x: Math.round(place.x), y: Math.round(place.y) };
  if (to?.x === spot?.x && to?.y === spot?.y) {
    return;
  }
  if (to) {
    el.style.transform = `translate(${to.x}px, ${to.y}px)`;
    if (spot && spot.slot !== to.slot) {
      slide(el, spot, to);
    }
  }
  el.classList.toggle('placed', to !== null);
  held.spot = to;
}

const GAP_REM = 0.53;

/** The boxes of an overlay that are on the page, by their names. `moved`: one of them changed its size. */
export class HeldBoxes {
  /** The room between two boxes, px. */
  gap = 8;
  private readonly held = new Map<string, Held>();

  constructor(private readonly moved: () => void) {}

  get(key: string): Held | undefined {
    return this.held.get(key);
  }

  /** The component gives its element; returns what lets go of it. */
  hold(key: string, el: HTMLElement): () => void {
    const held: Held = { el, w: el.offsetWidth, h: el.offsetHeight, spot: null };
    this.held.set(key, held);
    this.gap = GAP_REM * Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''));
    // (the size is read when it changes only: reading it on every frame would lay the page out on every frame)
    const ro = new ResizeObserver(() => {
      held.w = el.offsetWidth;
      held.h = el.offsetHeight;
      this.moved();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (this.held.get(key) === held) {
        this.held.delete(key);
      }
    };
  }

  /** Shows the box again if it has a place. */
  mark(key: string): void {
    const held = this.held.get(key);
    if (held?.spot) {
      held.el.classList.add('placed');
    }
  }

  put(key: string, where: (h: Held) => Spot | null): void {
    const held = this.held.get(key);
    if (held) {
      put(held, where(held));
    }
  }

  line(key: string, line: Line | null): void {
    const held = this.held.get(key);
    if (held) {
      putLine(held, line);
    }
  }
}
