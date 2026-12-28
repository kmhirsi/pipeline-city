/* oxlint-disable import/max-dependencies -- a flight to an id finds the view of each kind of thing, each in its own module */
// The tutorial's and the cards' flights to an id (board3d.ts `flyToId`, the same contract as the 2D renderer's `flyTo` in board.ts): the
// target framed with room round it, a plug or a key close enough to grab, under the desk from low down.
import { Box3 } from 'three';
import { viewInset } from '@/app/hover';
import type { FlyOpts } from '@/core/render/camera';
import { lowerInBand } from '@/core/render/three/camera';
import { seenAt } from '@/core/render/three/stand';
import { boxInto } from '@/core/render/three/standview';
import { frameOf, restBoxesOf } from './anchors';
import { flyTo } from './flights';
import { windowFor } from './flyWindow';
import { flyToRack } from './rackview';
import { flyToServer } from './serverflight';
import { flyToPart } from './serverhands';
import { inFree, overview } from './view';
import type { Scope } from './world';
import type { OrbitView } from './types';

/** A flight that has begun: at once where it goes, when it is asked so; it tells when it arrives. */
function arrive({ cam }: Scope, o: FlyOpts): void {
  if (o.smooth === false) {
    cam.view = cam.goal;
  }
  cam.pending = o.onDone ?? ((): void => undefined);
}

/** Flies to what the id stands for (a key with its port); false: nothing of it in the scene. */
export const flyToId = (s: Scope, id: string, o: FlyOpts): boolean => {
  // (the racks have views of their own)
  if (flyToRack(s, id) || flyToPart(s, id)) {
    arrive(s, o);
    return true;
  }
  const box = new Box3();
  // a key shows with its port
  for (const i of id.startsWith('key:') ? [id, 'usb'] : [id]) {
    for (const b of restBoxesOf(s, i)) {
      box.union(b);
    }
  }
  // (a server is one thing in the room: its parts are where it stands)
  if (box.isEmpty() && flyToServer(s)) {
    arrive(s, o);
    return true;
  }
  if (box.isEmpty()) {
    o.onDone?.(false);
    return false;
  }
  const at = frameOf(s, id),
    { H } = s.stage,
    bh = box.max.y - box.min.y;
  boxInto(at, box);
  const win = windowFor(s, id, box);
  let v: OrbitView = inFree(s, win.rect, win.fit);
  v = { ...v, height: Math.min(v.height, overview(s).height) };
  if (o.zoom !== undefined && Boolean(o.zoom)) {
    v = { ...v, height: H / o.zoom };
  }
  // A key and its port are small: the eye moves no further than the HUD forces. Centred in the band the tutorial card leaves (it takes the bottom third),
  // the eye would sit so high that the chair can hide the key on its rack, and a press on it would pan instead of lift (`lowerInBand`).
  if (id.startsWith('key:')) {
    v = lowerInBand(v, viewInset.peek(), { screen: H, h: bh });
  }
  flyTo(s, seenAt(v, at));
  arrive(s, o);
  return true;
};
