// The case's RGB as light on what is round it: `rgb` in the case, `spill` out through the glass. Always the same two lights, dark in a plain case,
// so no program links again.
import { elbow } from '@/core/render/three/elbowlight';
import { stripModeOf } from '@/features/room/render/shell/exterior';
import { CASE_FRONT as FRONT } from '@/features/room/render/three/roomplan';
import { BD, CASE_GLASS as GL } from '../../layout/layout';
import { stripLight } from '../case3d';
import type { MachineParts, Snapshot } from './types';

/** `rgb` on its strips themselves (it falls off from there, `elbowlight.ts`), and `spill`. */
const RGB_LIGHT = 2.1,
  SPILL_LIGHT = 0.2,
  /** How far `spill` reaches: the desk before the glass, and the wall only close beside the case. */
  SPILL_REACH = 12_500;

/**
 * `rgb` shines from the strips the player sees, along the top and the front edge (`innerStrips`), a little deeper for the fans' rings by them.
 * `spill` stands low before the glass, over the desk: level with the board it made a pool of light on the copper.
 */
export function placeLamps(m: MachineParts): void {
  m.rgb.position.set(GL.x + GL.w - 65, -(GL.y + 65), FRONT - 900);
  elbow(m.rgb, GL.w - 400, GL.h - 400);
  m.spill.position.set(BD.x + BD.w / 2, -(BD.y + BD.h), FRONT + 3500);
  m.spill.distance = SPILL_REACH;
  m.root.add(m.rgb, m.spill);
}

/** Per frame: the lamps come on and go out with the power button's light, and the front rim's strip shows the machine's state. */
export function lightLamps(m: MachineParts, s: Snapshot | null, live: boolean): void {
  m.stripMode = stripModeOf(s);
  if (m.strip) {
    stripLight(m.strip, m.stripMode, performance.now());
  }
  const lit = m.caseRgb ? (m.button?.on ?? Number(live)) * m.lampGain : 0;
  m.rgb.color.copy(m.accent);
  m.rgb.intensity = RGB_LIGHT * lit;
  m.spill.color.copy(m.accent);
  m.spill.intensity = SPILL_LIGHT * lit;
}
