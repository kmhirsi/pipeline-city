// Where the parts are on screen. A part's box in the world takes a search of the scene, so it is kept: each run measures one of them again, and the parts
// that move (a part being fitted, a side panel) follow within a few frames.
import type { Box3 } from 'three';
import type { Rect } from '@/core/ui/place';
import type { PerfItem } from './perfItems';
import { resting } from './perfRest';
import type { PerfScene } from './perfScene';

/** The motherboard's own network jack is no device: its scene id. */
const JACK = 'io';

export const devicesOf = (it: PerfItem): string[] => (it.id === 'lan' ? [JACK] : it.devices);

/** The rect round two rects; either may be missing. */
function union(a: Rect | null, b: Rect | null): Rect | null {
  if (!a || !b) {
    return a ?? b;
  }
  const x = Math.min(a.x, b.x),
    y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

const REFRESH_MS = 80;

export class PartBoxes {
  private readonly boxes = new Map<string, Box3 | null>();
  private turn = 0;
  private at = -Infinity;

  constructor(private readonly scene: Pick<PerfScene, 'boxOf' | 'rectOf'>) {}

  /** Measures one of the kept boxes again, a few times a second: parts seldom move, and a measure walks the part's meshes. */
  refresh(): void {
    if (performance.now() - this.at < REFRESH_MS) {
      return;
    }
    this.at = performance.now();
    const ids = [...this.boxes.keys()],
      id = ids[this.turn % Math.max(1, ids.length)];
    this.turn++;
    if (id !== undefined) {
      this.boxes.set(id, this.scene.boxOf(id));
    }
  }

  rect(id: string): Rect | null {
    let b = this.boxes.get(id);
    if (b === undefined) {
      b = this.scene.boxOf(id);
      this.boxes.set(id, b);
    }
    return b && this.scene.rectOf(b);
  }

  /** The rect round every device of a part; null when none is in the scene, or they are behind the eye. Parts that rest together: the middle one's. */
  of(it: PerfItem): Rect | null {
    const ids = devicesOf(it),
      middle = ids[Math.floor(ids.length / 2)];
    if (it.count > 1 && resting(it) && middle !== undefined) {
      return this.rect(middle);
    }
    let all: Rect | null = null;
    for (const id of ids) {
      all = union(all, this.rect(id));
    }
    return all;
  }

  clear(): void {
    this.boxes.clear();
  }
}
