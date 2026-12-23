// One step of the parts that move, outside a frame.
import { stepMotion } from '../partmotion';
import { StageParts } from './stepparts';

export abstract class StageTick extends StageParts {
  /**
   * The motion that plays, a step on (`stepMotion`: the pose, the fade, the latches, the settle and the end). At its end this frame draws before the
   * job goes on (`done` resumes it after the draw): a part that came out is hidden where its way ended by then.
   */
  protected step(dt: number): void {
    const a = this.anim;
    if (!a) {
      return;
    }
    const { pose, ended } = stepMotion(a, dt);
    this.setStep(pose.label);
    if (ended) {
      this.anim = null;
      a.done();
    }
  }
}
