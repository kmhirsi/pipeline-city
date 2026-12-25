// The game's world for the Performance overlay (`perfScene.ts`).
import { viewInset } from '@/app/hover';
import { cameraRev, highlight } from '@/app/interaction';
import * as world from '../../render/board';
import * as follow from '../status/useFollow';
import { freeNow, freeRev, messagesNow } from './gameFree';
import { partZoom } from './partZoom';
import { devicesOf } from './perfBoxes';
import type { PerfItem } from './perfItems';
import type { PerfScene } from './perfScene';

/** The same flight as the world's key. */
const press = (key: string): void => {
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { key }));
};

/** The part, large enough to have the view for itself. The middle device: the sticks are one part. */
function flyToPart(it: PerfItem): void {
  const ids = devicesOf(it),
    middle = ids[Math.floor(ids.length / 2)];
  const boxes = ids.flatMap((id) => {
    const box = world.boxOf(id);
    return box ? [box] : [];
  });
  if (middle !== undefined) {
    world.flyTo(middle, { hold: true, ...partZoom(boxes, freeNow()) });
  }
}

function closer(it: PerfItem, from: 'case' | 'board'): void {
  if (from === 'case') {
    press('b');
  } else if (it.kind === 'cpu') {
    press('f');
  } else {
    flyToPart(it);
  }
}

const seen = (id: string) => {
  const r = follow.shownRect(id);
  return r ? [r] : [];
};

export const GAME_SCENE: PerfScene = {
  room: true,
  moved: () => [cameraRev.value, viewInset.value, highlight.value, freeRev.value],
  atRoom: world.atRoom,
  boxOf: world.boxOf,
  rectOf: world.rectOf,
  free: freeNow,
  blocked: () => [...messagesNow(), ...follow.placedBoxes.values(), ...highlight.peek().flatMap((id) => seen(id))],
  closer,
};
