// The words of a second-hand part near its end (`usedParts.ts`): it never stops the machine, so these warn. Pure.
import type { DeviceSnap, Snapshot } from '@/worker/game/types';
import { isLate, minutesOf } from '../usedParts';
import type { Alert } from './types';
import { alertOf } from './words';

/** "The used Tiny-5F2". */
export const usedName = (d: Pick<DeviceSnap, 'name'>): string =>
  `The ${(d.name.split(' (')[0] ?? d.name).replace(/^U/u, 'u')}`;

function wearsOut(d: DeviceSnap, ticks: number): Alert {
  const left = minutesOf(ticks);
  return alertOf({
    id: 'used-part',
    level: 'warn',
    title: ticks === 0 ? `${usedName(d)} is worn out` : `${usedName(d)} wears out`,
    text: ticks === 0 ? 'It runs at half speed.' : `It works for ${left} more minutes, then at half speed.`,
    fix: 'Buy a new one, or put your old part back.',
    part: d.id,
    at: d.id,
  });
}

export const usedAlerts = (s: Pick<Snapshot, 'devices'>): Alert[] =>
  s.devices.flatMap((d) => (d.burnt || d.used === undefined || !isLate(d.used) ? [] : [wearsOut(d, d.used.ticks)]));
