// What a far PC shows now (docs/render/farpc.md "The look"): read from its machine, which goes on unseen at no draw, or from what stands in place of it (`husk.ts`).
import { LED_FULL } from '../casedetail/powerbutton';
import { glowGain } from './glowgain';
import { isHusk } from './husk';
import type * as huskTypes from './husk';
import type * as modelTypes from './model';

/** The disk light's full glow (`machine/frame.ts`). */
const DISK_FULL = 1.6;

/** Fills the row of `m`. `gain`: how far the pair of lights in the other case has come up (the glow follows it, `stillglow.ts`). */
export function readRow(m: huskTypes.Standing, row: modelTypes.Row, gain: number): void {
  if (isHusk(m)) {
    m.fill(row, gain);
    return;
  }
  const [fastest] = m.fans.toSorted((a, b) => b.speed - a.speed);
  row.on = m.button?.on ?? 0;
  row.angle = (fastest?.rotor.rotation.z ?? 0) % (2 * Math.PI);
  row.fans = fastest?.speed ?? 0;
  row.error = (m.leds?.err.emissiveIntensity ?? 0) / LED_FULL;
  row.disk = (m.leds?.disk.emissiveIntensity ?? 0) / DISK_FULL;
  if (m.strip) {
    row.strip.copy(m.strip.emissive).multiplyScalar(m.strip.emissiveIntensity);
  }
  row.glow.copy(m.accent).multiplyScalar(glowGain(m, row.on) * gain);
}
