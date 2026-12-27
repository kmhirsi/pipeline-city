// A cable's plug held in the scene (plughand3d.ts), and the parts dragged in from the inventory or lifted off the board (drag3d.ts): board3d.ts's hands.
import { snapshot } from '@/app/store';
import { Carried } from '../drag/carried';
import { Drag3D } from '../drag3d';
import { DropMarker } from '../dropmarker';
import { PlugHand } from '../plughand3d';
import { HandPool } from './handpool';
import { keyGrip } from './keygrip';
import { reelHost } from './reel';
import { serverSeat } from './serverdrag';
import type { Hands, Scope } from './world';

/** The plug hand and the drag, each telling the other (the hand's toasts are the drag's). */
export function newHands(s: Scope): Pick<Hands, 'hand' | 'helpers' | 'lift' | 'marker' | 'shelfMarker'> {
  const box: { lift?: Drag3D } = {};
  const { canvas, scene, place, near, renderer, demand } = s.stage;
  const { host, bind } = reelHost(s, (t, x, y) => box.lift?.toast(t, x, y));
  const newHand = (): PlugHand => {
    const h = new PlugHand(host, canvas);
    place.add(h.root);
    return h;
  };
  const hand = newHand(),
    // (the same hand takes the cables of a part that moves, with helpers: `partsteps.ts`)
    helpers = new HandPool(hand, newHand);
  s.held.moves.reel = bind(helpers);
  const lift = new Drag3D({
    canvas,
    hand,
    ...keyGrip(s),
    carried: new Carried({
      scene,
      place,
      camera: near,
      renderer,
      snapshot: () => snapshot.peek(),
      seat: serverSeat(s, place),
      ask: () => {
        demand.ask();
      },
    }),
  });
  box.lift = lift;
  return { hand, helpers, lift, marker: new DropMarker(place), shelfMarker: new DropMarker(scene) };
}
