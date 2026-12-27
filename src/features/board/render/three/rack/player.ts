// Dev only: the pose player (docs/render/rack.md "The pose player"): it moves a server's parts at their true pace, out, a rest, back, a rest, over and over. One
// movement of `plays.ts`, or `service`: all the work on a server, in the order of `poses.ts`, down to the processor and back up.
import { motionFor, motionSeconds } from '../buildmotion';
import * as moves from './moves';
import type * as planTypes from './plan';
import { PLAYS, playPose } from './plays';
import type * as playsTypes from './plays';
import { shutPose, stepsBefore } from './poses';
import type * as posesTypes from './poses';
import type { Rack } from './rack';

/** The rest at each end of a movement (s). */
const REST = 0.7;
/** How long a movement takes (s). */
const SECONDS: Record<playsTypes.PlayName, number> = {
  slide: moves.SLIDE.sec,
  arm: moves.ARM.sec,
  cable: moves.SLIDE.sec,
  lid: moves.LID.sec,
  lever: moves.LID.sec * 0.45,
  riser: moves.RISER.sec,
  card: motionSeconds(motionFor('nic')),
  guide: moves.GUIDE.sec,
  heatsink: moves.HEATSINK.sec,
  plate: moves.PLATE.sec,
  cpu: moves.PROCESSOR.sec,
  dimm: motionSeconds(motionFor('ram')),
  fan: moves.FAN.sec,
  caddy: moves.CADDY.sec,
  psu: moves.SUPPLY_MOVE.sec,
};
/** A step of the whole work as the movement that shows it. */
const isPlay = (s: string): s is playsTypes.PlayName => Object.hasOwn(PLAYS, s);
export type Playing = playsTypes.PlayName | 'service';
export const isPlaying = (s: string): s is Playing => s === 'service' || isPlay(s);

/** Out for `sec`, a rest, back, a rest: how far the movement is at the time `t`. */
export function toAndFro(t: number, sec: number): number {
  const s = t % (2 * (sec + REST));
  if (s < sec) {
    return s / sec;
  }
  return s < sec + REST ? 1 : Math.max(0, 1 - (s - sec - REST) / sec);
}

/** The whole work on the first processor of a server, `t` seconds into it: each step after the other, then all of it undone. */
export function servicePose(t: number, chassis: planTypes.Chassis): posesTypes.ServerPose {
  const steps = [...stepsBefore('cpu', chassis), 'cpu'].filter((s) => isPlay(s)),
    whole = steps.reduce((n, s) => n + SECONDS[s] + 0.25, 0);
  let left = toAndFro(t, whole) * whole;
  const pose = shutPose();
  for (const s of steps) {
    const u = Math.max(0, Math.min(1, left / SECONDS[s]));
    Object.assign(pose, PLAYS[s].move(u));
    left -= SECONDS[s] + 0.25;
  }
  return pose;
}

export class Player {
  private t = 0;

  /** Plays `name` on the server `k` of a rack. */
  constructor(
    private readonly rack: Rack,
    private readonly o: { name: Playing; k: number; chassis: planTypes.Chassis },
  ) {}

  /** `dt` seconds go by. */
  frame(dt: number): void {
    const { name, k, chassis } = this.o;
    this.t += dt;
    this.rack.pose(
      k,
      name === 'service'
        ? servicePose(this.t, chassis)
        : playPose(name, toAndFro(this.t, SECONDS[name]), chassis.d > 500),
    );
  }
}
