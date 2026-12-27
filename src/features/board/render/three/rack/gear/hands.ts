// A part of the gear that a hand takes off: a lid, a cover, a tray, a blanking panel. It follows its way (`moves.ts`), its screws first; one that is carried
// away fades at the end of it, as a part of the PC does (`partfade.ts`).
import type * as threeTypes from 'three';
import { motionSeconds, solidAt } from '../../buildmotion';
import type * as motionTypes from '../../buildmotion';
import { PartFade } from '../../partfade';
import { MOVES, fixingsAt, poseOf } from './moves';
import type * as movesTypes from './moves';
import { mm } from './parts';

export { EarMount } from './earmount';

/** How far a screw of a lid stands up when it is undone (mm). */
const LIFTED = 5;

interface LooseShape {
  move: movesTypes.MoveName;
  /** Where the part stands at home (units). */
  seat?: readonly [number, number, number];
  /** Its screws, which stand up as they are undone. */
  screws?: threeTypes.Object3D;
  /** It is carried out of sight at the end. */
  away?: boolean;
}

export class LoosePart {
  /** How far along its way it is (0: home). */
  u = 0;
  private fade: PartFade | null = null;

  constructor(
    readonly part: threeTypes.Object3D,
    private readonly shape: LooseShape,
  ) {
    this.to(0);
  }

  /** Puts it at the share `u` of its way (0 to 1). */
  to(u: number): void {
    const { move, seat = [0, 0, 0], screws, away = false } = this.shape,
      m: motionTypes.Motion = MOVES[move],
      p = poseOf(move, u);
    this.u = u;
    this.part.position.set(seat[0] + p.offset[0], seat[1] + p.offset[1], seat[2] + p.offset[2]);
    this.part.rotation.x = p.tilt;
    for (const s of screws?.children ?? []) {
      s.position.y = mm(LIFTED * fixingsAt(move, u));
    }
    if (away) {
      this.solid(u > 0 ? solidAt(m, u * motionSeconds(m)) : 1);
    }
  }

  private solid(k: number): void {
    this.part.visible = k > 0;
    if (k > 0 && k < 1) {
      this.fade ??= new PartFade([this.part]);
      this.fade.set(k);
    } else {
      this.fade?.end();
      this.fade = null;
    }
  }
}
