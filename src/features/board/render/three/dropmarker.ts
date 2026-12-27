// The snap preview of a part the player drags: a glowing box over the socket it would fit in, in the game's machine view and on Build my PC's stage
// (and over the router's empty place on its shelf).
import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { BASE_EXPOSURE } from '@/core/render/three/init';
import { seeThrough } from '@/core/render/three/pick';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import type { Snapshot } from '@/worker/protocol';
import type { Rect } from '../layout/layout';
import { basementPlan } from './basement3d';
import { slotRects } from './slots3d';

/** How far over the board the box stands (world units). */
const OVER = 250;
const COLOR = 0x3b_e3_ff;

/** Seconds the box takes to fade in or out, and how fast it slides from one socket to the next (per second). */
const FADE_S = 0.12,
  SLIDE = 25;

/** Where the box of a socket goes. A power supply's is the supply's own place in the basement (its slot's rect is the whole basement's length). */
export const markerRect = (slot: string, s: Snapshot): Rect | undefined => {
  const rect = slotRects(s).get(slot);
  return rect && slot.startsWith('atx') ? basementPlan().psu : rect;
};

export class DropMarker {
  private box: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private key = '';
  /** How much of it shows (0 to 1), whether it is to show, and the socket it goes to. */
  private alpha = 0;
  private wanted = false;
  private readonly goal = { at: new Vector3(), size: new Vector3(1, 1, 1) };
  private last = 0;

  constructor(private readonly scene: threeTypes.Object3D) {}

  get visible(): boolean {
    return this.box?.visible === true;
  }

  /** Over the socket `slot` of the machine `s`; no socket, one with no place of its own, or no machine to reach (its side panel is shut) hides it. */
  over(slot: string | null, s: Snapshot | null): void {
    const key = s && slot !== null && slot !== '' ? `${slot}|${s.boardTier}|${s.caseTier}` : '';
    // (asked each frame in the game: the sockets' places are read once a socket)
    if (key !== this.key) {
      this.key = key;
      this.show(s && key !== '' ? markerRect(slot ?? '', s) : undefined, BOARD_Z + OVER);
    }
  }

  /** Over `rect`, `z` out of the wall; no rect hides it. */
  show(rect: Rect | undefined, z: number): void {
    this.wanted = rect !== undefined;
    if (rect) {
      this.box ??= this.make();
      this.goal.at.set(rect.x + rect.w / 2, -(rect.y + rect.h / 2), z);
      this.goal.size.set(rect.w, rect.h, 1);
    }
    if (this.box && this.alpha === 0) {
      // (nothing shows yet: it starts at its socket, or stays away)
      this.box.position.copy(this.goal.at);
      this.box.scale.copy(this.goal.size);
      this.box.visible = this.wanted;
    }
  }

  /** The box's pulse at `now` (ms). `exposure`: the picture's, which the box's colour holds against (in the dark room the eye opens, and the box would go white). */
  pulse(now: number, exposure: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)),
      { box } = this;
    this.last = now;
    if (box?.visible !== true) {
      return;
    }
    this.alpha = Math.min(1, Math.max(0, this.alpha + (this.wanted ? dt : -dt) / FADE_S));
    box.visible = this.wanted || this.alpha > 0;
    const k = 1 - Math.exp(-SLIDE * dt);
    box.position.lerp(this.goal.at, k);
    box.scale.lerp(this.goal.size, k);
    box.material.opacity = this.alpha * (0.22 + 0.14 * Math.sin(now / 160));
    box.material.color.setHex(COLOR).multiplyScalar(BASE_EXPOSURE / exposure);
  }

  private make(): Mesh<PlaneGeometry, MeshBasicMaterial> {
    const material = new MeshBasicMaterial({
      color: COLOR,
      transparent: true,
      opacity: 0.3,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const box = seeThrough(new Mesh(new PlaneGeometry(1, 1), material));
    box.renderOrder = 999;
    this.scene.add(box);
    return box;
  }
}
