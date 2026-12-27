// A click on the air conditioner: the eye goes to it; from there, the window of the room's power and air opens (it would hide the unit at once).
import { selected } from '@/app/hover';
import { roomPowerOpen } from '@/core/ui/state';
import { flyToAir } from './rackview';
import type { Scope } from './types';

/** Returns whether the click was on it. */
export function clickAir(s: Scope, hit: string): boolean {
  const air = flyToAir(s, hit);
  if (air === null) {
    return false;
  }
  selected.value = null;
  roomPowerOpen.value = air === 'there';
  return true;
}
