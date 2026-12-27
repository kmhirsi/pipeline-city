// The 3D world's clock (board3d.ts): the frame's watches, the game's time of day, and the marks the frame keeps (the boot screen gone, the
// last link, the last still).
import { effect } from '@preact/signals';
import { debugOverride, FrameGate, FrameMeter, graphics, isLow, SlowWatch, TierWatch } from '@/app/graphics';
import { DAY_S, hourAt, roomDebug, START_HOUR } from '@/features/room/render/shell/room';
import { START_HOUR_3D } from '@/features/room/render/three/roomplan';
import { LAYOUT_CASE, LAYOUT_TIER } from '../../layout/layout';
import { DESK_PC } from './places';
import type { Graphics } from './types';
import type { Clock, Watches } from './world';

/** The slow-frames watch and the tier's start over. */
export const resetWatches = (w: Watches, now: number): void => {
  w.watch.reset(now);
  w.tierWatch.reset(now);
};

/**
 * How fast the day goes, 1 in real time. At Low it holds at the hour it has: the sun's steps draw the sky's light, the shadows and the city
 * again, and a weak GPU keeps its frames without them (the owner's rule, 2026-12-26: less in the picture, never fewer pixels or frames).
 */
const dayPace = (g: Graphics): number => (isLow(g) ? 0 : 1);

/** The day `dt` seconds on, and the hour it is then. */
export function dayStep(clock: Pick<Clock, 'day'>, g: Graphics, dt: number): number {
  clock.day += dayPace(g) * dt * 1000;
  return roomDebug.hour ?? hourAt(clock.day);
}

/** The clock at the boot. */
export function newClock(): Clock {
  const watches: Watches = {
    gate: new FrameGate(),
    meter: new FrameMeter(),
    watch: new SlowWatch(),
    tierWatch: new TierWatch(),
  };
  // a new choice of the player's starts the watch over, as a new picture bakes and compiles its way in
  effect(() => {
    void graphics.value;
    void debugOverride.value;
    resetWatches(watches, performance.now());
  });
  const gt = (((START_HOUR_3D - START_HOUR + 24) % 24) / 24) * DAY_S * 1000,
    last = performance.now(),
    wasTier = `${LAYOUT_TIER}|${LAYOUT_CASE}`;
  const box: { done?: () => void } = {};
  const shown = new Promise<void>((resolve) => {
    box.done = resolve;
  });
  return {
    ...watches,
    gt,
    air: gt,
    day: gt,
    last,
    wasTier,
    wasFocus: DESK_PC,
    revealed: false,
    linkedAt: 0,
    stillAt: 0,
    movedAt: 0,
    onShown: () => box.done?.(),
    shown,
    wasCovered: false,
    outlineKey: '',
  };
}
