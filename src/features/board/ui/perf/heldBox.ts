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
export function putLine({ el }: Held, line: Line | null): void {
  if (line) {
    el.style.transform = `translate(${Math.round(line.x)}px, ${Math.round(line.y)}px) rotate(${line.turn.toFixed(3)}rad) scaleX(${Math.round(line.length)})`;
  }
  el.classList.toggle('placed', line !== null);
}

/** Writes a box's place, and nothing when it is the same; null hides it. */
export function put(held: Held, place: Spot | null): void {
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
