import type { Snapshot } from '../../../worker/protocol';
import { setBadge } from './draw';
import type { LiveState } from './state';

/** The CPU of the snapshot. */
type Cpu = Snapshot['devices'][number];

/** The badge over the CPU: the worst of a dead board, a burnt CPU, a tripped PSU, no power, an unstable or a throttled CPU (hidden when all is well). */
export function updateStatus(s: LiveState, snap: Snapshot, cpu: Cpu | undefined): void {
  const { T } = s;
  if (s.dead) {
    setBadge(s, 'BOARD DEAD', T.bad);
  } else if (cpu?.burnt === true) {
    setBadge(s, 'CPU BURNT OUT', T.bad);
  } else if (snap.power.tripped) {
    setBadge(s, 'PSU TRIPPED', T.bad);
  } else if (snap.power.off) {
    setBadge(s, 'NO POWER', T.bad);
  } else if (cpu?.unstable === true) {
    setBadge(s, 'UNSTABLE', T.bad);
  } else if (cpu && cpu.throttle < 0.985) {
    setBadge(s, `THROTTLED ${Math.round(cpu.throttle * 100)}%`, T.ld);
  } else {
    s.badge.visible = false;
  }
}
