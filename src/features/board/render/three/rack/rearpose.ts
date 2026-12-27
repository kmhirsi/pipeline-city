// What the leads at a rack's rear follow (docs/render/rack.md "The gear"): each server on its rails, its cable arm, its power cords.
import type * as gearposeTypes from './gear/gearpose';
import { ARM, moveAt } from './moves';
import type { Server } from './server';

export const rearPoseOf = (servers: readonly Server[]): gearposeTypes.GearPose => ({
  servers: servers.map((s) => s.out),
  cords: servers.map(({ at, cords }) => ({ aside: moveAt(ARM, at.arm).swing, off: cords })),
});
