// The snap preview of a part the player drags: a glowing box over the socket it would fit in, in the game's machine view and on Build my PC's stage.
import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import { BASE_EXPOSURE } from '@/core/render/three/init';
import { seeThrough } from '@/core/render/three/pick';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import type { Snapshot } from '@/worker/protocol';
import { slotRects } from './slots3d';

/** How far over the board the box stands (world units). */
const OVER = 250;
const COLOR = 0x3b_e3_ff;

export class DropMarker {
  private box: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private key = '';

  constructor(private readonly scene: threeTypes.Object3D) {}

  get visible(): boolean {
    return this.box?.visible === true;
  }

  /** Over the socket `slot` of the machine `s`; no socket, one with no place of its own, or no machine to reach (its side panel is shut) hides it. */
  over(slot: string | null, s: Snapshot | null): void {
    const key = s && slot !== null && slot !== '' ? `${slot}|${s.boardTier}|${s.caseTier}` : '';
    // (asked each frame in the game: the sockets' places are read once a socket)
    if (key === this.key) {
      return;
    }
    this.key = key;
    const rect = s && key !== '' ? slotRects(s).get(slot ?? '') : undefined;
    if (!rect) {
      if (this.box) {
        this.box.visible = false;
      }
      return;
    }
    this.box ??= this.make();
    this.box.position.set(rect.x + rect.w / 2, -(rect.y + rect.h / 2), BOARD_Z + OVER);
    this.box.scale.set(rect.w, rect.h, 1);
    this.box.visible = true;
  }

  /** The box's pulse at `now` (ms). `exposure`: the picture's, which the box's colour holds against (in the dark room the eye opens, and the box would go white). */
  pulse(now: number, exposure: number): void {
    if (this.box?.visible === true) {
      this.box.material.opacity = 0.22 + 0.14 * Math.sin(now / 160);
      this.box.material.color.setHex(COLOR).multiplyScalar(BASE_EXPOSURE / exposure);
    }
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
