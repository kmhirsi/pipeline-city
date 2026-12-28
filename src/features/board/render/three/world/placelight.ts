// One light of a place of the room (`placelights.ts`): bars of light as one mesh, which eases to the light that it is to give.
import { BoxGeometry, Mesh, MeshBasicMaterial } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import { mergedGeometry } from '@/core/render/three/mergeable';
import { seeThrough } from '@/core/render/three/pick';
import type { V3 } from '@/core/render/three/rope';
import type * as standTypes from '@/core/render/three/stand';

/** How thick a bar of a frame is (world: 187 to a cm). */
const BAR = 130;

/** A box between two corners. */
export type Bar = readonly [lo: V3, hi: V3];

function solid([lo, hi]: Bar): BoxGeometry {
  const g = new BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  g.translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  return g;
}

/** The twelve edges of a box, as bars. */
export function edges([lo, hi]: Bar): Bar[] {
  const out: Bar[] = [],
    ends = [lo, hi];
  for (const [p, q] of [
    [1, 2],
    [0, 2],
    [0, 1],
  ] as const) {
    for (const a of ends) {
      for (const b of ends) {
        const from: V3 = [...lo],
          to: V3 = [...hi];
        from[p] = a[p] - BAR / 2;
        to[p] = a[p] + BAR / 2;
        from[q] = b[q] - BAR / 2;
        to[q] = b[q] + BAR / 2;
        out.push([from, to]);
      }
    }
  }
  return out;
}

export class Light {
  readonly mesh: Mesh<threeTypes.BufferGeometry, MeshBasicMaterial>;
  /** The light to give (0 to 1), and its colour. */
  want = 0;
  color = 0xff_ff_ff;
  private now = 0;

  constructor(bars: readonly Bar[], at: standTypes.Stand, order: number) {
    const shape = must(mergedGeometry(bars.map((b) => solid(b))), 'the bars of a light'),
      material = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    this.mesh = seeThrough(new Mesh(shape, material));
    this.mesh.position.set(at.x, at.y, at.z);
    this.mesh.rotation.y = at.turn;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }

  /** A step of the share `k` of the way. `gain`: against the picture's exposure. */
  step(k: number, gain: number): void {
    this.now += (this.want - this.now) * k;
    const { material } = this.mesh;
    this.mesh.visible = this.now > 0.004;
    material.opacity = this.now;
    material.color.setHex(this.color).multiplyScalar(gain);
  }

  drop(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
