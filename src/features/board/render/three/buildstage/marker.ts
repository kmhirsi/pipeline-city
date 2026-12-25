// The marker that shows where a part goes, and the floor under the case.
import { CircleGeometry, Color, Mesh, MeshStandardMaterial } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { CASE as CASE_RECT } from '../../layout/layout';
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
