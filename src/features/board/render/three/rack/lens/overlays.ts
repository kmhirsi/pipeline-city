// The overlays of every rack in the room (docs/render/rack.md "The overlays"): which words show by how near the eye is, and their pills over the view. One for all the
// racks (`world/racklife.ts`): it goes with the last of them.
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { AirTags3D } from '../../air/airtags';
import type * as airtagTypes from '../../air/tagTypes';
import { BIG, SMALL, cornersOf, shareSeen } from '../../power/share';
import type * as nearTypes from '../near';
import type { Rack } from '../rack';
import type { Server } from '../server';
import { RackLens } from './racklens';
import type * as racklensTypes from './racklens';
import type { LensMode, RackNow } from './words';

/** A rack that the camera sees, and what the game says of it. */
export interface LitRack {
  rack: Rack;
  now: RackNow | null;
}
export interface Lit {
  mode: LensMode | null;
  racks: readonly LitRack[];
  /** The server in view: the words of its parts show while it is open; the Status overlay has a tag of its own for it. */
  mine: Server | null;
  /** The game's seconds since the last picture. */
  dt: number;
  /** The canvas: the pills lie over it. */
  dom: HTMLElement;
}

const BOX = new Box3(),
  P = new Vector3();
/** How far past the view's edge the point of a word may lie (the view's half is 1). */
const EDGE = 1.02;
/** Of the parts of an open server the network says nothing; of the status and the heat the page's own boxes speak. */
const QUIET: ReadonlySet<LensMode> = new Set(['status', 'net', 'air']);
/** How open a server is when the words of its parts show. */
const OPEN = 0.6;

const inView = (cam: threeTypes.PerspectiveCamera, [x, y, z]: airtagTypes.AirTag['at']): boolean => {
  P.set(x, y, z).project(cam);
  return P.z < 1 && Math.abs(P.x) < EDGE && Math.abs(P.y) < EDGE;
};

export class RackOverlays {
  private readonly lenses = new Map<Rack, RackLens>();
  private readonly tags = new AirTags3D();
  /** The racks that are near: each device has its word. */
  private readonly near = new Set<Rack>();
  private words = '';
  /** Was the eye at the rack of the server in view in the last picture? The PC's lens says no words then. */
  aside = false;

  /** Per frame, after the racks' own. */
  frame(view: nearTypes.View, { mode, racks, mine, dt, dom }: Lit): void {
    for (const [rack, lens] of this.lenses) {
      if (!racks.some((r) => r.rack === rack)) {
        lens.dispose();
        this.lenses.delete(rack);
      }
    }
    const tags: airtagTypes.AirTag[] = [];
    for (const { rack, now } of mode ? racks : []) {
      const lens = this.lenses.get(rack) ?? new RackLens(rack);
      if (!this.lenses.has(rack)) {
        this.lenses.set(rack, lens);
        rack.root.add(lens.root);
      }
      lens.show(mode, now);
      lens.frame(view, dt);
      tags.push(...lens.words(view.cam, this.levelOf(rack, view.cam, { mine, mode })));
    }
    if (!mode) {
      for (const lens of this.lenses.values()) {
        lens.show(null, null);
      }
    }
    this.aside = mine !== null && racks.some(({ rack }) => this.near.has(rack) && rack.servers.includes(mine));
    this.pin(
      view.cam,
      tags.filter((t) => inView(view.cam, t.at)),
      dom,
    );
  }

  /** What the words of this rack are about, by how near the eye is. */
  private levelOf(
    rack: Rack,
    cam: threeTypes.PerspectiveCamera,
    { mine, mode }: Pick<Lit, 'mine' | 'mode'>,
  ): racklensTypes.Level {
    const share = shareSeen(cam, cornersOf(rack.bounds(BOX)));
    if (share <= (this.near.has(rack) ? SMALL : BIG)) {
      this.near.delete(rack);
      return { see: 'rack' };
    }
    this.near.add(rack);
    const k = mine ? rack.servers.indexOf(mine) : -1;
    if (mine && k !== -1 && mine.at.lid > OPEN && mode && !QUIET.has(mode)) {
      return { see: 'parts', k };
    }
    return { see: 'devices', hide: mode === 'status' ? k : -1 };
  }

  /** The words at their points. */
  private pin(cam: threeTypes.PerspectiveCamera, tags: readonly airtagTypes.AirTag[], dom: HTMLElement): void {
    const key = JSON.stringify(tags);
    if (tags.length > 0 && key !== this.words) {
      this.words = key;
      this.tags.set(tags);
    }
    this.tags.over(cam, dom, tags.length > 0);
  }

  dispose(): void {
    for (const lens of this.lenses.values()) {
      lens.dispose();
    }
    this.lenses.clear();
    this.tags.dispose();
  }
}
