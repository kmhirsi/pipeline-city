// The marker that shows where a part goes, and the floor under the case.
import { CircleGeometry, Color, Mesh, MeshStandardMaterial } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { getSpec } from '@/features/board/sim/specs';
import { CASE as CASE_RECT } from '../../layout/layout';
import { fitSlots } from '../buildpick';
import { Carried } from '../drag/carried';
import type { Point } from '../drag/types';
import { DropMarker } from '../dropmarker';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { StageMonitor } from './monitor';

export abstract class StageMarker extends StageMonitor {
  protected floor: Mesh | null = null;
  protected dropMarker: DropMarker | null = null;
  /** The snap preview over the socket a dragged part would fit in (`dropTarget`); null hides it. */
  showTarget(slot: string | null): void {
    this.demand.ask();
    this.dropMarker ??= new DropMarker(this.ctx.scene);
    this.dropMarker.over(slot, this.machine.doorOpen ? this.snapshot : null);
  }

  /** The 3D copy of the shelf part under the pointer, as in the game. */
  protected copy: Carried | null = null;

  /** A shelf part is picked up: its copy follows the pointer. A case, a board or what fits the room has none. */
  takePart(item: string, at: Point): void {
    const spec = getSpec(item);
    if (!spec || !this._machine) {
      return;
    }
    this.copy ??= this.newCopy();
    const { free, swap } = fitSlots(this.board, item);
    this.copy.take({ spec: item, kind: spec.kind, slots: [...free, ...swap] }, at);
  }

  private newCopy(): Carried {
    const { scene, camera, renderer } = this.ctx,
      copy = new Carried({
        scene,
        place: scene,
        camera,
        renderer,
        snapshot: () => this.snapshot,
        ask: () => {
          this.demand.ask();
        },
      });
    this.cleanup.push(() => {
      copy.clear();
    });
    return copy;
  }

  /** The pointer moved, over the socket `slot` that takes the part (null: none). Gives how far (px) over the pointer the part's label stands, 0 with no copy to see. */
  movePart(at: Point, slot: string | null): number {
    this.copy?.move(at, slot);
    return this.copy?.above ?? 0;
  }

  /** Let go: over the socket the job takes it to (it waits there for its motion), or nowhere. */
  letGoPart(slot: string | null): void {
    this.copy?.letGo(slot);
  }

  /** The job is over: a part that it did not take goes away. */
  endPart(): void {
    this.copy?.giveUp();
  }

  /** The plain floor under the case. */
  protected stage(_caseTier: number): void {
    const { scene } = this.ctx;
    if (!this.floor) {
      this.floor = new Mesh(
        new CircleGeometry(1, SEG.fineRing).rotateX(-Math.PI / 2),
        new MeshStandardMaterial({ color: new Color(0x1c_1c_1e), roughness: 0.55, metalness: 0.25 }),
      );
      this.floor.receiveShadow = true;
      scene.add(this.floor);
    }
    this.floor.scale.setScalar(CASE_RECT.w * 1.4);
    this.floor.position.set(CASE_RECT.x + CASE_RECT.w / 2, -(CASE_RECT.y + CASE_RECT.h) - 140, BOARD_Z + 1800);
  }
}
