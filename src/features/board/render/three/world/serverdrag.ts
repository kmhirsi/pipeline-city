// What a drag (`drag3d.ts`) asks of the scene while a server is in view (docs/render/rack.md "The hands").
import { Quaternion } from 'three';
import type * as threeTypes from 'three';
import { inView } from '@/app/machinesView';
import { cordOf } from '@/features/board/sim/cableList';
import type * as carriedTypes from '../drag/carried';
import { slotOf } from '../drag/targets';
import { serverAt } from './rackids';
import { serverInView } from './serverview';
import type { Scope } from './world';

/** The id under the pointer, with the server in view by its body as `server.body`: a part let go there goes in it, one on another server does not. */
export const bodyNamed = (s: Scope, id: string | null): string | null =>
  id !== null && serverInView() && serverAt(s, id) === inView.peek() ? 'server.body' : id;

/** Does a plug go in where this id is: a power cord on its own supply, the network cable anywhere on the server? Null: a PC is in view. */
export function takesCord(id: string, cable: string): boolean | null {
  if (!serverInView()) {
    return null;
  }
  return cable === 'lan' ? id === 'server.body' || slotOf(id) !== null : cable === cordOf(slotOf(id) ?? '');
}

/** Where the way in to a slot of the server in view starts, in `place` (`CarryHost.seat`). */
export function serverSeat(s: Scope, place: threeTypes.Object3D): NonNullable<carriedTypes.CarryHost['seat']> {
  return ({ spec }, slot) => {
    const seat = serverInView() ? s.held.racks.hands?.seat(spec, slot) : null;
    return seat
      ? {
          at: place.worldToLocal(seat.at),
          turn: seat.turn.premultiply(place.getWorldQuaternion(new Quaternion()).invert()),
        }
      : null;
  };
}
