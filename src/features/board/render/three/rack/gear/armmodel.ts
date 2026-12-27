// The cable arm's model (docs/render/rack.md "The gear"): two flat links with three clips each round the leads, the elbow, the two pivots. A plain default: it
// stands where `armLinks` says, so the model of the server's own arm can take its place.
import { Group } from 'three';
import { ARM, armLinks } from './arm';
import type * as planTypes from '../plan';
import { SEG, block, mm, post, settled } from './parts';
import type * as partsTypes from './parts';

/** A link `length` long along +x from its pivot, its leads on +z. */
function linkModel(length: number, L: partsTypes.Looks): Group {
  const g = new Group(),
    y = [ARM.y - ARM.tall / 2, ARM.y + ARM.tall / 2] as const;
  g.add(block({ x: [4, length - 4], y: [y[0] + 5, y[1] - 5], z: [-1.2, 1.2] }, L.satin, 0.8));
  for (const f of [0.2, 0.5, 0.8]) {
    const x = [length * f - 7, length * f + 7] as const;
    g.add(
      block({ x, y: [y[0] - 2, y[0] - 0.4], z: [-1.2, 11.4] }, L.plastic, 0.4),
      block({ x, y: [y[1] + 0.4, y[1] + 2], z: [-1.2, 11.4] }, L.plastic, 0.4),
      block({ x, y: [y[0] - 2, y[1] + 2], z: [10.2, 11.4] }, L.plastic, 0.4),
      block({ x, y: [y[0] - 2, y[1] + 2], z: [-2.4, -1.2] }, L.plastic, 0.4),
    );
  }
  return settled(g);
}

export class CableArm {
  /** In the frame of the server's place: its floor at y 0, its rear at home at z 0. */
  readonly root = new Group();
  private readonly links: readonly [Group, Group];
  private readonly elbow = new Group();
  private readonly hand = new Group();

  constructor(
    private readonly chassis: planTypes.Chassis,
    L: partsTypes.Looks,
  ) {
    const { length } = armLinks(0, chassis),
      pin = { x: 0, y: -mm(ARM.y - ARM.tall / 2), z: 0, r: mm(4), h: mm(ARM.tall), sides: SEG.part },
      still = new Group();
    this.root.name = 'cable arm';
    this.links = [linkModel(length, L), linkModel(length, L)];
    this.elbow.add(post({ ...pin, z: mm(10) }, L.bright), post({ ...pin, z: -mm(10) }, L.bright));
    this.elbow.add(block({ x: [-5, 5], y: [ARM.y - 21, ARM.y - 19], z: [-14, 14] }, L.satin, 0.6));
    this.elbow.add(block({ x: [-5, 5], y: [ARM.y + 19, ARM.y + 21], z: [-14, 14] }, L.satin, 0.6));
    // the server's pivot on a bracket from its slide; the rack's on one from the rail
    const bracket = (g: Group, z: number): void => {
      g.add(
        block({ x: [-219, -217], y: [ARM.y - 18, ARM.y + 18], z: [z - 6, 24] }, L.satin),
        block({ x: [-219, ARM.x], y: [ARM.y - 23, ARM.y - 21], z: [z - 6, z + 6] }, L.satin),
        post({ ...pin, x: mm(ARM.x), z: mm(z) }, L.bright),
      );
    };
    bracket(this.hand, ARM.inner);
    bracket(still, ARM.outer);
    this.root.add(...this.links, settled(this.elbow), settled(this.hand), settled(still));
    this.to(0);
  }

  /** With the server `out` of the way (0 to 1). */
  to(out: number): void {
    const { inner, outer } = armLinks(out, this.chassis);
    for (const [k, link] of [inner, outer].entries()) {
      const g = this.links[k === 0 ? 0 : 1],
        // (the outer link's model starts at the rack's pivot, so its leads are on its other side)
        [a, b] = k === 0 ? [link.from, link.to] : [link.to, link.from];
      g.position.set(mm(a[0]), 0, mm(a[1]));
      g.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      g.scale.z = k === 0 ? 1 : -1;
    }
    this.elbow.position.set(mm(inner.to[0]), 0, mm((inner.to[1] + outer.from[1]) / 2));
    this.hand.position.z = mm(out * this.chassis.pull);
  }
}
