// The air conditioner on the back wall in plain words: its tooltip in the room (`aircon`).
import type { SnapSite } from '../../worker/game/typesSite';

const watts = (w: number): string => `${(Math.round(w / 10) * 10).toLocaleString('en-US')} W`;

/** Its name, and what it does now (the first click goes to it, the next one opens the window of the room); null: no such thing in the game. */
export function describeAir(id: string, site: SnapSite | undefined): { title: string; plain: string } | null {
  const air = id === 'aircon' ? site?.climate.airCon : null;
  if (!air) {
    return null;
  }
  const title = air.name;
  if (!air.live) {
    return { title, plain: 'Its circuit has no power: click it, then again to set it' };
  }
  if (!air.on) {
    return { title, plain: 'It is off: click it, then again to set it' };
  }
  return {
    title,
    plain:
      air.coolingW > 0
        ? `Holds ${air.targetC} °C: ${watts(air.coolingW)} of heat out for ${watts(air.drawW)}`
        : `The room is not over ${air.targetC} °C, so it waits`,
  };
}
