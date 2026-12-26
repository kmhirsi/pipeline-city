// Where the eye goes (`cityflow.ts`): a picture drawn over a few frames shows a few frames later, so it is drawn from where the eye will be.
import { Quaternion, Vector3 } from 'three';
import type * as threeTypes from 'three';

/** The share of a frame's own step in the smoothed one (a mouse's steps are uneven from frame to frame). */
const BLEND = 0.5;

export class EyePath {
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  /** The eye's step and its turn a frame (the turn: its axis, as long as its angle). */
  private readonly step = new Vector3();
  private readonly spin = new Vector3();
  private known = false;

  /** This frame's eye. `follows`: the last frame's was noted too (else its step is not one frame's). */
  note(camera: threeTypes.PerspectiveCamera, follows: boolean): void {
    const at = camera.getWorldPosition(new Vector3()),
      turn = camera.getWorldQuaternion(new Quaternion());
    if (follows && this.known) {
      this.step.lerp(at.clone().sub(this.at), BLEND);
      const d = turn.clone().multiply(this.turn.clone().invert());
      if (d.w < 0) {
        d.set(-d.x, -d.y, -d.z, -d.w);
      }
      const s = Math.hypot(d.x, d.y, d.z),
        k = s > 1e-9 ? (2 * Math.atan2(s, d.w)) / s : 2;
      this.spin.lerp(new Vector3(d.x, d.y, d.z).multiplyScalar(k), BLEND);
    } else {
      this.step.set(0, 0, 0);
      this.spin.set(0, 0, 0);
    }
    this.at.copy(at);
    this.turn.copy(turn);
    this.known = true;
  }

  /** The camera `frames` frames on, if the eye goes on as it does. */
  ahead(camera: threeTypes.PerspectiveCamera, frames: number): threeTypes.PerspectiveCamera {
    const c = camera.clone(),
      angle = this.spin.length() * frames;
    c.position.copy(this.at).addScaledVector(this.step, frames);
    c.quaternion.copy(this.turn);
    if (angle > 1e-9) {
      c.quaternion.premultiply(new Quaternion().setFromAxisAngle(this.spin.clone().normalize(), angle));
    }
    c.updateMatrixWorld(true);
    return c;
  }
}
