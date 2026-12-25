// One step of the parts that move, outside a frame.
import { stepMoves } from '../world/partplay';
import { StageParts } from './stepparts';

export abstract class StageTick extends StageParts {
  /**
   * The motions a step on, on the game's own queue (`stepMoves`: the pose, the fade, the latches, the settle and the end, then the next in turn
   * once its programs have linked and the side panel is clear). At a motion's end this frame draws before the job goes on (its `done` resumes
   * the job after the draw): a part that came out is hidden where its way ended by then.
   */
  protected step(dt: number): void {
    const played = this.anim !== null;
    this.ahead.step(this.inMotion);
    stepMoves(this.moves, dt);
    if (played) {
      this.setStep(this.moves.label);
    }
  }
}
