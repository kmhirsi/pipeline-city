/* oxlint-disable import/max-dependencies -- all that the room asks of a PC, with no machine */
// A PC that stands with no machine (docs/render/farpc.md "Memory"): its far model draws it, and this is all that the page holds of it. It has what the room asks of a PC
// that stands: its place, its case's box, and the state that its row shows, worked out from the snapshot as the machine works it out (`machine/frame.ts`).
import { Group, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { stripModeOf } from '@/features/room/render/shell/exterior';
import { putAt } from '@/core/render/three/standview';
import type { Snapshot } from '@/worker/protocol';
import { stripLight } from '../case3d';
import { PowerLights } from '../casedetail/powerlights';
import { diskLit, fanFed, isLive, spun } from '../machine/frame';
import type { PcSpot } from '../machine/spot';
import type { Machine3D } from '../machine3d';
import type * as modelTypes from './model';
import { glowGain } from './glowgain';

export class Husk {
  /** Its place in the room, with nothing in it. */
  readonly root = new Group();
  readonly caseBox: threeTypes.Box3;
  readonly caseRoots: readonly threeTypes.Object3D[] = [];
  /** Where its loose plugs lie: a part of the key of its model (`key.ts`). */
  readonly rest: Machine3D['rest'];
  readonly accent: threeTypes.Color;
  readonly caseRgb: boolean;
  spot: PcSpot;
  private readonly lights: PowerLights;
  private readonly strip = new MeshStandardMaterial();
  private readonly fan: { needs: string | null };
  private speed: number;
  private angle: number;
  private disk = 0;

  /** It goes on from where the machine is now. */
  constructor(m: Machine3D) {
    const [fastest] = m.fans.toSorted((a, b) => b.speed - a.speed);
    this.caseBox = m.caseBox.clone();
    this.rest = new Map(m.rest);
    this.accent = m.accent.clone();
    this.caseRgb = m.caseRgb;
    this.spot = m.spot;
    this.lights = new PowerLights(m.button);
    this.fan = { needs: fastest?.needs ?? null };
    this.speed = fastest?.speed ?? 0;
    this.angle = fastest?.rotor.rotation.z ?? 0;
    this.standAt(m.spot);
  }

  standAt(spot: PcSpot): void {
    this.spot = spot;
    putAt(this.root, spot.at);
    this.root.updateMatrixWorld(true);
  }

  /** One frame of `dt` seconds, as the machine's own. */
  frame(s: Snapshot, { dt }: { dt: number }): void {
    const live = isLive(s);
    this.speed = spun(this.speed, live && fanFed(this.fan, s), dt);
    this.angle -= this.speed * 18 * dt;
    this.lights.step({ on: live, err: s.phase === 'error' || s.power.tripped }, dt);
    this.disk = diskLit(s, live) ? 1 : 0;
    stripLight(this.strip, stripModeOf(s), performance.now());
  }

  /** Its row (`row.ts`). */
  fill(row: modelTypes.Row, gain: number): void {
    row.on = this.lights.on;
    row.error = this.lights.err;
    row.angle = this.angle % (2 * Math.PI);
    row.fans = this.speed;
    row.disk = this.disk;
    row.strip.copy(this.strip.emissive).multiplyScalar(this.strip.emissiveIntensity);
    row.glow.copy(this.accent).multiplyScalar(glowGain(this, row.on) * gain);
  }

  dispose(): void {
    this.strip.dispose();
  }
}

/** What stands for a PC that is not in focus. */
export type Standing = Machine3D | Husk;
export const isHusk = (m: Standing): m is Husk => m instanceof Husk;
