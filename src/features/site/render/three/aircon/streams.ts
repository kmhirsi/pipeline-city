// The air of the room that the overlay shows round the air conditioner: the cold set and the warm one (`roomair.ts`), each as ribbons of the PC's air.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { Ribbons } from '@/features/board/render/three/air/ribbons';
import type * as cycleTypes from './cycle';
import { blows } from './look';
import type * as lookTypes from './look';
import { SPOT } from './model';
import { RoomAir } from './roomair';
import { wayOf } from './roomways';
import type * as roomwaysTypes from './roomways';

/** The hot end of the air's scale (°C), as in the servers; and how strong each set is drawn: the ribbons draw cold air faint, and here it is the point. */
const HOT_C = 50,
  STRONG = { cold: 2.8, warm: 1.5 } as const,
  FADE_S = 0.5;
/** The machines' air comes to the unit this much warmer than the room, at its full work (°C). */
const WARMER = 9;

interface Stream {
  kind: roomwaysTypes.Kind;
  air: RoomAir;
  ribbons: Ribbons;
}

export class RoomStreams {
  readonly mesh = new Group();
  private streams: Stream[] = [];
  /** The full rack that the air goes round; not known before the first picture. */
  private rackX: number | null | undefined = undefined;
  private look: lookTypes.Look | null = null;
  private coldC = 12;
  private light = 0;

  set(look: lookTypes.Look, { coldC }: cycleTypes.Cycle): void {
    this.look = look;
    // (not all of the air touches the fins)
    this.coldC = look.load > 0 ? coldC + 4 : look.roomC;
  }

  /** `on`: the overlay shows. Returns whether the air is on its way. */
  step(dt: number, on: boolean): boolean {
    const { look } = this,
      goal = on && look && blows(look) ? 1 : 0;
    this.light += Math.sign(goal - this.light) * Math.min(Math.abs(goal - this.light), dt / FADE_S);
    this.mesh.visible = this.light > 0;
    if (!look || this.light === 0) {
      return false;
    }
    const level = 0.25 + 0.75 * look.load,
      { roomC } = look,
      ways = {
        cold: { from: this.coldC, to: roomC },
        warm: { from: roomC + WARMER * look.load + 2, to: roomC + 4 * look.load },
      };
    for (const { kind, air } of this.streams) {
      air.step(dt, { level, ...ways[kind] });
    }
    return true;
  }

  see(cam: threeTypes.PerspectiveCamera, H: number, rackX: number | null): void {
    if (this.light === 0 || !this.look) {
      return;
    }
    if (this.rackX !== rackX) {
      this.rackX = rackX;
      this.clear();
      this.streams = (['cold', 'warm'] as const).map((kind) => {
        const air = new RoomAir(kind, (lane) => wayOf(kind, { spot: SPOT, rackX }, lane)),
          ribbons = new Ribbons(air);
        this.mesh.add(ribbons.mesh);
        return { kind, air, ribbons };
      });
    }
    for (const { kind, ribbons } of this.streams) {
      ribbons.frame(cam, H, { lo: this.look.roomC, hi: HOT_C, strength: STRONG[kind] * this.light });
    }
  }

  private clear(): void {
    for (const { ribbons } of this.streams) {
      ribbons.dispose();
    }
    this.streams = [];
  }

  dispose(): void {
    this.clear();
  }
}
