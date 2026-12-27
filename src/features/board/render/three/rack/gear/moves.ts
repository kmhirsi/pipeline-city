// How the rack's gear moves (docs/render/rack.md "The gear"): each way is a keyframe table of the PC builder's (`motion/`), played by a share of its time (0: home, 1:
// all the way), so the easing is the builder's own. Offsets are in units, +z to the rack's front.
import { motionSeconds, poseAt } from '../../buildmotion';
import type * as motionTypes from '../../buildmotion';
import { hold, k } from '../../motion/keys';
import type { Key } from '../../motion/types';
import { mm } from './parts';

const tipped = (x: Key, tilt: number): Key => ({ ...x, tilt });

/** Each way: its screws or latches first, then the part. A fixing turns out while its part holds (`screwOut`). */
export const MOVES = {
  /** A device on its ears: its four screws, then it slides out of the front. */
  ears: {
    keys: [
      hold(0.45, 'Undo the four screws', 'Tighten the four screws'),
      k([0, 0, mm(60)], 0.3, ['Pull it off the posts', 'Push it home']),
      k([0, 0, mm(420)], 0.75, ['Slide it out of the rack', 'Slide it into the rack']),
    ],
  },
  /** A lid: its screws, back off its lip, then up. */
  lid: {
    keys: [
      hold(0.35, 'Undo the screws of the lid', 'Tighten the screws of the lid'),
      k([0, 0, -mm(14)], 0.22, ['Slide the lid back', 'Slide the lid under its lip']),
      tipped(k([0, mm(190), -mm(60)], 0.6, ['Lift the lid off', 'Lower the lid']), -0.3),
    ],
  },
  /** The battery supply's front cover: its two catches, then off its posts and aside. */
  cover: {
    keys: [
      hold(0.15, 'Press the two catches', 'Snap the two catches in'),
      k([0, 0, mm(34)], 0.22, ['Pull the cover off', 'Press the cover on']),
      k([-mm(60), mm(30), mm(260)], 0.5, ['Put the cover aside', 'Bring the cover back']),
    ],
  },
  /** A battery tray: its handle comes up, its connector lets go with a jerk, then it slides out. */
  tray: {
    keys: [
      hold(0.2, 'Turn the latch', 'Turn the latch shut'),
      k([0, 0, mm(16)], 0.2, ['Pull the connector free', 'Press the connector home']),
      k([0, 0, mm(290)], 0.7, ['Slide the battery out', 'Slide the battery in']),
    ],
  },
  /** A blanking panel: its two tongues give, then it comes off flat. */
  blank: {
    keys: [
      hold(0.12, 'Press the two tongues', 'Let the two tongues snap in'),
      tipped(k([0, 0, mm(22)], 0.18, ['Pull the panel off', 'Press the panel on']), 0),
      k([0, 0, mm(160)], 0.4, ['Take the panel away', 'Bring the panel to its unit']),
    ],
  },
} as const satisfies Record<string, motionTypes.Motion>;

export type MoveName = keyof typeof MOVES;

/** Where a part is at the share `u` of its way out (0 to 1). */
export const poseOf = (move: MoveName, u: number): motionTypes.Pose => {
  const m: motionTypes.Motion = MOVES[move];
  return poseAt(m, Math.min(1, Math.max(0, u)) * motionSeconds(m));
};

/** How far its fixings are out at the share `u` (0 to 1): they turn while the part holds, the first key's time. */
export function fixingsAt(move: MoveName, u: number): number {
  const m: motionTypes.Motion = MOVES[move],
    first = m.keys[0]?.sec ?? 0,
    x = first > 0 ? Math.min(1, Math.max(0, (u * motionSeconds(m)) / first)) : 1;
  return x * x * (3 - 2 * x);
}
